import { fitRatio, joinUrl } from "./duration.js";
import { VideoJobError, readJson, record, text } from "./errors.js";
import { bearer, jsonInit } from "./http.js";
import type { VideoJobAdapter } from "./types.js";

const label = "OpenAI-Compatible Video";

const DONE_STATUSES = new Set(["completed", "succeeded", "success", "done"]);
const FAILED_STATUSES = new Set(["failed", "error", "cancelled", "canceled"]);

function extractMediaUrl(body: Record<string, unknown>): string {
  for (const key of ["video_url", "url", "output_url", "result_url"]) {
    const val = text(body[key]);
    if (val) return val;
  }
  for (const key of ["output", "result", "video", "data", "content"]) {
    const container = body[key];
    const item = Array.isArray(container) ? record(container[0]) : record(container);
    for (const inner of ["url", "video_url"]) {
      const val = text(item[inner]);
      if (val) return val;
    }
  }
  return "";
}

function createEndpoint(baseUrl: string): string {
  const clean = (baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "");
  if (clean.endsWith("/videos/generations") || clean.endsWith("/videos")) {
    return clean;
  }
  return joinUrl(clean, "videos/generations");
}

function pollCandidates(baseUrl: string, taskId: string): string[] {
  const create = createEndpoint(baseUrl);
  const id = encodeURIComponent(taskId);
  const urls: string[] = [];
  if (create.includes("/generations")) {
    urls.push(`${create.split("/generations")[0]}/${id}`);
  }
  urls.push(`${create}/${id}`);
  return [...new Set(urls)];
}

export const openai: VideoJobAdapter = {
  id: "openai",
  label,
  durations: () => ({ min: 1, max: 30 }),
  async submit(http, req) {
    const payload: Record<string, unknown> = {
      model: req.model,
      prompt: req.prompt,
      duration: req.duration,
      aspect_ratio: fitRatio(["16:9", "9:16", "1:1", "4:3"], req.ratio),
    };
    if (req.image) payload.image_url = req.image;
    if (req.lastImage) payload.last_frame_image_url = req.lastImage;

    const body = await readJson(
      { label },
      "submit",
      await http.post(createEndpoint(http.baseUrl), jsonInit(bearer(http), payload)),
    );

    const directUrl = extractMediaUrl(body);
    if (directUrl) {
      return { immediate: { url: directUrl } };
    }

    const id = text(body.id) || text(body.task_id) || text(body.request_id);
    if (!id) throw new VideoJobError(`${label} returned neither media URL nor task ID`);
    return id;
  },
  async poll(http, taskId) {
    const candidates = pollCandidates(http.baseUrl, taskId);
    let lastError: unknown;
    for (const url of candidates) {
      const response = await http.request(url, { headers: bearer(http) });
      if ((response.status === 404 || response.status === 405) && url !== candidates[candidates.length - 1]) {
        continue;
      }
      const body = await readJson({ label }, "poll", response);
      const status = text(body.status).toLowerCase();
      if (DONE_STATUSES.has(status)) {
        const mediaUrl = extractMediaUrl(body);
        return mediaUrl
          ? { state: "done", result: { url: mediaUrl } }
          : { state: "failed", message: `${label} succeeded without video URL` };
      }
      if (FAILED_STATUSES.has(status)) {
        const errObj = record(body.error);
        return {
          state: "failed",
          message: `${label} ${status}: ${text(errObj.message) || text(body.message) || "unknown"}`,
        };
      }
      const fallbackUrl = extractMediaUrl(body);
      if (fallbackUrl) return { state: "done", result: { url: fallbackUrl } };
      return { state: "pending" };
    }
    throw lastError instanceof Error ? lastError : new VideoJobError(`${label} poll failed`);
  },
};
