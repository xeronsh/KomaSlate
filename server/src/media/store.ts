import { execFile } from "node:child_process";
import { lookup } from "node:dns/promises";
import { createHash } from "node:crypto";
import {
  createWriteStream,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  unlinkSync,
} from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { basename, dirname, extname, join, posix, resolve, sep } from "node:path";
import { promisify } from "node:util";
import type { MediaStore, StoredAsset } from "./contract.js";

const execFileAsync = promisify(execFile);

const DEFAULT_MAX_DOWNLOAD_BYTES = 256 * 1024 * 1024;
const DEFAULT_DOWNLOAD_TIMEOUT_MS = 60_000;
const MAX_REDIRECTS = 5;

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".zip": "application/zip",
  ".srt": "application/x-subrip",
  ".fcpxml": "application/xml",
  ".json": "application/json",
};

export function detectMimeType(filenameOrExt: string, fallback = "application/octet-stream"): string {
  const ext = extname(filenameOrExt).toLowerCase() || (filenameOrExt.startsWith(".") ? filenameOrExt.toLowerCase() : "");
  return MIME_BY_EXT[ext] ?? fallback;
}

export function sniffMediaMime(bytes: Buffer): string | null {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") {
    return "image/webp";
  }
  if (bytes.length >= 6 && /^GIF8[79]a$/.test(bytes.subarray(0, 6).toString("ascii"))) {
    return "image/gif";
  }
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WAVE") {
    return "audio/wav";
  }
  if (
    (bytes.length >= 3 && bytes.subarray(0, 3).toString("ascii") === "ID3") ||
    (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0)
  ) {
    return "audio/mpeg";
  }
  if (bytes.length >= 8 && bytes.subarray(4, 8).toString("ascii") === "ftyp") {
    return "video/mp4";
  }
  const head = bytes.subarray(0, 512).toString("utf8").trimStart();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) {
    return "image/svg+xml";
  }
  return null;
}

export function extFromMimeType(mimeType: string): string {
  const clean = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  for (const [ext, mime] of Object.entries(MIME_BY_EXT)) {
    if (mime === clean) return ext;
  }
  return "";
}

/**
 * Returns true only when `address` is a globally routable public IPv4/IPv6 address.
 * Blocks loopback, RFC1918, link-local (169.254.0.0/16, fe80::/10), 0.0.0.0/8,
 * CGNAT, multicast, IPv6 ULA (fc00::/7), and IPv4-mapped IPv6 addresses pointing to private ranges.
 */
export function isPublicIpAddress(address: string): boolean {
  const trimmed = address.trim().replace(/^\[|\]$/g, "").split("%")[0] ?? "";
  const ipVersion = isIP(trimmed);
  if (ipVersion === 4) {
    const parts = trimmed.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return false;
    const [a, b, c] = parts as [number, number, number, number];
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
    if (a === 169 && b === 254) return false; // Link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return false; // RFC1918
    if (a === 192 && (b === 0 || b === 168)) return false; // IETF / RFC1918
    if (a === 198 && (b === 18 || b === 19 || b === 51)) return false; // Benchmark / TEST-NET-2
    if (a === 203 && b === 0 && c === 113) return false; // TEST-NET-3
    return true;
  }
  if (ipVersion !== 6) return false;

  const lower = trimmed.toLowerCase();
  // Check IPv4-mapped / IPv4-compatible IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (lower.includes(".")) {
    const v4Match = lower.match(/(\d+\.\d+\.\d+\.\d+)$/);
    return v4Match ? isPublicIpAddress(v4Match[1]!) : false;
  }

  const parts = lower.split("::");
  if (parts.length > 2) return false;
  const left = parts[0] ? parts[0].split(":").filter(Boolean) : [];
  const right = parts[1] ? parts[1].split(":").filter(Boolean) : [];
  if (parts.length === 1 && left.length !== 8) return false;
  const missing = 8 - left.length - right.length;
  if (missing < 0) return false;
  const words = parts.length === 1 ? left : [...left, ...Array<string>(missing).fill("0"), ...right];
  if (words.length !== 8) return false;

  let value = 0n;
  for (const w of words) {
    const n = Number.parseInt(w, 16);
    if (Number.isNaN(n) || n < 0 || n > 0xffff) return false;
    value = (value << 16n) | BigInt(n);
  }

  // ::ffff:0:0/96 IPv4-mapped IPv6 in hex form
  if ((value >> 32n) === 0xffffn) {
    const v4 = `${Number((value >> 24n) & 0xffn)}.${Number((value >> 16n) & 0xffn)}.${Number((value >> 8n) & 0xffn)}.${Number(value & 0xffn)}`;
    return isPublicIpAddress(v4);
  }

  const inRange = (network: bigint, bits: number) =>
    (value >> BigInt(128 - bits)) === (network >> BigInt(128 - bits));

  // Unspecified ::/128, loopback ::1/128
  if (value === 0n || value === 1n) return false;
  // IPv6 ULA fc00::/7
  if (inRange(0xfc00n << 112n, 7)) return false;
  // IPv6 link-local fe80::/10
  if (inRange(0xfe80n << 112n, 10)) return false;
  // IPv6 multicast ff00::/8
  if (inRange(0xff00n << 112n, 8)) return false;
  // Global unicast 2000::/3 excluding Teredo/docs/6to4/etc.
  return (
    inRange(0x2000n << 112n, 3) &&
    !inRange(0x2001n << 112n, 23) &&
    !inRange(0x2001_0db8n << 96n, 32) &&
    !inRange(0x2002n << 112n, 16) &&
    !inRange(0x3fffn << 112n, 20)
  );
}

