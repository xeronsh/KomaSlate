import { fitRatio, joinUrl } from "./duration.js";
import { VideoJobError, readJson, record, text } from "./errors.js";
import { jsonInit } from "./http.js";
import type { VideoJobAdapter, VideoJobHttp } from "./types.js";

const label = "Vidu";
const tokenHeader = (http: VideoJobHttp) => ({ Authorization: `Token ${http.apiKey.trim()}` });

function viduEndpoint(baseUrl: string, suffix: string): string {
  const clean = baseUrl.replace(/\/+$/, "");
  if (clean.endsWith("/ent/v2")) {
    return `${clean}/${suffix.replace(/^\/+/, "")}`;
  }
  return joinUrl(clean, `ent/v2/${suffix.replace(/^\/+/, "")}`);
}

export const vidu: VideoJobAdapter = {
  id: "vidu",
  label,
  durations(model) {
    if (/^viduq3/.test(model)) return { min: 1, max: 16 };
    if (/^viduq2/.test(model)) return { min: 1, max: 10 };
    if (/^viduq1/.test(model)) return [5];
    if (/^vidu2/.test(model)) return [4, 8];
    return { min: 1, max: 10 };
  },
  async submit(http, req) {
    const payload: Record<string, unknown> = {
      model: req.model,
      prompt: req.prompt,
      duration: req.duration,
    };
    let suffix = "text2video";
    if (req.image) {
      suffix = "img2video";
      payload.images = [req.image];
    } else {
      payload.aspect_ratio = fitRatio(["16:9", "9:16", "1:1", "4:3", "3:4"], req.ratio);
    }
    const response = await http.post(
      viduEndpoint(http.baseUrl, suffix),
      jsonInit(tokenHeader(http), payload),
    );
    const body = await readJson({ label }, "submit", response);
    if (text(body.state) === "failed") {
      throw new VideoJobError(`${label} submit failed: ${text(body.err_code) || "unknown"}`);
    }
    const id = text(body.task_id);
    if (!id) throw new VideoJobError(`${label} returned no task ID`);
    return id;
  },
  async poll(http, taskId) {
    const url = viduEndpoint(http.baseUrl, `tasks/${encodeURIComponent(taskId)}/creations`);
    const body = await readJson({ label }, "poll", await http.request(url, { headers: tokenHeader(http) }));
    const state = text(body.state);
    if (state === "success") {
      const creation = Array.isArray(body.creations) ? record(body.creations[0]) : {};
      const urlOut = text(creation.url);
      return urlOut
        ? { state: "done", result: { url: urlOut } }
        : { state: "failed", message: `${label} succeeded without video URL` };
    }
    if (state === "failed") {
      return { state: "failed", message: `${label} failed: ${text(body.err_code) || "unknown"}` };
    }
    return { state: "pending" };
  },
};
