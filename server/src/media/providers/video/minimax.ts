import { joinUrl } from "./duration.js";
import { VideoJobError, readJson, record, text } from "./errors.js";
import { bearer, jsonInit } from "./http.js";
import type { VideoJobAdapter, VideoJobHttp } from "./types.js";

const label = "MiniMax";

async function call(http: VideoJobHttp, what: string, response: Promise<Response>) {
  const body = await readJson({ label }, what, await response);
  const base = record(body.base_resp);
  const code = Number(base.status_code ?? 0);
  if (code) {
    throw new VideoJobError(
      `${label} ${what} failed (${code}): ${text(base.status_msg).slice(0, 200)}`,
      0,
      code === 1002,
    );
  }
  return body;
}

export const minimax: VideoJobAdapter = {
  id: "minimax",
  label,
  durations: (model) => (/hailuo-(2\.3|02)/i.test(model) ? [6, 10] : [6]),
  async submit(http, req) {
    const payload: Record<string, unknown> = {
      model: req.model,
      prompt: req.prompt.slice(0, 2000),
      duration: req.duration,
    };
    if (req.image) payload.first_frame_image = req.image;
    const body = await call(
      http,
      "submit",
      http.post(joinUrl(http.baseUrl, "video_generation"), jsonInit(bearer(http), payload)),
    );
    const id = text(body.task_id);
    if (!id) throw new VideoJobError(`${label} returned no task ID`);
    return id;
  },
  async poll(http, taskId) {
    const url = joinUrl(http.baseUrl, `query/video_generation?task_id=${encodeURIComponent(taskId)}`);
    const body = await call(http, "poll", http.request(url, { headers: bearer(http) }));
    const status = text(body.status);
    if (status === "Fail") return { state: "failed", message: `${label} generation failed` };
    if (status !== "Success") return { state: "pending" };
    const fileId = text(body.file_id);
    if (!fileId) return { state: "failed", message: `${label} succeeded without file_id` };
    const fileUrl = joinUrl(http.baseUrl, `files/retrieve?file_id=${encodeURIComponent(fileId)}`);
    const file = record((await call(http, "retrieve file", http.request(fileUrl, { headers: bearer(http) }))).file);
    const download = text(file.download_url);
    return download
      ? { state: "done", result: { url: download } }
      : { state: "failed", message: `${label} returned no download_url` };
  },
};