export type DnsLookupFn = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

export interface SafeDownloadOptions {
  maxBytes?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Optional custom DNS lookup (mainly for deterministic testing). */
  lookupFn?: DnsLookupFn;
}

const defaultLookup: DnsLookupFn = async (hostname: string) => {
  const res = await lookup(hostname, { all: true, verbatim: true });
  return res.map((r) => ({ address: r.address, family: r.family }));
};

function sanitizeSegment(segment: string, label: string): string {
  const cleaned = segment.trim();
  if (
    !cleaned ||
    cleaned === "." ||
    cleaned === ".." ||
    cleaned.includes("/") ||
    cleaned.includes("\\") ||
    cleaned.includes("\0")
  ) {
    throw new Error(`Invalid ${label}: "${segment}"`);
  }
  return cleaned;
}

function sanitizeFilename(filename: string): string {
  const base = basename(filename.trim());
  if (!base || base === "." || base === ".." || base.includes("/") || base.includes("\\") || base.includes("\0")) {
    throw new Error(`Invalid filename: "${filename}"`);
  }
  return base;
}

export function normalizeRelativeMediaPath(input: string): string {
  let raw = input.trim().replaceAll("\\", "/");
  if (raw.startsWith("/media/")) {
    raw = raw.slice("/media/".length);
  }
  if (!raw || raw.startsWith("/") || raw.includes("\0")) {
    throw new Error(`Invalid media path: "${input}"`);
  }
  const normalized = posix.normalize(raw);
  if (
    !normalized ||
    normalized === "." ||
    normalized === ".." ||
    normalized.startsWith("../") ||
    normalized.startsWith("/")
  ) {
    throw new Error(`Path traversal rejected: "${input}"`);
  }
  return normalized;
}

/**
 * SSRF-safe remote download: validates scheme, blocks private/loopback/link-local/ULA IPs
 * via DNS resolution pinning on every redirect hop, and enforces a strict byte cap.
 */
