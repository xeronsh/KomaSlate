import { fitRatio, joinUrl, splitDataUrl } from "./duration.js";
import { VideoJobError, readJson, record, text } from "./errors.js";
import { bearer, jsonInit } from "./http.js";
import type { VideoJobAdapter, VideoJobHttp } from "./types.js";

const label = "Kling";

function businessError(body: Record<string, unknown>): void {
  const code = Number(body.code ?? 0);
  if (!code) return;
  throw new VideoJobError(`${label} error (${code}): ${text(body.message).slice(0, 200)}`);
}

async function call(http: VideoJobHttp, what: string, response: Promise<Response>) {
  const body = await readJson({ label }, what, await response);
  businessError(body);
  return body;
}

export const kling: VideoJobAdapter = {
  id: "kling",
  label,
  durations(model) {
    if (/^kling-4/.test(model)) return { min: 3, max: 30 };
    if (/^kling-3/.test(model)) return { min: 3, max: 15 };
    return [5, 10];
  },
  async submit(http, req) {
    const settings: Record<string, unknown> = { resolution: "720p", duration: req.duration };
    const model = encodeURIComponent(req.model);
    let path: string;
    let payload: Record<string, unknown>;
    if (req.image) {
      const inline = splitDataUrl(req.image);
      path = `image-to-video/${model}`;
      payload = {
        contents: [
          { type: "prompt", text: req.prompt },
          { type: "first_frame", url: inline ? inline.base64 : req.image },
        ],
        settings,
      };
    } else {
      const ratios = /^kling-4/.test(req.model)
        ? ["16:9", "9:16", "1:1", "21:9"]
        : ["16:9", "9:16", "1:1"];
      settings.aspect_ratio = fitRatio(ratios, req.ratio);
      path = `text-to-video/${model}`;
      payload = { prompt: req.prompt, settings };
    }
    const body = await call(
      http,
      "submit",
      http.post(joinUrl(http.baseUrl, path), jsonInit(bearer(http), payload)),
    );
    const id = text(record(body.data).id) || text(record(body.data).task_id);
    if (!id) throw new VideoJobError(`${label} returned no task ID`);
    return id;
  },
  async poll(http, taskId) {
    const url = joinUrl(http.baseUrl, `tasks?task_ids=${encodeURIComponent(taskId)}`);
    const body = await call(http, "poll", http.request(url, { headers: bearer(http) }));
    const task = record(Array.isArray(body.data) ? body.data[0] : body.data);
    const status = text(task.status);
    if (status === "succeeded") {
      const outputs = Array.isArray(task.outputs) ? task.outputs.map(record) : [];
      const video =
        outputs.find((item) => item.type === "video" && text(item.url)) ??
        outputs.find((item) => text(item.url));
      if (!video) return { state: "failed", message: `${label} succeeded without video URL` };
      return { state: "done", result: { url: text(video.url) } };
    }
    if (status === "failed") {
      return {
        state: "failed",
        message: `${label} generation failed: ${text(task.message).slice(0, 200) || "unknown"}`,
      };
    }
    return { state: "pending" };
  },
};
