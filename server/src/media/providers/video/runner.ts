import { VideoJobError } from "./errors.js";
import type { VideoJobAdapter, VideoJobHttp, VideoJobRequest, VideoJobResult } from "./types.js";

export interface VideoJobRunOptions {
  pollMs: number;
  maxWaitMs: number;
  wait(ms: number): Promise<void>;
  throwIfAborted(): void;
  isAborted(): boolean;
  onProgress?: (progress: number, message?: string) => void;
  now?: () => number;
}

const MAX_POLL_FAILURES = 5;

export async function runVideoJob(
  adapter: VideoJobAdapter,
  http: VideoJobHttp,
  request: VideoJobRequest,
  options: VideoJobRunOptions,
): Promise<VideoJobResult> {
  const now = options.now ?? Date.now;
  options.throwIfAborted();
  options.onProgress?.(10, `Submitting job to ${adapter.label}...`);
  const submitted = await adapter.submit(http, request);
  if (typeof submitted !== "string") {
    return submitted.immediate;
  }

  const taskId = submitted;
  const start = now();
  const deadline = start + options.maxWaitMs;
  let failures = 0;

  while (now() < deadline) {
    await options.wait(options.pollMs * (failures ? 2 ** Math.min(failures, 4) : 1));
    options.throwIfAborted();

    let state;
    try {
      state = await adapter.poll(http, taskId, request);
    } catch (error) {
      if (options.isAborted()) throw error;
      const transient = error instanceof VideoJobError ? error.retryable : true;
      if (!transient || ++failures >= MAX_POLL_FAILURES) throw error;
      continue;
    }

    failures = 0;
    if (state.state === "done") return state.result;
    if (state.state === "failed") throw new VideoJobError(state.message);

    const elapsedRatio = Math.min(1, (now() - start) / Math.max(1, options.maxWaitMs));
    options.onProgress?.(Math.min(85, Math.round(15 + elapsedRatio * 70)), `Rendering on ${adapter.label}...`);
  }

  throw new VideoJobError(
    `${adapter.label} video generation timed out after ${Math.round(options.maxWaitMs / 60_000)} minutes`,
  );
}