export async function downloadSafeUrl(
  url: string,
  options: SafeDownloadOptions = {},
): Promise<{ buffer: Buffer; mimeType: string }> {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_DOWNLOAD_BYTES;
  const timeoutMs = options.timeoutMs ?? DEFAULT_DOWNLOAD_TIMEOUT_MS;
  const deadline = Date.now() + timeoutMs;
  const lookupFn = options.lookupFn ?? defaultLookup;

  let current: URL;
  try {
    current = new URL(url);
  } catch {
    throw new Error(`Invalid URL: ${url}`);
  }

  for (let redirects = 0; ; redirects += 1) {
    if (options.signal?.aborted) {
      throw new Error("Download aborted");
    }
    if ((current.protocol !== "http:" && current.protocol !== "https:") || current.username || current.password) {
      throw new Error(`Blocked unsafe URL scheme or credentials: ${current.protocol}`);
    }

    const host = current.hostname.replace(/^\[|\]$/g, "");
    if (!host || host.toLowerCase() === "localhost") {
      throw new Error(`Blocked unsafe host: ${current.hostname}`);
    }

    let resolved: Array<{ address: string; family: number }>;
    if (isIP(host) !== 0) {
      if (!isPublicIpAddress(host)) {
        throw new Error(`Blocked non-public IP address: ${host}`);
      }
      resolved = [{ address: host, family: isIP(host) }];
    } else {
      let dnsTimer: ReturnType<typeof setTimeout> | undefined;
      resolved = await Promise.race([
        lookupFn(host),
        new Promise<never>((_, reject) => {
          dnsTimer = setTimeout(
            () => reject(new Error(`DNS lookup timed out for ${host}`)),
            Math.max(1, Math.min(10_000, deadline - Date.now())),
          );
        }),
      ]).finally(() => clearTimeout(dnsTimer));

      if (!resolved.length || resolved.some((entry) => !isPublicIpAddress(entry.address))) {
        throw new Error(`Blocked URL resolving to non-public IP: ${host}`);
      }
    }

    const pinned = resolved[0]!;
    const hop = await new Promise<{ location?: string; buffer?: Buffer; contentType?: string }>((resolveHop, reject) => {
      if (options.signal?.aborted) {
        reject(new Error("Download aborted"));
        return;
      }
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        reject(new Error("Download timed out"));
        return;
      }

      const reqFn = current.protocol === "https:" ? httpsRequest : httpRequest;
      const req = reqFn(
        current,
        {
          signal: options.signal,
          timeout: remaining,
          lookup: (_hostname, _opts, cb) => cb(null, pinned.address, pinned.family),
        },
        (res) => {
          const status = res.statusCode ?? 0;
          if (status >= 300 && status < 400 && res.headers.location) {
            res.resume();
            resolveHop({ location: res.headers.location });
            return;
          }
          if (status < 200 || status >= 300) {
            res.resume();
            reject(new Error(`Remote server returned HTTP ${status}`));
            return;
          }
          const declared = Number(res.headers["content-length"] ?? 0);
          if (Number.isFinite(declared) && declared > maxBytes) {
            res.resume();
            reject(new Error(`Remote file exceeds max byte cap (${maxBytes} bytes)`));
            return;
          }

          const chunks: Buffer[] = [];
          let totalBytes = 0;
          res.on("data", (chunk: Buffer) => {
            totalBytes += chunk.length;
            if (totalBytes > maxBytes) {
              res.destroy(new Error(`Remote file exceeds max byte cap (${maxBytes} bytes)`));
              return;
            }
            if (Date.now() > deadline) {
              res.destroy(new Error("Download timed out"));
              return;
            }
            chunks.push(chunk);
          });
          res.once("end", () => {
            const buffer = Buffer.concat(chunks, totalBytes);
            const contentType = typeof res.headers["content-type"] === "string"
              ? res.headers["content-type"].split(";")[0]?.trim()
              : undefined;
            resolveHop({ buffer, contentType });
          });
          res.once("error", reject);
        },
      );
      req.once("timeout", () => req.destroy(new Error("Download timed out")));
      req.once("error", reject);
      req.end();
    });

    if (hop.location) {
      if (redirects >= MAX_REDIRECTS) {
        throw new Error("Too many redirects");
      }
      current = new URL(hop.location, current);
      continue;
    }

    const buffer = hop.buffer ?? Buffer.alloc(0);
    const mimeType = sniffMediaMime(buffer) ?? hop.contentType ?? "application/octet-stream";
    return { buffer, mimeType };
  }
}

export class LocalMediaStore implements MediaStore {
  private readonly rootDir: string;

