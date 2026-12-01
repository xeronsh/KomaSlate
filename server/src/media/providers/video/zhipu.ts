import { fitRatio, joinUrl } from "./duration.js";
import { VideoJobError, readJson, record, text } from "./errors.js";
import { bearer, jsonInit } from "./http.js";
import type { VideoJobAdapter } from "./types.js";

const label = "Zhipu CogVideoX";
const SIZE: Record<string, string> = {
  "16:9": "1920x1080",
  "9:16": "1080x1920",
  "1:1": "1024x1024",
};

export const zhipu: VideoJobAdapter = {
  id: "zhipu",
  label,
  durations: () => [5, 10],
  async submit(http, req) {
    const payload: Record<string, unknown> = {
      model: req.model,
      prompt: req.prompt.slice(0, 512),
      duration: req.duration,
    };
    if (req.image) payload.image_url = req.image;
    else payload.size = SIZE[fitRatio(Object.keys(SIZE), req.ratio)];

    const response = await http.post(
      joinUrl(http.baseUrl, "videos/generations"),
      jsonInit(bearer(http), payload),
    );
    const body = await readJson({ label }, "submit", response);
    const id = text(body.id);
    if (!id) throw new VideoJobError(`${label} returned no task ID`);
    return id;
  },
  async poll(http, taskId) {
    const url = joinUrl(http.baseUrl, `async-result/${encodeURIComponent(taskId)}`);
    const body = await readJson({ label }, "poll", await http.request(url, { headers: bearer(http) }));
    const status = text(body.task_status);
    if (status === "SUCCESS") {
      const video = Array.isArray(body.video_result) ? record(body.video_result[0]) : {};
      const urlOut = text(video.url);
      return urlOut
        ? { state: "done", result: { url: urlOut } }
        : { state: "failed", message: `${label} succeeded without video URL` };
    }
    if (status === "FAIL") return { state: "failed", message: `${label} generation failed` };
    return { state: "pending" };
  },
};
