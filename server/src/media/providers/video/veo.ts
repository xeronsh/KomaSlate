import { fitRatio, joinUrl, splitDataUrl } from "./duration.js";
import { VideoJobError, readJson, record, text } from "./errors.js";
import { jsonInit } from "./http.js";
import type { VideoJobAdapter, VideoJobHttp } from "./types.js";

const label = "Google Veo";

function veoAuth(http: VideoJobHttp): Record<string, string> {
  return http.apiKey.startsWith("ya29.")
    ? { Authorization: `Bearer ${http.apiKey.trim()}` }
    : { "x-goog-api-key": http.apiKey.trim() };
}

function isGeminiDeveloperApi(baseUrl: string): boolean {
  return baseUrl.toLowerCase().includes("generativelanguage.googleapis.com");
}

function modelUrl(http: VideoJobHttp, model: string, method: string): string {
  const prefix = isGeminiDeveloperApi(http.baseUrl)
    ? `models/${encodeURIComponent(model)}:${method}`
    : `publishers/google/models/${encodeURIComponent(model)}:${method}`;
  return joinUrl(http.baseUrl, prefix);
}

export const veo: VideoJobAdapter = {
  id: "veo",
  label,
  durations: () => [4, 6, 8],
  async submit(http, req) {
    const instance: Record<string, unknown> = { prompt: req.prompt };
    if (req.image) {
      const inline = splitDataUrl(req.image);
      if (!inline) throw new VideoJobError(`${label} requires inline base64 image data URL`);
      instance.image = { bytesBase64Encoded: inline.base64, mimeType: inline.mime };
    }
    const payload = {
      instances: [instance],
      parameters: {
        sampleCount: 1,
        durationSeconds: req.duration,
        aspectRatio: fitRatio(["16:9", "9:16"], req.ratio),
        ...(req.negativePrompt ? { negativePrompt: req.negativePrompt } : {}),
      },
    };
    const body = await readJson(
      { label },
      "submit",
      await http.post(modelUrl(http, req.model, "predictLongRunning"), jsonInit(veoAuth(http), payload)),
    );
    const name = text(body.name);
    if (!name) throw new VideoJobError(`${label} returned no operation name`);
    return name;
  },
  async poll(http, operationName, req) {
    const response = isGeminiDeveloperApi(http.baseUrl)
      ? await http.request(joinUrl(http.baseUrl, operationName), { headers: veoAuth(http) })
      : await http.request(
          modelUrl(http, req.model, "fetchPredictOperation"),
          jsonInit(veoAuth(http), { operationName }),
        );
    const body = await readJson({ label }, "poll", response);
    if (!body.done) return { state: "pending" };

    const error = record(body.error);
    if (Object.keys(error).length) {
      return { state: "failed", message: `${label} failed: ${text(error.message).slice(0, 200)}` };
    }

    const result = record(body.response);
    const generateResp = record(result.generateVideoResponse);
    const samples = Array.isArray(generateResp.generatedSamples) ? generateResp.generatedSamples : [];
    const sampleVideo = samples[0] ? record(record(samples[0]).video) : {};
    if (text(sampleVideo.uri)) {
      return { state: "done", result: { url: text(sampleVideo.uri) } };
    }

    const video = Array.isArray(result.videos) ? record(result.videos[0]) : {};
    const bytes = text(video.bytesBase64Encoded);
    if (bytes) return { state: "done", result: { bytes: Buffer.from(bytes, "base64") } };
    if (text(video.uri)) return { state: "done", result: { url: text(video.uri) } };
    if (text(video.gcsUri)) {
      return { state: "failed", message: `${label} wrote to Cloud Storage gs:// URI which is unsupported` };
    }
    if (Number(result.raiMediaFilteredCount ?? 0) > 0) {
      return { state: "failed", message: `${label} output blocked by safety filter` };
    }
    return { state: "failed", message: `${label} completed without video output` };
  },
};