  constructor(dataDir: string) {
    this.rootDir = resolve(dataDir, "media");
    mkdirSync(this.rootDir, { recursive: true });
  }

  getRootDir(): string {
    return this.rootDir;
  }

  resolvePath(relativePath: string): string {
    const normalized = normalizeRelativeMediaPath(relativePath);
    const rootReal = realpathSync(this.rootDir);
    const target = resolve(rootReal, ...normalized.split("/"));
    if (target !== rootReal && !target.startsWith(`${rootReal}${sep}`)) {
      throw new Error(`Path escapes media root: "${relativePath}"`);
    }
    if (existsSync(target)) {
      const targetReal = realpathSync(target);
      if (targetReal !== rootReal && !targetReal.startsWith(`${rootReal}${sep}`)) {
        throw new Error(`Symlink escapes media root: "${relativePath}"`);
      }
      return targetReal;
    }
    return target;
  }

  getPublicUrl(relativePath: string): string {
    const normalized = normalizeRelativeMediaPath(relativePath);
    return `/media/${normalized}`;
  }

  async saveBuffer(
    projectId: string,
    subdir: string,
    filename: string,
    data: Buffer | Uint8Array,
    mimeType?: string,
  ): Promise<StoredAsset> {
    const safeProj = sanitizeSegment(projectId, "projectId");
    const safeSubdir = subdir
      .split("/")
      .filter(Boolean)
      .map((s) => sanitizeSegment(s, "subdir"))
      .join("/");
    if (!safeSubdir) {
      throw new Error("subdir must not be empty");
    }
    const safeName = sanitizeFilename(filename);
    const relativePath = `${safeProj}/${safeSubdir}/${safeName}`;
    const absolutePath = this.resolvePath(relativePath);

    await mkdir(dirname(absolutePath), { recursive: true });
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
    await writeFile(absolutePath, buf);

    return {
      relativePath,
      absolutePath,
      bytes: buf.length,
      mimeType: mimeType ?? sniffMediaMime(buf) ?? detectMimeType(safeName),
    };
  }

  /**
   * Saves content-addressed buffer under `<projectId>/<subdir>/<sha256_16><ext>`.
   */
  async saveContentAddressed(
    projectId: string,
    subdir: string,
    data: Buffer | Uint8Array,
    ext: string,
    mimeType?: string,
  ): Promise<StoredAsset> {
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const digest = createHash("sha256").update(buf).digest("hex").slice(0, 16);
    const cleanExt = ext.startsWith(".") ? ext : `.${ext}`;
    return this.saveBuffer(projectId, subdir, `${digest}${cleanExt}`, buf, mimeType);
  }

  async copyFile(
    projectId: string,
    subdir: string,
    sourcePath: string,
    filename?: string,
  ): Promise<StoredAsset> {
    const resolvedSource = resolve(sourcePath);
    const buf = await readFile(resolvedSource);
    const targetName = filename ? sanitizeFilename(filename) : sanitizeFilename(basename(resolvedSource));
    return this.saveBuffer(projectId, subdir, targetName, buf);
  }

  async readBuffer(relativePath: string): Promise<Buffer> {
    const abs = this.resolvePath(relativePath);
    return readFile(abs);
  }

  async exists(relativePath: string): Promise<boolean> {
    try {
      const abs = this.resolvePath(relativePath);
      const info = await stat(abs);
      return info.isFile();
    } catch {
      return false;
    }
  }

  async deleteAsset(relativePath: string): Promise<void> {
    const abs = this.resolvePath(relativePath);
    if (existsSync(abs)) {
      unlinkSync(abs);
    }
  }

  async deleteProjectAssets(projectId: string): Promise<void> {
    const safeProj = sanitizeSegment(projectId, "projectId");
    const rootReal = realpathSync(this.rootDir);
    const projDir = resolve(rootReal, safeProj);
    if (!projDir.startsWith(`${rootReal}${sep}`)) {
      throw new Error(`Invalid projectId: "${projectId}"`);
    }
    if (existsSync(projDir)) {
      rmSync(projDir, { recursive: true, force: true });
    }
  }

