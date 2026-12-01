import type { AspectRatio } from "@komaslate/shared";

/**
 * Format seconds into cinema timecode `MM:SS.d` or `HH:MM:SS.d`.
 */
export function formatTimecode(totalSeconds: number): string {
  const safe = Math.max(0, Number.isFinite(totalSeconds) ? totalSeconds : 0);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);

  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  if (hours > 0) {
    const hh = String(hours).padStart(2, "0");
    return `${hh}:${mm}:${ss}.${tenths}`;
  }
  return `${mm}:${ss}.${tenths}`;
}

/**
 * Format shot number as `S01`, `S02`, ...
 */
export function formatShotCode(shotNumber: number): string {
  return `S${String(Math.max(1, shotNumber)).padStart(2, "0")}`;
}

/**
 * Format seconds compactly like `3.0s`.
 */
export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  return `${safe.toFixed(1)}s`;
}

/**
 * CSS aspect-ratio class or inline style value matching project aspect ratio.
 */
export function aspectRatioCss(ratio: AspectRatio): string {
  switch (ratio) {
    case "9:16":
      return "9 / 16";
    case "1:1":
      return "1 / 1";
    case "4:3":
      return "4 / 3";
    case "16:9":
    default:
      return "16 / 9";
  }
}

/**
 * Normalize media path to `/media/...` URL.
 */
export function mediaUrl(path?: string | null): string | undefined {
  if (!path) return undefined;
  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("/")) {
    return path;
  }
  return `/media/${path.replace(/^\/+/, "")}`;
}

/**
 * Heuristic check whether an asset path or prompt came from dry-run slate generation.
 */
export function isDryRunAsset(path?: string | null): boolean {
  if (!path) return false;
  return /dry[-_]?run/i.test(path);
}
