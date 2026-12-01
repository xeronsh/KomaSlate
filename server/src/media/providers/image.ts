import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { getPresetById, type AspectRatio, type ProviderConfig } from "@komaslate/shared";
import type {
  ImageAdapter,
  ImageGenerateRequest,
  ImageGenerateResult,
  ProviderTestResult,
} from "../contract.js";
import { aspectRatioDimensions, LocalFfmpegService } from "../ffmpeg.js";
import { downloadSafeUrl, extFromMimeType, sniffMediaMime, type LocalMediaStore } from "../store.js";

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

function resolveImageProtocol(config: ProviderConfig): string {
  const preset = getPresetById(config.presetId);
  if (preset) return preset.protocol;
  const lower = `${config.presetId} ${config.providerName} ${config.baseUrl}`.toLowerCase();
  if (lower.includes("bfl") || lower.includes("flux")) return "bfl";
  if (lower.includes("volces") || lower.includes("doubao")) return "doubao";
  if (lower.includes("gemini") || lower.includes("generativelanguage.googleapis")) return "gemini";
  if (lower.includes("openai.com")) return "openai";
  return "openai-compatible";
}

function openAiSizeForAspect(aspectRatio: AspectRatio): string {
  switch (aspectRatio) {
    case "9:16":
      return "1024x1792";
    case "16:9":
      return "1792x1024";
    case "4:3":
      return "1152x896";
    case "1:1":
    default:
      return "1024x1024";
  }
}

function doubaoSizeForAspect(aspectRatio: AspectRatio): string {
  switch (aspectRatio) {
    case "9:16":
      return "720x1280";
    case "16:9":
      return "1280x720";
    case "4:3":
      return "1024x768";
    case "1:1":
    default:
      return "1024x1024";
  }
}

export class LocalImageAdapter implements ImageAdapter {
  constructor(
    private readonly store: LocalMediaStore,
    private readonly ffmpeg: LocalFfmpegService,
  ) {}

  private async loadReferenceDataUrls(paths: string[] | undefined): Promise<string[]> {
    if (!paths?.length) return [];
    const results: string[] = [];
    for (const refPath of paths.slice(0, 4)) {
      try {
        const abs = existsSync(refPath) ? refPath : this.store.resolvePath(refPath);
        if (!existsSync(abs)) continue;
        const buf = await readFile(abs);
        const mime = sniffMediaMime(buf) ?? "image/png";
        results.push(`data:${mime};base64,${buf.toString("base64")}`);
      } catch {
        // Ignore unreadable optional reference image
      }
    }
    return results;
  }

  private async saveGeneratedBytes(
    req: ImageGenerateRequest,
    bytes: Buffer,
    mimeHint?: string,
  ) {
    const mime = sniffMediaMime(bytes) ?? mimeHint ?? "image/png";
    const ext = extFromMimeType(mime) || ".png";
    const filename = req.filenameHint
      ? `${req.filenameHint.replace(/\.[^.]+$/, "")}${ext}`
      : `img_${Date.now()}${ext}`;
    return this.store.saveBuffer(req.projectId, req.subdir, filename, bytes, mime);
  }

  private async fetchResultImageUrl(url: string, baseUrl: string, signal?: AbortSignal): Promise<{ buffer: Buffer; mimeType: string }> {
    if (url.startsWith("data:")) {
      const match = /^data:([^;,]+);base64,(.*)$/s.exec(url);
      if (!match) throw new Error("Invalid data URL returned by image provider");
      return { buffer: Buffer.from(match[2]!, "base64"), mimeType: match[1]! };
    }
    const resolved = /^https?:\/\//i.test(url) ? url : joinUrl(baseUrl, url);
    return downloadSafeUrl(resolved, { maxBytes: 50 * 1024 * 1024, signal });
  }

