import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { getPresetById, type ProviderConfig } from "@komaslate/shared";
import type {
  ProviderTestResult,
  VideoAdapter,
  VideoGenerateRequest,
  VideoGenerateResult,
} from "../../contract.js";
import { aspectRatioDimensions, type LocalFfmpegService } from "../../ffmpeg.js";
import { downloadSafeUrl, sniffMediaMime, type LocalMediaStore } from "../../store.js";
import { dashscope } from "./dashscope.js";
import { doubao } from "./doubao.js";
import { fitDuration, joinUrl } from "./duration.js";
import { kling } from "./kling.js";
import { minimax } from "./minimax.js";
import { openai } from "./openai.js";
import { runVideoJob } from "./runner.js";
import type { VideoJobAdapter, VideoJobHttp } from "./types.js";
import { veo } from "./veo.js";
import { vidu } from "./vidu.js";
import { zhipu } from "./zhipu.js";

export const VIDEO_JOB_ADAPTERS: Record<string, VideoJobAdapter> = {
  kling,
  vidu,
  zhipu,
  minimax,
  dashscope,
  veo,
  doubao,
  openai,
  "openai-compatible": openai,
};

function resolveVideoProtocol(config: ProviderConfig): string {
  const preset = getPresetById(config.presetId);
  if (preset) return preset.protocol;
  const lower = `${config.presetId} ${config.providerName} ${config.baseUrl}`.toLowerCase();
  if (lower.includes("kling")) return "kling";
  if (lower.includes("vidu")) return "vidu";
  if (lower.includes("bigmodel") || lower.includes("zhipu") || lower.includes("cogvideo")) return "zhipu";
  if (lower.includes("minimax") || lower.includes("hailuo")) return "minimax";
  if (lower.includes("dashscope") || lower.includes("wan")) return "dashscope";
  if (lower.includes("veo") || lower.includes("googleapis")) return "veo";
  if (lower.includes("volces") || lower.includes("doubao")) return "doubao";
  return "openai-compatible";
}

function pollIntervalMs(config?: ProviderConfig): number {
  const envRaw = process.env.KOMASLATE_VIDEO_POLL_MS;
  if (envRaw !== undefined) {
    const parsedEnv = Number(envRaw);
    if (Number.isFinite(parsedEnv) && parsedEnv >= 0) return parsedEnv;
  }
  const extraRaw = Number(config?.extra?.pollIntervalMs);
  if (Number.isFinite(extraRaw) && extraRaw >= 1_000 && extraRaw <= 30_000) {
    return extraRaw;
  }
  return 4_000;
}

function videoMaxWaitMs(config?: ProviderConfig): number {
  const extraSec = Number(config?.extra?.timeoutSec);
  if (Number.isFinite(extraSec) && extraSec >= 60 && extraSec <= 1_800) {
    return extraSec * 1_000;
  }
  return 15 * 60_000;
}

export class LocalVideoAdapter implements VideoAdapter {
  constructor(
    private readonly store: LocalMediaStore,
    private readonly ffmpeg: LocalFfmpegService,
  ) {}

  private async toInlineImageDataUrl(pathOrRelative: string | undefined): Promise<string | null> {
    if (!pathOrRelative) return null;
    try {
      const abs = existsSync(pathOrRelative)
        ? pathOrRelative
        : this.store.resolvePath(pathOrRelative);
      if (!existsSync(abs)) return null;
      const buf = await readFile(abs);
      const mime = sniffMediaMime(buf) ?? "image/png";
      return `data:${mime};base64,${buf.toString("base64")}`;
    } catch {
      return null;
    }
  }

  private async probeDurationSafe(absPath: string, fallbackSec: number): Promise<number> {
    try {
      return await this.ffmpeg.probeDuration(absPath);
    } catch {
      return fallbackSec;
    }
  }

