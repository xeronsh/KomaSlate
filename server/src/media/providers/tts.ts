import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { getPresetById, type ProviderConfig } from "@komaslate/shared";
import type {
  ProviderTestResult,
  TtsAdapter,
  TtsGenerateRequest,
  TtsGenerateResult,
} from "../contract.js";
import type { LocalFfmpegService } from "../ffmpeg.js";
import { downloadSafeUrl, sniffMediaMime, type LocalMediaStore } from "../store.js";

const execFileAsync = promisify(execFile);

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

function resolveTtsProtocol(config: ProviderConfig): string {
  const preset = getPresetById(config.presetId);
  if (preset) return preset.protocol;
  const lower = `${config.presetId} ${config.providerName} ${config.baseUrl}`.toLowerCase();
  if (lower.includes("elevenlabs")) return "elevenlabs";
  if (lower.includes("minimax")) return "minimax";
  if (lower.includes("edge")) return "edge";
  if (lower.includes("openai.com")) return "openai";
  return "openai-compatible";
}

function defaultVoiceForConfig(config: ProviderConfig, protocol: string): string {
  const preset = getPresetById(config.presetId);
  if (preset?.defaultVoice) return preset.defaultVoice;
  if (protocol === "edge") return config.model.includes("Neural") ? config.model : "zh-CN-XiaoxiaoNeural";
  if (protocol === "minimax") return "male-qn-qingse";
  if (protocol === "elevenlabs") return "21m00Tcm4TlvDq8ikWAM";
  return "alloy";
}

function isHexAudio(value: string): boolean {
  return value.length > 0 && value.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(value);
}

export class LocalTtsAdapter implements TtsAdapter {
  constructor(
    private readonly store: LocalMediaStore,
    private readonly ffmpeg: LocalFfmpegService,
  ) {}

  async synthesizeSpeech(config: ProviderConfig, req: TtsGenerateRequest): Promise<TtsGenerateResult> {
    const extraFormat = config.extra?.format === "wav" ? "wav" : config.extra?.format === "mp3" ? "mp3" : undefined;
    const format: "mp3" | "wav" = req.format === "wav" || (!req.format && extraFormat === "wav") ? "wav" : "mp3";
    const protocol = resolveTtsProtocol(config);
    const extraVoice = typeof config.extra?.voiceId === "string" ? config.extra.voiceId.trim() : "";
    const voiceId = req.voiceId?.trim() || extraVoice || defaultVoiceForConfig(config, protocol);
    const extraSpeed =
      typeof config.extra?.speed === "number" && Number.isFinite(config.extra.speed)
        ? Math.max(0.5, Math.min(2.0, config.extra.speed))
        : undefined;
    const resolvedReq: TtsGenerateRequest = {
      ...req,
      speed: req.speed ?? extraSpeed,
    };

    // Strictly isolated per-capability dryRun check: never influenced by image/video settings.
    if (config.dryRun) {
      req.onProgress?.(25, "Generating dry-run TTS audio...");
      const estimatedDur = Math.max(1.0, Math.min(8.0, (req.text.trim().length || 8) * 0.14));
      const buf = await this.ffmpeg.generateDryRunAudio({
        durationSec: estimatedDur,
        format,
        signal: req.signal,
      });
      const asset = await this.saveAudio(req, buf, format);
      const durationSec = await this.probeExactDuration(asset.absolutePath);
      req.onProgress?.(100, "Dry-run TTS ready");
      return {
        asset,
        model: config.model || "dry-run",
        voiceId,
        durationSec,
        dryRun: true,
      };
    }

    req.onProgress?.(20, `Synthesizing speech via ${config.providerName || protocol}...`);

    let audioBytes: Buffer;
    let resolvedFormat: "mp3" | "wav" = format;

    if (protocol === "minimax") {
      if (!config.apiKey.trim()) {
        throw new Error(`${config.providerName || "MiniMax TTS"} requires an API key`);
      }
      audioBytes = await this.synthesizeMinimax(config, resolvedReq, voiceId, format);
    } else if (protocol === "elevenlabs") {
      if (!config.apiKey.trim()) {
        throw new Error(`${config.providerName || "ElevenLabs"} requires an API key`);
      }
      audioBytes = await this.synthesizeElevenLabs(config, resolvedReq, voiceId);
      resolvedFormat = "mp3";
    } else if (protocol === "edge") {
      const edgeResult = await this.synthesizeEdge(config, resolvedReq, voiceId, format);
      audioBytes = edgeResult.bytes;
      resolvedFormat = edgeResult.format;
    } else {
      const preset = getPresetById(config.presetId);
      const needsKey = preset ? preset.requiresApiKey : true;
      if (needsKey && !config.apiKey.trim()) {
        throw new Error(`${config.providerName || "TTS provider"} requires an API key`);
      }
      audioBytes = await this.synthesizeOpenAiCompatible(config, resolvedReq, voiceId, format);
    }

    req.onProgress?.(85, "Saving audio & probing duration...");
    const asset = await this.saveAudio(req, audioBytes, resolvedFormat);
    const durationSec = await this.probeExactDuration(asset.absolutePath);
    req.onProgress?.(100, "TTS ready");

    return {
      asset,
      model: config.model,
      voiceId,
      durationSec,
      dryRun: false,
    };
  }