  async generateImage(config: ProviderConfig, req: ImageGenerateRequest): Promise<ImageGenerateResult> {
    if (config.dryRun) {
      if (req.signal?.aborted) {
        throw new Error("Dry-run image generation aborted");
      }
      req.onProgress?.(25, req.gridLayout ? "Generating dry-run contact sheet..." : "Generating dry-run cinema plate...");
      const dims = aspectRatioDimensions(req.aspectRatio, "image");
      const buf =
        req.gridLayout && req.gridLayout.rows >= 2 && req.gridLayout.cols >= 2
          ? await this.ffmpeg.generateDryRunContactSheet({
              rows: req.gridLayout.rows,
              cols: req.gridLayout.cols,
              cellWidth: Math.round(dims.width / 2),
              cellHeight: Math.round(dims.height / 2),
              seedKey: req.filenameHint || req.prompt.slice(0, 48) || "sheet",
              signal: req.signal,
            })
          : await this.ffmpeg.generateDryRunImage({
              width: dims.width,
              height: dims.height,
              title: req.filenameHint || "slate",
              subtitle: req.prompt.slice(0, 64),
              prompt: req.prompt,
              filenameHint: req.filenameHint,
              signal: req.signal,
            });
      const asset = await this.saveGeneratedBytes(req, buf, "image/png");
      await this.store.generateThumbnail(asset.relativePath);
      req.onProgress?.(100, "Dry-run image ready");
      return {
        asset,
        model: config.model || "dry-run",
        dryRun: true,
        revisedPrompt: req.prompt,
      };
    }

    if (!config.apiKey.trim()) {
      throw new Error(`${config.providerName || "Image provider"} requires an API key`);
    }

    const protocol = resolveImageProtocol(config);
    const refDataUrls = await this.loadReferenceDataUrls(req.referenceImagePaths);
    req.onProgress?.(20, `Requesting image from ${config.providerName}...`);

    let bytes: Buffer;
    let mimeType = "image/png";
    let revisedPrompt: string | undefined;

    if (protocol === "gemini") {
      const result = await this.generateGemini(config, req, refDataUrls);
      bytes = result.bytes;
      mimeType = result.mimeType;
    } else if (protocol === "bfl") {
      const result = await this.generateBfl(config, req, refDataUrls);
      bytes = result.bytes;
      mimeType = result.mimeType;
    } else if (protocol === "doubao") {
      const result = await this.generateDoubao(config, req, refDataUrls);
      bytes = result.bytes;
      mimeType = result.mimeType;
    } else {
      const result = await this.generateOpenAiCompatible(config, req, refDataUrls);
      bytes = result.bytes;
      mimeType = result.mimeType;
      revisedPrompt = result.revisedPrompt;
    }

    req.onProgress?.(85, "Saving image & thumbnail...");
    const asset = await this.saveGeneratedBytes(req, bytes, mimeType);
    await this.store.generateThumbnail(asset.relativePath);
    req.onProgress?.(100, "Image ready");

    return {
      asset,
      model: config.model,
      dryRun: false,
      revisedPrompt,
    };
  }

