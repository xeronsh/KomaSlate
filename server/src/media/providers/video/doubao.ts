import { fitRatio, joinUrl } from "./duration.js";
import { VideoJobError, readJson, record, text } from "./errors.js";
import { bearer, jsonInit } from "./http.js";
import type { VideoJobAdapter } from "./types.js";

const label = "Doubao Seedance";

export const doubao: VideoJobAdapter = {
  id: "doubao",
  label,
  durations: () => [5, 10],
  async submit(http, req) {
    const content: Array<Record<string, unknown>> = [{ type: "text", text: req.prompt }];
    if (req.image) {
      content.push({
        type: "image_url",
        image_url: { url: req.image },
        ...(req.lastImage ? { role: "first_frame" } : {}),
      });
    }
    if (req.lastImage) {
      content.push({
        type: "image_url",
        image_url: { url: req.lastImage },
        role: "last_frame",
      });
    }

    const payload: Record<string, unknown> = {
      model: req.model,
      content,
      duration: req.duration,
      ratio: fitRatio(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"], req.ratio),
    };

    const url = joinUrl(http.baseUrl || "https://ark.cn-beijing.volces.com/api/v3", "contents/generations/tasks");
    const body = await readJson({ label }, "submit", await http.post(url, jsonInit(bearer(http), payload)));
    const id = text(body.id);
    if (!id) throw new VideoJobError(`${label} returned no task ID`);
    return id;
  },
  async poll(http, taskId) {
    const url = joinUrl(
      http.baseUrl || "https://ark.cn-beijing.volces.com/api/v3",
      `contents/generations/tasks/${encodeURIComponent(taskId)}`,
    );
    const body = await readJson({ label }, "poll", await http.request(url, { headers: bearer(http) }));
    const status = text(body.status).toLowerCase();
    if (status === "succeeded") {
      const content = record(body.content);
      const videoUrl = text(content.video_url);
      return videoUrl
        ? { state: "done", result: { url: videoUrl } }
        : { state: "failed", message: `${label} succeeded without video_url` };
    }
    if (status === "failed" || status === "cancelled" || status === "canceled") {
      const errObj = record(body.error);
      return {
        state: "failed",
        message: `${label} ${status}: ${text(errObj.message) || text(body.error) || "unknown"}`,
      };
    }
    return { state: "pending" };
  },
};