  async generateThumbnail(relativePath: string, width = 480): Promise<StoredAsset | null> {
    let absSource: string;
    let normalized: string;
    try {
      normalized = normalizeRelativeMediaPath(relativePath);
      absSource = this.resolvePath(normalized);
      if (!existsSync(absSource) || !statSync(absSource).isFile()) {
        return null;
      }
    } catch {
      return null;
    }

    const safeWidth = Math.max(64, Math.min(2048, Math.round(width)));
    const parsedDir = posix.dirname(normalized);
    const ext = posix.extname(normalized).toLowerCase();
    const stem = posix.basename(normalized, ext);
    const isVideo = [".mp4", ".webm", ".mov", ".mkv", ".avi"].includes(ext);

    const candidates: Array<{ thumbExt: string; mime: string; codecArgs: string[] }> = [
      {
        thumbExt: ".webp",
        mime: "image/webp",
        codecArgs: ["-c:v", "libwebp", "-quality", "82"],
      },
      {
        thumbExt: ".jpg",
        mime: "image/jpeg",
        codecArgs: ["-q:v", "4"],
      },
    ];

    for (const candidate of candidates) {
      const thumbRelative = `${parsedDir}/${stem}_thumb${candidate.thumbExt}`;
      const thumbAbs = this.resolvePath(thumbRelative);
      const args = [
        "-v",
        "error",
        "-y",
        ...(isVideo ? ["-ss", "0.2"] : []),
        "-i",
        absSource,
        "-vf",
        `scale='min(${safeWidth},iw)':-1`,
        "-frames:v",
        "1",
        ...candidate.codecArgs,
        thumbAbs,
      ];
      try {
        await execFileAsync("ffmpeg", args, { timeout: 30_000 });
        if (existsSync(thumbAbs)) {
          const info = statSync(thumbAbs);
          if (info.size > 0) {
            return {
              relativePath: thumbRelative,
              absolutePath: thumbAbs,
              bytes: info.size,
              mimeType: candidate.mime,
            };
          }
        }
      } catch {
        // Fallback to JPEG if WebP encoder is unavailable or fails
      }
    }
    return null;
  }

  async sweepOrphanMedia(referencedPaths: Set<string>): Promise<number> {
    const normalizedRefs = new Set<string>();
    for (const ref of referencedPaths) {
      try {
        normalizedRefs.add(normalizeRelativeMediaPath(ref));
      } catch {
        // Ignore invalid paths in caller's set
      }
    }

    const rootReal = realpathSync(this.rootDir);
    let deleted = 0;

    const walk = (currentDir: string, relPrefix: string): boolean => {
      const entries = readdirSync(currentDir, { withFileTypes: true });
      let hasSurvivors = false;
      for (const entry of entries) {
        const full = join(currentDir, entry.name);
        const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
        const lstat = lstatSync(full);
        if (lstat.isSymbolicLink()) {
          continue;
        }
        if (lstat.isDirectory()) {
          const dirHasSurvivors = walk(full, rel);
          if (!dirHasSurvivors) {
            try {
              rmSync(full, { recursive: true, force: true });
            } catch {
              hasSurvivors = true;
            }
          } else {
            hasSurvivors = true;
          }
        } else if (lstat.isFile()) {
          if (!normalizedRefs.has(rel)) {
            unlinkSync(full);
            deleted += 1;
          } else {
            hasSurvivors = true;
          }
        }
      }
      return hasSurvivors;
    };

    if (existsSync(rootReal)) {
      walk(rootReal, "");
    }
    return deleted;
  }

  async downloadSafeUrl(url: string, options?: SafeDownloadOptions): Promise<{ buffer: Buffer; mimeType: string }> {
    return downloadSafeUrl(url, options);
  }
}

export function downloadToFileStream(url: string, destPath: string, options?: SafeDownloadOptions): Promise<number> {
  return downloadSafeUrl(url, options).then(async ({ buffer }) => {
    await writeFile(destPath, buffer);
    return buffer.length;
  });
}

export function createStreamTarget(destPath: string) {
  return createWriteStream(destPath, { flags: "wx" });
}