  private async generateOpenAiCompatible(
    config: ProviderConfig,
    req: ImageGenerateRequest,
    refDataUrls: string[],
  ): Promise<{ bytes: Buffer; mimeType: string; revisedPrompt?: string }> {
    const endpoint = joinUrl(config.baseUrl || "https://api.openai.com/v1", "images/generations");
    const extraNeg =
      typeof config.extra?.negativePrompt === "string" ? config.extra.negativePrompt.trim() : "";
    const effectiveNegative = req.negativePrompt?.trim() || extraNeg;
    const extraQuality =
      typeof config.extra?.quality === "string" && config.extra.quality.trim() !== "auto"
        ? config.extra.quality.trim()
        : undefined;
    const extraSteps =
      typeof config.extra?.steps === "number" &&
      Number.isFinite(config.extra.steps) &&
      config.extra.steps > 0
        ? Math.round(config.extra.steps)
        : undefined;

    const payload: Record<string, unknown> = {
      model: config.model,
      prompt: effectiveNegative ? `${req.prompt}\nAvoid: ${effectiveNegative}` : req.prompt,
      n: 1,
      size: openAiSizeForAspect(req.aspectRatio),
      ...(extraQuality ? { quality: extraQuality } : {}),
      ...(extraSteps !== undefined && resolveImageProtocol(config) !== "openai"
        ? { num_inference_steps: extraSteps }
        : {}),
      ...(req.seed !== undefined ? { seed: req.seed } : {}),
    };
    if (refDataUrls.length > 0) {
      payload.image = refDataUrls[0];
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify(payload),
      signal: req.signal,
    });
    const raw = await response.text();
    const body = (raw ? JSON.parse(raw) : {}) as Record<string, unknown>;
    if (!response.ok) {
      const errObj = body.error as Record<string, unknown> | undefined;
      throw new Error(`Image API HTTP ${response.status}: ${String(errObj?.message ?? raw).slice(0, 200)}`);
    }

    const data = Array.isArray(body.data) ? (body.data[0] as Record<string, unknown> | undefined) : undefined;
    if (!data) throw new Error("Image provider returned empty data array");