  async generateVideo(config: ProviderConfig, req: VideoGenerateRequest): Promise<VideoGenerateResult> {
    const defaultDur =
      typeof config.extra?.defaultDurationSec === "number" && Number.isFinite(config.extra.defaultDurationSec)
        ? config.extra.defaultDurationSec
        : 4;
    const requestedDuration = Math.max(1, Math.min(30, req.durationSec ?? defaultDur));

    if (config.dryRun) {
      req.onProgress?.(20, "Generating dry-run video clip...");
      const dims = aspectRatioDimensions(req.aspectRatio, "hd");
      const buf = await this.ffmpeg.generateDryRunVideo({
        width: dims.width,
        height: dims.height,
        durationSec: requestedDuration,
        title: req.filenameHint || "Shot Clip",
        subtitle: req.prompt.slice(0, 48),
        firstFrameImagePath: req.firstFrameImagePath,
        signal: req.signal,
      });
      const filename = req.filenameHint
        ? `${req.filenameHint.replace(/\.[^.]+$/, "")}.mp4`
        : `clip_${Date.now()}.mp4`;
      const asset = await this.store.saveBuffer(req.projectId, req.subdir, filename, buf, "video/mp4");
      const actualDuration = await this.probeDurationSafe(asset.absolutePath, requestedDuration);
      req.onProgress?.(100, "Dry-run video ready");
      return {
        asset,
        model: config.model || "dry-run",
        durationSec: actualDuration,
        dryRun: true,
      };
    }

    if (!config.apiKey.trim()) {
      throw new Error(`${config.providerName || "Video provider"} requires an API key`);
    }

    const protocol = resolveVideoProtocol(config);
    const adapter = VIDEO_JOB_ADAPTERS[protocol] ?? openai;
    const fittedDuration = fitDuration(adapter.durations(config.model), requestedDuration);
    const firstFrame = await this.toInlineImageDataUrl(req.firstFrameImagePath);
    const lastFrame = await this.toInlineImageDataUrl(req.lastFrameImagePath);

    const http: VideoJobHttp = {
      baseUrl: config.baseUrl.trim(),
      apiKey: config.apiKey.trim(),
      post: (url, init) => fetch(url, { ...init, signal: req.signal }),
      request: (url, init = {}) => fetch(url, { ...init, signal: req.signal }),
    };

    const wait = (ms: number) =>
      new Promise<void>((resolve, reject) => {
        if (req.signal?.aborted) {
          reject(new Error("Video generation aborted"));
          return;
        }
        const timer = setTimeout(resolve, ms);
        req.signal?.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            reject(new Error("Video generation aborted"));
          },
          { once: true },
        );
      });

    const result = await runVideoJob(
      adapter,
      http,
      {
        model: config.model,
        prompt: req.prompt,
        image: firstFrame,
        lastImage: lastFrame,
        duration: fittedDuration,
        ratio: req.aspectRatio,
      },
      {
        pollMs: pollIntervalMs(config),
        maxWaitMs: videoMaxWaitMs(config),
        wait,
        throwIfAborted: () => {
          if (req.signal?.aborted) throw new Error("Video generation aborted");
        },
        isAborted: () => Boolean(req.signal?.aborted),
        onProgress: req.onProgress,
      },
    );

    req.onProgress?.(90, "Downloading video clip...");
    let bytes: Buffer;
    if ("bytes" in result) {
      bytes = result.bytes;
    } else {
      const resolvedUrl = /^https?:\/\//i.test(result.url)
        ? result.url
        : joinUrl(config.baseUrl, result.url);
      const dl = await downloadSafeUrl(resolvedUrl, {
        maxBytes: 512 * 1024 * 1024,
        signal: req.signal,
      });
      bytes = dl.buffer;
    }

    const filename = req.filenameHint
      ? `${req.filenameHint.replace(/\.[^.]+$/, "")}.mp4`
      : `clip_${Date.now()}.mp4`;
    const asset = await this.store.saveBuffer(req.projectId, req.subdir, filename, bytes, "video/mp4");
    const actualDuration = await this.probeDurationSafe(asset.absolutePath, fittedDuration);
    req.onProgress?.(100, "Video ready");

    return {
      asset,
      model: config.model,
      durationSec: actualDuration,
      dryRun: false,
    };
  }

  async testConnection(config: ProviderConfig, signal?: AbortSignal): Promise<ProviderTestResult> {
    if (config.dryRun) {
      return {
        ok: true,
        latencyMs: 1,
        message: "Dry-Run mode active (local mock MP4 clips)",
        dryRun: true,
      };
    }

    if (!config.apiKey.trim()) {
      return { ok: false, latencyMs: 0, message: "Missing API Key", dryRun: false };
    }

    const protocol = resolveVideoProtocol(config);
    const start = Date.now();
    const timeoutSignal = AbortSignal.timeout(12_000);
    const mergedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

    try {
      const baseUrl = config.baseUrl.trim();
      if (protocol === "veo") {
        const headers: Record<string, string> = config.apiKey.startsWith("ya29.")
          ? { Authorization: `Bearer ${config.apiKey.trim()}` }
          : { "x-goog-api-key": config.apiKey.trim() };
        const res = await fetch(joinUrl(baseUrl, "models"), { headers, signal: mergedSignal });
        const latencyMs = Date.now() - start;
        const ok = res.ok || (res.status !== 401 && res.status !== 403);
        return {
          ok,
          latencyMs,
          message: ok ? `Veo reachable (${config.model})` : `Auth failed (HTTP ${res.status})`,
          dryRun: false,
        };
      }

      const authHeader =
        protocol === "vidu"
          ? { Authorization: `Token ${config.apiKey.trim()}` }
          : { Authorization: `Bearer ${config.apiKey.trim()}` };
      const res = await fetch(joinUrl(baseUrl, "models"), {
        headers: authHeader,
        signal: mergedSignal,
      });
      const latencyMs = Date.now() - start;
      // Video gateways often don't implement GET /models (404/405), so non-401/403 indicates reachable host + accepted auth scheme or endpoint
      const ok = res.ok || (res.status !== 401 && res.status !== 403 && res.status < 500);
      return {
        ok,
        latencyMs,
        message: ok ? `Endpoint reachable (${config.model})` : `HTTP ${res.status}`,
        dryRun: false,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        message: err instanceof Error ? err.message : String(err),
        dryRun: false,
      };
    }
  }
}