  private async saveAudio(req: TtsGenerateRequest, bytes: Buffer, requestedFormat: "mp3" | "wav") {
    const sniffed = sniffMediaMime(bytes);
    const ext = sniffed === "audio/wav" ? ".wav" : sniffed === "audio/mpeg" ? ".mp3" : `.${requestedFormat}`;
    const mimeType = ext === ".wav" ? "audio/wav" : "audio/mpeg";
    const filename = req.filenameHint
      ? `${req.filenameHint.replace(/\.[^.]+$/, "")}${ext}`
      : `tts_${Date.now()}${ext}`;
    return this.store.saveBuffer(req.projectId, req.subdir, filename, bytes, mimeType);
  }

  private async probeExactDuration(absolutePath: string): Promise<number | undefined> {
    try {
      return await this.ffmpeg.probeDuration(absolutePath);
    } catch {
      return undefined;
    }
  }

  private async synthesizeOpenAiCompatible(
    config: ProviderConfig,
    req: TtsGenerateRequest,
    voiceId: string,
    format: "mp3" | "wav",
  ): Promise<Buffer> {
    const endpoint = joinUrl(config.baseUrl || "https://api.openai.com/v1", "audio/speech");
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (config.apiKey.trim()) {
      headers.Authorization = `Bearer ${config.apiKey.trim()}`;
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: config.model,
        input: req.text,
        voice: voiceId,
        response_format: format,
        ...(req.speed !== undefined ? { speed: req.speed } : {}),
      }),
      signal: req.signal,
    });

    if (!response.ok) {
      const errText = (await response.text()).slice(0, 200);
      throw new Error(`TTS API HTTP ${response.status}: ${errText}`);
    }
    const arr = await response.arrayBuffer();
    const buf = Buffer.from(arr);
    if (!buf.length) throw new Error("TTS provider returned empty audio buffer");
    return buf;
  }

  private async synthesizeElevenLabs(
    config: ProviderConfig,
    req: TtsGenerateRequest,
    voiceId: string,
  ): Promise<Buffer> {
    const baseUrl = config.baseUrl || "https://api.elevenlabs.io/v1";
    const endpoint = joinUrl(baseUrl, `text-to-speech/${encodeURIComponent(voiceId)}`);
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
        "xi-api-key": config.apiKey.trim(),
      },
      body: JSON.stringify({
        text: req.text,
        model_id: config.model || "eleven_multilingual_v2",
        ...(req.speed !== undefined ? { voice_settings: { speed: req.speed } } : {}),
      }),
      signal: req.signal,
    });

    if (!response.ok) {
      const errText = (await response.text()).slice(0, 200);
      throw new Error(`ElevenLabs HTTP ${response.status}: ${errText}`);
    }
    const arr = await response.arrayBuffer();
    const buf = Buffer.from(arr);
    if (!buf.length) throw new Error("ElevenLabs returned empty audio buffer");
    return buf;
  }

  private async synthesizeMinimax(
    config: ProviderConfig,
    req: TtsGenerateRequest,
    voiceId: string,
    format: "mp3" | "wav",
  ): Promise<Buffer> {
    const baseEndpoint = joinUrl(config.baseUrl || "https://api.minimaxi.com/v1", "t2a_v2");
    const groupId = typeof config.extra?.groupId === "string" ? config.extra.groupId.trim() : "";
    const endpoint = groupId
      ? `${baseEndpoint}?GroupId=${encodeURIComponent(groupId)}`
      : baseEndpoint;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: config.model,
        text: req.text,
        stream: false,
        voice_setting: {
          voice_id: voiceId,
          speed: req.speed ?? 1.0,
          vol: 1.0,
          pitch: 0,
        },
        audio_setting: {
          sample_rate: 32000,
          bitrate: 128000,
          format,
          channel: 1,
        },
      }),
      signal: req.signal,
    });

    const raw = await response.text();
    const body = (raw ? JSON.parse(raw) : {}) as Record<string, unknown>;
    if (!response.ok) {
      throw new Error(`MiniMax TTS HTTP ${response.status}: ${raw.slice(0, 200)}`);
    }
    const baseResp = body.base_resp as Record<string, unknown> | undefined;
    if (baseResp && Number(baseResp.status_code ?? 0) !== 0) {
      throw new Error(`MiniMax TTS error ${baseResp.status_code}: ${String(baseResp.status_msg ?? "").slice(0, 200)}`);
    }

    const data = body.data as Record<string, unknown> | undefined;
    if (typeof data?.audio === "string" && data.audio) {
      return isHexAudio(data.audio)
        ? Buffer.from(data.audio, "hex")
        : Buffer.from(data.audio, "base64");
    }
    const audioFileUrl = typeof data?.audio_url === "string" ? data.audio_url : "";
    if (audioFileUrl) {
      const dl = await downloadSafeUrl(audioFileUrl, { maxBytes: 50 * 1024 * 1024, signal: req.signal });
      return dl.buffer;
    }
    throw new Error("MiniMax TTS returned no audio payload");
  }

  private async synthesizeEdge(
    config: ProviderConfig,
    req: TtsGenerateRequest,
    voiceId: string,
    format: "mp3" | "wav",
  ): Promise<{ bytes: Buffer; format: "mp3" | "wav" }> {
    const baseUrl = config.baseUrl.trim();
    if (baseUrl) {
      try {
        const bytes = await this.synthesizeOpenAiCompatible(config, req, voiceId, format);
        return { bytes, format };
      } catch (httpErr) {
        if (req.signal?.aborted) throw httpErr;
        // Fall through to local edge-tts CLI if installed
        const cliBytes = await this.tryEdgeTtsCli(req.text, voiceId, req.signal);
        if (cliBytes) return { bytes: cliBytes, format: "mp3" };
        throw httpErr;
      }
    }

    const cliBytes = await this.tryEdgeTtsCli(req.text, voiceId, req.signal);
    if (cliBytes) return { bytes: cliBytes, format: "mp3" };
    throw new Error("Edge TTS failed: local HTTP endpoint unreachable and edge-tts CLI not installed");
  }

  private async tryEdgeTtsCli(
    text: string,
    voiceId: string,
    signal?: AbortSignal,
  ): Promise<Buffer | null> {
    const workDir = mkdtempSync(join(tmpdir(), "komaslate-edgetts-"));
    const outPath = join(workDir, "speech.mp3");
    try {
      await execFileAsync(
        "edge-tts",
        ["--voice", voiceId, "--text", text, "--write-media", outPath],
        { signal, timeout: 30_000 },
      );
      return readFileSync(outPath);
    } catch {
      return null;
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }

  async testConnection(config: ProviderConfig, signal?: AbortSignal): Promise<ProviderTestResult> {
    if (config.dryRun) {
      return {
        ok: true,
        latencyMs: 1,
        message: "Dry-Run mode active (local mock TTS)",
        dryRun: true,
      };
    }

    const protocol = resolveTtsProtocol(config);
    const start = Date.now();
    const timeoutSignal = AbortSignal.timeout(12_000);
    const mergedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

    if (protocol === "edge") {
      try {
        await execFileAsync("edge-tts", ["--version"], { signal: mergedSignal, timeout: 5_000 });
        return {
          ok: true,
          latencyMs: Date.now() - start,
          message: "edge-tts CLI available",
          dryRun: false,
        };
      } catch {
        // Check HTTP server fallback
      }
      if (!config.baseUrl.trim()) {
        return {
          ok: false,
          latencyMs: Date.now() - start,
          message: "edge-tts CLI not installed and no baseUrl configured",
          dryRun: false,
        };
      }
    }

    const preset = getPresetById(config.presetId);
    const needsKey = preset ? preset.requiresApiKey : true;
    if (needsKey && !config.apiKey.trim()) {
      return { ok: false, latencyMs: 0, message: "Missing API Key", dryRun: false };
    }

    try {
      const baseUrl = config.baseUrl.trim();
      const headers: Record<string, string> = {};
      if (config.apiKey.trim()) {
        headers.Authorization = `Bearer ${config.apiKey.trim()}`;
      }
      if (protocol === "elevenlabs") {
        const res = await fetch(joinUrl(baseUrl, "user"), {
          headers: { "xi-api-key": config.apiKey.trim() },
          signal: mergedSignal,
        });
        const latencyMs = Date.now() - start;
        return res.ok
          ? { ok: true, latencyMs, message: `ElevenLabs reachable (${config.model})`, dryRun: false }
          : { ok: false, latencyMs, message: `HTTP ${res.status}`, dryRun: false };
      }

      if (protocol === "minimax") {
        // Lightweight validation check without incurring speech synthesis cost
        const res = await fetch(joinUrl(baseUrl, "models"), { headers, signal: mergedSignal });
        const latencyMs = Date.now() - start;
        const ok = res.status !== 401 && res.status !== 403;
        return {
          ok,
          latencyMs,
          message: ok ? `MiniMax reachable (${config.model})` : `Auth failed (HTTP ${res.status})`,
          dryRun: false,
        };
      }

      const res = await fetch(joinUrl(baseUrl, "models"), { headers, signal: mergedSignal });
      const latencyMs = Date.now() - start;
      if (res.ok || (protocol === "edge" && res.status === 404)) {
        return { ok: true, latencyMs, message: `Connected (${config.model})`, dryRun: false };
      }
      return { ok: false, latencyMs, message: `HTTP ${res.status}`, dryRun: false };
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