    const revisedPrompt = typeof data.revised_prompt === "string" ? data.revised_prompt : undefined;
    if (typeof data.b64_json === "string" && data.b64_json) {
      const bytes = Buffer.from(data.b64_json, "base64");
      return { bytes, mimeType: sniffMediaMime(bytes) ?? "image/png", revisedPrompt };
    }
    if (typeof data.url === "string" && data.url) {
      const dl = await this.fetchResultImageUrl(data.url, config.baseUrl, req.signal);
      return { bytes: dl.buffer, mimeType: dl.mimeType, revisedPrompt };
    }
    throw new Error("Image provider returned neither b64_json nor url");
  }

  private async generateDoubao(
    config: ProviderConfig,
    req: ImageGenerateRequest,
    refDataUrls: string[],
  ): Promise<{ bytes: Buffer; mimeType: string }> {
    const endpoint = joinUrl(config.baseUrl || "https://ark.cn-beijing.volces.com/api/v3", "images/generations");
    const extraNeg =
      typeof config.extra?.negativePrompt === "string" ? config.extra.negativePrompt.trim() : "";
    const effectiveNegative = req.negativePrompt?.trim() || extraNeg;
    const payload: Record<string, unknown> = {
      model: config.model,
      prompt: effectiveNegative ? `${req.prompt} --no ${effectiveNegative}` : req.prompt,
      size: doubaoSizeForAspect(req.aspectRatio),
      response_format: "b64_json",
      watermark: false,
      ...(req.seed !== undefined ? { seed: req.seed } : {}),
    };
    if (refDataUrls.length === 1) {
      payload.image = refDataUrls[0];
    } else if (refDataUrls.length > 1) {
      payload.image = refDataUrls;
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify(payload),
      signal: req.signal,
    });
    const raw = await response.text();
    const body = (raw ? JSON.parse(raw) : {}) as Record<string, unknown>;
    if (!response.ok) {
      const errObj = body.error as Record<string, unknown> | undefined;
      throw new Error(`Doubao Image HTTP ${response.status}: ${String(errObj?.message ?? raw).slice(0, 200)}`);
    }
    const data = Array.isArray(body.data) ? (body.data[0] as Record<string, unknown> | undefined) : undefined;
    if (!data) throw new Error("Doubao returned empty image data");
    if (typeof data.b64_json === "string" && data.b64_json) {
      const bytes = Buffer.from(data.b64_json, "base64");
      return { bytes, mimeType: sniffMediaMime(bytes) ?? "image/png" };
    }
    if (typeof data.url === "string" && data.url) {
      const dl = await this.fetchResultImageUrl(data.url, config.baseUrl, req.signal);
      return { bytes: dl.buffer, mimeType: dl.mimeType };
    }
    throw new Error("Doubao returned neither b64_json nor url");
  }

  private async generateGemini(
    config: ProviderConfig,
    req: ImageGenerateRequest,
    refDataUrls: string[],
  ): Promise<{ bytes: Buffer; mimeType: string }> {
    const baseUrl = config.baseUrl || "https://generativelanguage.googleapis.com/v1beta";
    const isImagen = /imagen/i.test(config.model);

    if (isImagen) {
      const url = joinUrl(baseUrl, `models/${encodeURIComponent(config.model)}:predict`);
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": config.apiKey.trim(),
        },
        body: JSON.stringify({
          instances: [{ prompt: req.prompt }],
          parameters: {
            sampleCount: 1,
            aspectRatio: req.aspectRatio,
          },
        }),
        signal: req.signal,
      });
      const raw = await res.text();
      const body = (raw ? JSON.parse(raw) : {}) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(`Imagen HTTP ${res.status}: ${raw.slice(0, 200)}`);
      }
      const preds = Array.isArray(body.predictions) ? (body.predictions[0] as Record<string, unknown> | undefined) : undefined;
      const b64 = typeof preds?.bytesBase64Encoded === "string" ? preds.bytesBase64Encoded : "";
      if (!b64) throw new Error("Imagen returned no image bytes");
      const bytes = Buffer.from(b64, "base64");
      return { bytes, mimeType: typeof preds?.mimeType === "string" ? preds.mimeType : "image/png" };
    }

    const parts: Array<Record<string, unknown>> = [{ text: req.prompt }];
    for (const refUrl of refDataUrls) {
      const match = /^data:([^;,]+);base64,(.*)$/s.exec(refUrl);
      if (match) {
        parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
      }
    }

    const url = joinUrl(baseUrl, `models/${encodeURIComponent(config.model)}:generateContent`);
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": config.apiKey.trim(),
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseModalities: ["IMAGE", "TEXT"],
          imageConfig: { aspectRatio: req.aspectRatio },
        },
      }),
      signal: req.signal,
    });
    const raw = await res.text();
    const body = (raw ? JSON.parse(raw) : {}) as Record<string, unknown>;
    if (!res.ok) {
      throw new Error(`Gemini Image HTTP ${res.status}: ${raw.slice(0, 200)}`);
    }

    const candidates = Array.isArray(body.candidates) ? body.candidates : [];
    const first = candidates[0] as Record<string, unknown> | undefined;
    const content = first?.content as Record<string, unknown> | undefined;
    const outParts = Array.isArray(content?.parts) ? content.parts : [];
    for (const p of outParts) {
      const partObj = p as Record<string, unknown>;
      const inline = (partObj.inlineData ?? partObj.inline_data) as Record<string, unknown> | undefined;
      if (inline && typeof inline.data === "string" && inline.data) {
        const bytes = Buffer.from(inline.data, "base64");
        const mimeType =
          typeof inline.mimeType === "string"
            ? inline.mimeType
            : sniffMediaMime(bytes) ?? "image/png";
        return { bytes, mimeType };
      }
    }
    throw new Error("Gemini generateContent returned no image inlineData");
  }

  private async generateBfl(
    config: ProviderConfig,
    req: ImageGenerateRequest,
    refDataUrls: string[],
  ): Promise<{ bytes: Buffer; mimeType: string }> {
    const baseUrl = config.baseUrl || "https://api.bfl.ai/v1";
    const submitUrl = joinUrl(baseUrl, encodeURIComponent(config.model));
    const payload: Record<string, unknown> = {
      prompt: req.prompt,
      aspect_ratio: req.aspectRatio,
      ...(req.seed !== undefined ? { seed: req.seed } : {}),
    };
    if (refDataUrls.length > 0) {
      const m = /^data:[^;]+;base64,(.*)$/s.exec(refDataUrls[0]!);
      payload.image_prompt = m ? m[1] : refDataUrls[0];
    }

    const submitRes = await fetch(submitUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-key": config.apiKey.trim(),
      },
      body: JSON.stringify(payload),
      signal: req.signal,
    });
    const submitRaw = await submitRes.text();
    const submitBody = (submitRaw ? JSON.parse(submitRaw) : {}) as Record<string, unknown>;
    if (!submitRes.ok) {
      throw new Error(`BFL submit HTTP ${submitRes.status}: ${submitRaw.slice(0, 200)}`);
    }

    const pollingUrl =
      typeof submitBody.polling_url === "string"
        ? submitBody.polling_url
        : typeof submitBody.id === "string"
          ? joinUrl(baseUrl, `get_result?id=${encodeURIComponent(submitBody.id)}`)
          : "";
    if (!pollingUrl) {
      throw new Error("BFL did not return polling_url or task id");
    }

    const deadline = Date.now() + 180_000;
    while (Date.now() < deadline) {
      if (req.signal?.aborted) throw new Error("Image generation aborted");
      await new Promise((r) => setTimeout(r, 1500));
      const pollRes = await fetch(pollingUrl, {
        headers: { "x-key": config.apiKey.trim() },
        signal: req.signal,
      });
      const pollBody = (await pollRes.json()) as Record<string, unknown>;
      const status = String(pollBody.status ?? "");
      if (status === "Ready") {
        const resultObj = pollBody.result as Record<string, unknown> | undefined;
        const sampleUrl = typeof resultObj?.sample === "string" ? resultObj.sample : "";
        if (!sampleUrl) throw new Error("BFL Ready result missing sample URL");
        const dl = await this.fetchResultImageUrl(sampleUrl, baseUrl, req.signal);
        return { bytes: dl.buffer, mimeType: dl.mimeType };
      }
      if (status === "Error" || status === "Content Moderated" || status === "Failed") {
        throw new Error(`BFL image generation ${status}`);
      }
    }
    throw new Error("BFL image generation timed out");
  }

  async testConnection(config: ProviderConfig, signal?: AbortSignal): Promise<ProviderTestResult> {
    if (config.dryRun) {
      return {
        ok: true,
        latencyMs: 1,
        message: "Dry-Run mode active (local slate images)",
        dryRun: true,
      };
    }

    if (!config.apiKey.trim()) {
      return { ok: false, latencyMs: 0, message: "Missing API Key", dryRun: false };
    }

    const protocol = resolveImageProtocol(config);
    const start = Date.now();
    const timeoutSignal = AbortSignal.timeout(12_000);
    const mergedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

    try {
      const baseUrl = config.baseUrl.trim();
      if (protocol === "gemini") {
        const res = await fetch(
          `${joinUrl(baseUrl, "models")}?key=${encodeURIComponent(config.apiKey.trim())}`,
          { signal: mergedSignal },
        );
        const latencyMs = Date.now() - start;
        return res.ok
          ? { ok: true, latencyMs, message: `Connected (${config.model})`, dryRun: false }
          : { ok: false, latencyMs, message: `HTTP ${res.status}`, dryRun: false };
      }
      if (protocol === "bfl") {
        const res = await fetch(joinUrl(baseUrl, "get_result?id=ping"), {
          headers: { "x-key": config.apiKey.trim() },
          signal: mergedSignal,
        });
        const latencyMs = Date.now() - start;
        const ok = res.status !== 401 && res.status !== 403;
        return {
          ok,
          latencyMs,
          message: ok ? `BFL reachable (${config.model})` : `Auth failed (HTTP ${res.status})`,
          dryRun: false,
        };
      }
      const res = await fetch(joinUrl(baseUrl, "models"), {
        headers: { Authorization: `Bearer ${config.apiKey.trim()}` },
        signal: mergedSignal,
      });
      const latencyMs = Date.now() - start;
      // Some image gateways only expose /images/generations and return 404 on /models
      if (res.ok || (protocol !== "openai" && res.status === 404)) {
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
