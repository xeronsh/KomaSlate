export interface VideoJobRequest {
  model: string;
  prompt: string;
  /** data:image/...;base64,... or http(s) URL; null for text-to-video */
  image: string | null;
  lastImage?: string | null;
  duration: number;
  ratio: string;
  negativePrompt?: string;
}

export interface VideoJobHttp {
  baseUrl: string;
  apiKey: string;
  post(url: string, init: RequestInit): Promise<Response>;
  request(url: string, init?: RequestInit): Promise<Response>;
}

export type VideoJobResult =
  | { url: string }
  | { bytes: Buffer };

export type VideoJobState =
  | { state: "pending" }
  | { state: "done"; result: VideoJobResult }
  | { state: "failed"; message: string };

export type DurationRule = { min: number; max: number } | number[];

export interface VideoJobAdapter {
  id: string;
  label: string;
  durations(model: string): DurationRule;
  submit(http: VideoJobHttp, request: VideoJobRequest): Promise<string | { immediate: VideoJobResult }>;
  poll(http: VideoJobHttp, taskId: string, request: VideoJobRequest): Promise<VideoJobState>;
}
