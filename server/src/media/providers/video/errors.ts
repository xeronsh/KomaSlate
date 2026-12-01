import type { VideoJobAdapter } from "./types.js";

export class VideoJobError extends Error {
  constructor(
    message: string,
    readonly status = 0,
    readonly retryable = false,
  ) {
    super(message);
    this.name = "VideoJobError";
  }
}

const STATUS_TEXT: Record<number, string> = {
  400: "Invalid request parameters (check model, duration, or aspect ratio)",
  401: "Invalid API Key or region mismatch",
  402: "Insufficient balance",
  403: "Permission denied for model or account",
  404: "Endpoint or task not found (check Base URL)",
  429: "Rate limited or quota exhausted",
};

export function statusText(status: number): string {
  return STATUS_TEXT[status] ?? (status >= 500 ? "Upstream service temporarily unavailable" : `HTTP ${status}`);
}

export function vendorDetail(val: unknown): string {
  const s = typeof val === "string" ? val : val == null ? "" : JSON.stringify(val);
  return s.replace(/\s+/g, " ").trim().slice(0, 200);
}

export function vendorError(
  adapter: Pick<VideoJobAdapter, "label">,
  what: string,
  status: number,
  detail = "",
): VideoJobError {
  const suffix = detail ? `: ${vendorDetail(detail)}` : "";
  return new VideoJobError(
    `${adapter.label} ${what} failed (${statusText(status)})${suffix}`,
    status,
    status === 408 || status === 429 || status >= 500,
  );
}

export async function readJson(
  adapter: Pick<VideoJobAdapter, "label">,
  what: string,
  response: Response,
): Promise<Record<string, unknown>> {
  const raw = await response.text();
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    if (response.ok) {
      throw new VideoJobError(`${adapter.label} ${what} returned invalid JSON`);
    }
  }
  if (!response.ok) {
    const error = body.error && typeof body.error === "object" ? (body.error as Record<string, unknown>) : null;
    const detail = error?.message ?? body.message ?? body.msg ?? body.err_code ?? body.code ?? raw;
    throw vendorError(adapter, what, response.status, String(detail ?? ""));
  }
  return body;
}

export function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function text(value: unknown): string {
  return typeof value === "string" ? value : typeof value === "number" ? String(value) : "";
}
