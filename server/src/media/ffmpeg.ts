import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { deflateSync } from "node:zlib";
import type { AspectRatio } from "@komaslate/shared";
import type {
  FfmpegService,
  RoughCutRequest,
  RoughCutResult,
  SliceContactSheetRequest,
} from "./contract.js";
import type { LocalMediaStore } from "./store.js";

const execFileAsync = promisify(execFile);

const DEMO_FRAME_FILES = ["01_alley.jpg", "02_lens.jpg", "03_platform.jpg", "04_counter.jpg"] as const;

function resolveDemoFramePaths(): string[] {
  const moduleDir = dirname(fileURLToPath(import.meta.url));
  const candidateDirs = [
    resolve(moduleDir, "../../assets/demo-frames"),
    resolve(moduleDir, "../../../assets/demo-frames"),
    resolve(process.cwd(), "server/assets/demo-frames"),
    resolve(process.cwd(), "assets/demo-frames"),
  ];
  for (const dir of candidateDirs) {
    const paths = DEMO_FRAME_FILES.map((file) => join(dir, file));
    if (paths.every((p) => existsSync(p))) {
      return paths;
    }
  }
  return [];
}

function extractShotIndex(prompt: string, filenameHint?: string): number | null {
  if (filenameHint) {
    const hintMatch = /(?:^|[^a-z0-9])(?:shot|s)[_-]?0*(\d{1,4})(?:$|[^a-z0-9])/i.exec(filenameHint);
    if (hintMatch) {
      const n = Number.parseInt(hintMatch[1]!, 10);
      if (Number.isFinite(n) && n >= 1) return n;
    }
  }
  if (prompt) {
    const promptMatch = /(?:^|[^a-z0-9])(?:shot[\s_-]*0*(\d{1,4})|s0*(\d{2,3}))(?:$|[^a-z0-9])/i.exec(prompt);
    const raw = promptMatch?.[1] ?? promptMatch?.[2];
    if (raw) {
      const n = Number.parseInt(raw, 10);
      if (Number.isFinite(n) && n >= 1) return n;
    }
  }
  return null;
}

function pickDemoFramePath(paths: string[], prompt: string, filenameHint?: string): string | null {
  if (paths.length === 0) return null;
  const shotIndex = extractShotIndex(prompt, filenameHint);
  if (shotIndex !== null) {
    return paths[(shotIndex - 1) % paths.length]!;
  }
  const digest = createHash("sha1")
    .update(`${prompt}${filenameHint ?? ""}`)
    .digest();
  return paths[digest[0]! % paths.length]!;
}

function buildDemoGradeFilter(width: number, height: number, gradeKey: string): string {
  const digest = createHash("sha1").update(gradeKey || "grade").digest();
  const hueDeg = (((digest[0]! / 255) - 0.5) * 16).toFixed(2);
  const sat = (0.92 + (digest[1]! / 255) * 0.16).toFixed(3);
  const bright = (((digest[2]! / 255) - 0.5) * 0.08).toFixed(3);
  const contrast = (0.95 + (digest[3]! / 255) * 0.13).toFixed(3);
  return [
    `scale=${width}:${height}:force_original_aspect_ratio=increase`,
    "format=rgb24",
    `crop=${width}:${height}`,
    "setsar=1",
    `hue=h=${hueDeg}:s=${sat}`,
    `eq=brightness=${bright}:contrast=${contrast}`,
  ].join(",");
}

interface CinemaMood {
  name: string;
  top: [number, number, number];
  bottom: [number, number, number];
  glow: [number, number, number];
  secondary: [number, number, number];
}

const CINEMA_SLATE_MOODS: CinemaMood[] = [
  {
    name: "Midnight Teal-Amber Noir",
    top: [11, 24, 34],
    bottom: [8, 11, 16],
    glow: [235, 148, 38],
    secondary: [24, 96, 112],
  },
  {
    name: "Neon Rain Indigo",
    top: [18, 20, 48],
    bottom: [9, 10, 18],
    glow: [72, 168, 248],
    secondary: [118, 76, 208],
  },
  {
    name: "Golden Dusk Slate",
    top: [34, 24, 18],
    bottom: [13, 14, 19],
    glow: [245, 166, 56],
    secondary: [110, 68, 46],
  },
  {
    name: "Deep Emerald Cinema",
    top: [12, 30, 26],
    bottom: [8, 12, 12],
    glow: [36, 188, 138],
    secondary: [24, 82, 74],
  },
  {
    name: "Crimson Noir",
    top: [34, 14, 22],
    bottom: [11, 9, 14],
    glow: [224, 62, 92],
    secondary: [94, 32, 58],
  },
  {
    name: "Warm Film Sepia",
    top: [34, 27, 20],
    bottom: [12, 10, 9],
    glow: [240, 192, 108],
    secondary: [98, 74, 48],
  },
];

export function aspectRatioDimensions(
  aspectRatio: AspectRatio,
  preset: "hd" | "image" = "hd",
): { width: number; height: number } {
  if (preset === "image") {
    switch (aspectRatio) {
      case "9:16":
        return { width: 768, height: 1365 };
      case "1:1":
        return { width: 1024, height: 1024 };
      case "4:3":
        return { width: 1024, height: 768 };
      case "16:9":
      default:
        return { width: 1280, height: 720 };
    }
  }
  switch (aspectRatio) {
    case "9:16":
      return { width: 720, height: 1280 };
    case "1:1":
      return { width: 1024, height: 1024 };
    case "4:3":
      return { width: 1024, height: 768 };
    case "16:9":
    default:
      return { width: 1280, height: 720 };
  }
}

function escapeFilterPath(path: string): string {
  return path
    .replaceAll("\\", "/")
    .replaceAll(":", "\\:")
    .replaceAll("'", "\\'");
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, crcInput, crcBuf]);
}

/** Encode an RGB raw pixel buffer (filter byte 0 per row) into a PNG Buffer. */
function encodeRgbPng(width: number, height: number, raw: Buffer): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 3 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * Pure-Node cinematic storyboard plate PNG generator with smooth 2-tone lighting
 * mood gradients, radial key-light glow, 1px rule-of-thirds composition hairlines,
 * and subtle corner crop ticks.
 */
export function buildCinemaSlatePng(width: number, height: number, seedKey = "slate"): Buffer {
  const w = Math.max(16, Math.min(2048, Math.round(width)));
  const h = Math.max(16, Math.min(2048, Math.round(height)));
  const digest = createHash("sha1").update(seedKey || "slate").digest();
  const mood = CINEMA_SLATE_MOODS[digest[0]! % CINEMA_SLATE_MOODS.length]!;

  const anchorLeft = (digest[1]! & 1) === 0;
  const anchorTop = (digest[2]! & 1) === 0;
  const lightX = ((anchorLeft ? 0.30 : 0.70) + ((digest[3]! / 255) - 0.5) * 0.12) * w;
  const lightY = ((anchorTop ? 0.32 : 0.60) + ((digest[4]! / 255) - 0.5) * 0.10) * h;
  const secX = ((anchorLeft ? 0.74 : 0.26) + ((digest[5]! / 255) - 0.5) * 0.10) * w;
  const secY = ((anchorTop ? 0.72 : 0.28) + ((digest[6]! / 255) - 0.5) * 0.10) * h;
  const gradTilt = ((digest[7]! / 255) - 0.5) * 0.26;

  const maxDim = Math.max(w, h);
  const minDim = Math.min(w, h);
  const keyRadius = maxDim * 0.58;
  const keyRadius2 = keyRadius * keyRadius;
  const secRadius = maxDim * 0.68;
  const secRadius2 = secRadius * secRadius;

  // Rule-of-thirds lines and subtle camera frame guides
  const thirdX1 = Math.round(w / 3);
  const thirdX2 = Math.round((2 * w) / 3);
  const thirdY1 = Math.round(h / 3);
  const thirdY2 = Math.round((2 * h) / 3);
  const centerX = Math.floor(w / 2);
  const centerY = Math.floor(h / 2);
  const inset = Math.max(10, Math.round(minDim * 0.045));
  const arm = Math.max(8, Math.round(minDim * 0.035));
  const rightCrop = w - 1 - inset;
  const bottomCrop = h - 1 - inset;

  const [tr, tg, tb] = mood.top;
  const [br, bg, bb] = mood.bottom;
  const [gr, gg, gb] = mood.glow;
  const [sr, sg, sb] = mood.secondary;

  const rowSize = 1 + w * 3;
  const raw = Buffer.allocUnsafe(rowSize * h);
  const invW = 1 / w;
  const invH = 1 / h;

  for (let y = 0; y < h; y += 1) {
    const rowStart = y * rowSize;
    raw[rowStart] = 0; // Filter type 0 (None)
    const ny = y * invH;
    const vy = (ny - 0.5) * 2;
    const vy2 = vy * vy * 0.5;
    const dyKey = y - lightY;
    const dyKey2 = dyKey * dyKey;
    const dySec = y - secY;
    const dySec2 = dySec * dySec;
    const isThirdY = y === thirdY1 || y === thirdY2;
    const isTopCropY = y === inset;
    const isBottomCropY = y === bottomCrop;
    const inTopArmY = y >= inset && y < inset + arm;
    const inBottomArmY = y <= bottomCrop && y > bottomCrop - arm;
    const isCenterY = y === centerY;
    const inCrossY = Math.abs(y - centerY) <= 5;

    for (let x = 0; x < w; x += 1) {
      const nx = x * invW;
      let t = ny * 0.82 + nx * 0.18 + gradTilt * (nx - 0.5);
      if (t < 0) t = 0;
      else if (t > 1) t = 1;

      let r = tr + (br - tr) * t;
      let g = tg + (bg - tg) * t;
      let b = tb + (bb - tb) * t;

      const dxKey = x - lightX;
      const d2Key = dxKey * dxKey + dyKey2;
      if (d2Key < keyRadius2) {
        const u = 1 - d2Key / keyRadius2;
        const wKey = 0.24 * u * u;
        r += (gr - r) * wKey;
        g += (gg - g) * wKey;
        b += (gb - b) * wKey;
      }

      const dxSec = x - secX;
      const d2Sec = dxSec * dxSec + dySec2;
      if (d2Sec < secRadius2) {
        const u2 = 1 - d2Sec / secRadius2;
        const wSec = 0.12 * u2 * u2;
        r += (sr - r) * wSec;
        g += (sg - g) * wSec;
        b += (sb - b) * wSec;
      }

      // Soft darkroom edge vignette
      const vx = (nx - 0.5) * 2;
      const vig = 1 - 0.20 * (vx * vx * 0.5 + vy2);
      r *= vig;
      g *= vig;
      b *= vig;

      // Delicate 1px rule-of-thirds composition hairlines & corner crop ticks
      let overlayAlpha = 0;
      if (x === thirdX1 || x === thirdX2 || isThirdY) {
        overlayAlpha = 0.065;
      }
      if ((isCenterY && Math.abs(x - centerX) <= 5) || (x === centerX && inCrossY)) {
        overlayAlpha = Math.max(overlayAlpha, 0.14);
      }
      const inLeftArmX = x >= inset && x < inset + arm;
      const inRightArmX = x <= rightCrop && x > rightCrop - arm;
      const isLeftCropX = x === inset;
      const isRightCropX = x === rightCrop;
      if (
        ((isTopCropY || isBottomCropY) && (inLeftArmX || inRightArmX)) ||
        ((isLeftCropX || isRightCropX) && (inTopArmY || inBottomArmY))
      ) {
        overlayAlpha = 0.24;
      }

      if (overlayAlpha > 0) {
        r = r + (255 - r) * overlayAlpha;
        g = g + (255 - g) * overlayAlpha;
        b = b + (255 - b) * overlayAlpha;
      }

      const idx = rowStart + 1 + x * 3;
      raw[idx] = r < 0 ? 0 : r > 255 ? 255 : r | 0;
      raw[idx + 1] = g < 0 ? 0 : g > 255 ? 255 : g | 0;
      raw[idx + 2] = b < 0 ? 0 : b > 255 ? 255 : b | 0;
    }
  }

  return encodeRgbPng(w, h, raw);
}

/** Pure-Node fallback PNG generator kept for compatibility with existing exports. */
export function buildSolidPng(width: number, height: number, rgb: [number, number, number] = [17, 18, 22]): Buffer {
  const w = Math.max(16, Math.min(2048, width));
  const h = Math.max(16, Math.min(2048, height));
  const rowSize = 1 + w * 3;
  const raw = Buffer.alloc(rowSize * h);
  for (let y = 0; y < h; y += 1) {
    const rowStart = y * rowSize;
    raw[rowStart] = 0; // Filter type 0 (None)
    for (let x = 0; x < w; x += 1) {
      const idx = rowStart + 1 + x * 3;
      raw[idx] = rgb[0];
      raw[idx + 1] = rgb[1];
      raw[idx + 2] = rgb[2];
    }
  }
  return encodeRgbPng(w, h, raw);
}

/** Pure-Node fallback PCM WAV generator (16-bit mono 22050 Hz soft chime/silence). */
export function buildMinimalWav(durationSec: number, frequencyHz = 440): Buffer {
  const sampleRate = 22050;
  const dur = Math.max(0.2, Math.min(30, durationSec));
  const numSamples = Math.round(sampleRate * dur);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(1, 22); // Mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const envelope = Math.min(1, t / 0.05) * Math.min(1, (dur - t) / 0.08);
    const sample = Math.sin(2 * Math.PI * frequencyHz * t) * 0.05 * envelope;
    buf.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }
  return buf;
}

export class LocalFfmpegService implements FfmpegService {
  constructor(private readonly store: LocalMediaStore) {}

  private resolveInputPath(filePath: string): string {
    if (existsSync(filePath)) return filePath;
    return this.store.resolvePath(filePath);
  }

  private async hasAudioStream(absPath: string, signal?: AbortSignal): Promise<boolean> {
    try {
      const { stdout } = await execFileAsync(
        "ffprobe",
        ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", absPath],
        { signal, timeout: 15_000 },
      );
      return stdout.trim().length > 0;
    } catch {
      return false;
    }
  }

  async checkAvailable(): Promise<{ available: boolean; version?: string; error?: string }> {
    try {
      const { stdout } = await execFileAsync("ffmpeg", ["-version"], { timeout: 10_000 });
      const firstLine = stdout.split(/\r?\n/)[0]?.trim();
      return { available: true, version: firstLine || "ffmpeg" };
    } catch (err) {
      return {
        available: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async probeDuration(filePath: string): Promise<number> {
    const target = this.resolveInputPath(filePath);
    const { stdout } = await execFileAsync(
      "ffprobe",
      ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", target],
      { timeout: 15_000 },
    );
    const parsed = Number.parseFloat(stdout.trim());
    if (!Number.isFinite(parsed) || parsed <= 0) {
      throw new Error(`Unable to probe positive duration for "${filePath}" (got "${stdout.trim()}")`);
    }
    return Number(parsed.toFixed(3));
  }

  async generateDryRunImage(opts: {
    width: number;
    height: number;
    title: string;
    subtitle?: string;
    prompt?: string;
    filenameHint?: string;
    signal?: AbortSignal;
  }): Promise<Buffer> {
    if (opts.signal?.aborted) {
      throw new Error("Dry-run image generation aborted");
    }
    const w = Math.max(16, Math.min(2048, Math.round(opts.width)));
    const h = Math.max(16, Math.min(2048, Math.round(opts.height)));
    const promptText = opts.prompt ?? opts.subtitle ?? "";
    const hint = opts.filenameHint ?? (opts.title && opts.title !== "slate" ? opts.title : undefined);
    const seedKey = `${opts.title || "slate"}|${opts.subtitle || ""}`;

    const demoPaths = resolveDemoFramePaths();
    const chosen = pickDemoFramePath(demoPaths, promptText, hint);
    if (chosen) {
      const workDir = mkdtempSync(join(tmpdir(), "komaslate-dry-img-"));
      const outPath = join(workDir, "plate.png");
      try {
        const vf = buildDemoGradeFilter(w, h, hint || seedKey);
        await execFileAsync(
          "ffmpeg",
          ["-v", "error", "-y", "-i", chosen, "-vf", vf, "-frames:v", "1", outPath],
          { signal: opts.signal, timeout: 15_000 },
        );
        return readFileSync(outPath);
      } catch (err) {
        if (opts.signal?.aborted) throw err;
        // Fall back to pure-Node slate if ffmpeg is unavailable
      } finally {
        rmSync(workDir, { recursive: true, force: true });
      }
    }

    return buildCinemaSlatePng(w, h, seedKey);
  }

  async probeImageDimensions(
    filePath: string,
    signal?: AbortSignal,
  ): Promise<{ width: number; height: number }> {
    const target = this.resolveInputPath(filePath);
    const { stdout } = await execFileAsync(
      "ffprobe",
      [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height",
        "-of",
        "csv=s=x:p=0",
        target,
      ],
      { signal, timeout: 15_000 },
    );
    const match = /(\d+)x(\d+)/.exec(stdout.trim());
    if (!match) {
      throw new Error(`Unable to probe image dimensions for "${filePath}"`);
    }
    return {
      width: Number.parseInt(match[1]!, 10),
      height: Number.parseInt(match[2]!, 10),
    };
  }

  async generateDryRunContactSheet(opts: {
    rows: number;
    cols: number;
    cellWidth: number;
    cellHeight: number;
    seedKey: string;
    signal?: AbortSignal;
  }): Promise<Buffer> {
    if (opts.signal?.aborted) {
      throw new Error("Dry-run contact sheet generation aborted");
    }
    const rows = Math.max(2, Math.min(4, Math.round(opts.rows)));
    const cols = Math.max(2, Math.min(4, Math.round(opts.cols)));
    const cw = Math.max(128, Math.round(opts.cellWidth / 2) * 2);
    const ch = Math.max(128, Math.round(opts.cellHeight / 2) * 2);
    const total = rows * cols;
    const demoPaths = resolveDemoFramePaths();
    const workDir = mkdtempSync(join(tmpdir(), "komaslate-dry-sheet-"));
    const outPath = join(workDir, "sheet.png");

    try {
      const inputArgs: string[] = [];
      const filterParts: string[] = [];

      for (let idx = 0; idx < total; idx += 1) {
        if (demoPaths.length > 0) {
          const src = demoPaths[(idx + opts.seedKey.length) % demoPaths.length]!;
          inputArgs.push("-i", src);
        } else {
          const tilePath = join(workDir, `tile_${idx}.png`);
          writeFileSync(tilePath, buildCinemaSlatePng(cw, ch, `${opts.seedKey}_panel_${idx + 1}`));
          inputArgs.push("-i", tilePath);
        }
        const gradeFilter = buildDemoGradeFilter(cw, ch, `${opts.seedKey}_${idx + 1}`);
        filterParts.push(`[${idx}:v]${gradeFilter}[v${idx}]`);
      }

      // Assemble rows with hstack and stack rows with vstack (guaranteed pixel-exact across ffmpeg versions)
      const rowLabels: string[] = [];
      for (let r = 0; r < rows; r += 1) {
        const rowInputs = Array.from({ length: cols }, (_, c) => `[v${r * cols + c}]`).join("");
        const rowLabel = `[row${r}]`;
        filterParts.push(`${rowInputs}hstack=inputs=${cols}${rowLabel}`);
        rowLabels.push(rowLabel);
      }
      const filterComplex = `${filterParts.join(";")};${rowLabels.join("")}vstack=inputs=${rows}[out]`;

      await execFileAsync(
        "ffmpeg",
        [
          "-v",
          "error",
          "-y",
          ...inputArgs,
          "-filter_complex",
          filterComplex,
          "-map",
          "[out]",
          "-frames:v",
          "1",
          outPath,
        ],
        { signal: opts.signal, timeout: 30_000 },
      );
      return readFileSync(outPath);
    } catch (err) {
      if (opts.signal?.aborted) throw err;
      return buildCinemaSlatePng(cw * cols, ch * rows, opts.seedKey);
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }

  async sliceContactSheet(req: SliceContactSheetRequest): Promise<Buffer[]> {
    const { width, height } = await this.probeImageDimensions(req.sourcePath, req.signal);
    const rows = Math.max(1, Math.min(6, Math.round(req.rows)));
    const cols = Math.max(1, Math.min(6, Math.round(req.cols)));
    const count = Math.max(1, Math.min(req.count, rows * cols));
    const inset = Math.max(0, Math.min(0.08, req.insetPercent ?? 0.02));
    const targetDims = aspectRatioDimensions(req.aspectRatio, "image");
    const cellW = width / cols;
    const cellH = height / rows;
    const sourceAbs = this.resolveInputPath(req.sourcePath);
    const workDir = mkdtempSync(join(tmpdir(), "komaslate-slice-"));

    try {
      const results: Buffer[] = [];
      for (let idx = 0; idx < count; idx += 1) {
        if (req.signal?.aborted) {
          throw new Error("Contact sheet slicing aborted");
        }
        const r = Math.floor(idx / cols);
        const c = idx % cols;
        const cropX = Math.max(0, Math.round(c * cellW + cellW * inset));
        const cropY = Math.max(0, Math.round(r * cellH + cellH * inset));
        const cropW = Math.max(16, Math.min(width - cropX, Math.round(cellW * (1 - inset * 2))));
        const cropH = Math.max(16, Math.min(height - cropY, Math.round(cellH * (1 - inset * 2))));
        const outPath = join(workDir, `panel_${idx}.png`);
        const vf = [
          `crop=${cropW}:${cropH}:${cropX}:${cropY}`,
          `scale=${targetDims.width}:${targetDims.height}:force_original_aspect_ratio=increase`,
          `crop=${targetDims.width}:${targetDims.height}`,
          "setsar=1",
        ].join(",");
        await execFileAsync(
          "ffmpeg",
          ["-v", "error", "-y", "-i", sourceAbs, "-vf", vf, "-frames:v", "1", outPath],
          { signal: req.signal, timeout: 20_000 },
        );
        results.push(readFileSync(outPath));
      }
      return results;
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }

  async generateDryRunVideo(opts: {
    width: number;
    height: number;
    durationSec: number;
    title: string;
    subtitle?: string;
    firstFrameImagePath?: string;
    signal?: AbortSignal;
  }): Promise<Buffer> {
    if (opts.signal?.aborted) {
      throw new Error("Dry-run video generation aborted");
    }
    const w = Math.max(16, Math.round(opts.width / 2) * 2);
    const h = Math.max(16, Math.round(opts.height / 2) * 2);
    const dur = Math.max(0.5, Math.min(30, opts.durationSec || 2));
    const fps = 24;
    const frames = Math.max(1, Math.round(dur * fps));
    const workDir = mkdtempSync(join(tmpdir(), "komaslate-dry-vid-"));
    const outPath = join(workDir, "slate.mp4");

    try {
      const hasFirstFrame = Boolean(
        opts.firstFrameImagePath && existsSync(this.resolveInputPath(opts.firstFrameImagePath)),
      );
      const hasDemoFrame = resolveDemoFramePaths().length > 0;
      const animateKenBurns = hasFirstFrame || hasDemoFrame;
      let sourceImagePath: string;
      if (hasFirstFrame) {
        sourceImagePath = this.resolveInputPath(opts.firstFrameImagePath!);
      } else {
        sourceImagePath = join(workDir, "plate.png");
        const plateBuf = await this.generateDryRunImage({
          width: w,
          height: h,
          title: opts.title,
          subtitle: opts.subtitle,
          prompt: opts.subtitle ?? "",
          filenameHint: opts.title,
          signal: opts.signal,
        });
        writeFileSync(sourceImagePath, plateBuf);
      }

      const inputArgs = animateKenBurns
        ? ["-i", sourceImagePath]
        : ["-loop", "1", "-t", dur.toFixed(3), "-i", sourceImagePath];
      const vf = animateKenBurns
        ? [
            `scale=${w}:${h}:force_original_aspect_ratio=decrease`,
            `pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2`,
            "setsar=1",
            `scale=${w * 2}:${h * 2}:flags=bicubic`,
            `zoompan=z='min(1+0.08*on/${frames},1.10)':d=${frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${w}x${h}:fps=${fps}`,
            "setpts=PTS-STARTPTS",
          ].join(",")
        : `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${fps}`;

      await execFileAsync(
        "ffmpeg",
        [
          "-v",
          "error",
          "-y",
          ...inputArgs,
          "-f",
          "lavfi",
          "-i",
          "anullsrc=channel_layout=stereo:sample_rate=44100",
          "-vf",
          vf,
          "-shortest",
          "-c:v",
          "libx264",
          "-preset",
          "ultrafast",
          "-crf",
          "26",
          "-pix_fmt",
          "yuv420p",
          "-c:a",
          "aac",
          "-b:a",
          "96k",
          "-t",
          dur.toFixed(3),
          "-movflags",
          "+faststart",
          outPath,
        ],
        { signal: opts.signal, timeout: 45_000 },
      );
      return readFileSync(outPath);
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }

  async generateDryRunAudio(opts: {
    durationSec: number;
    format: "wav" | "mp3";
    frequencyHz?: number;
    signal?: AbortSignal;
  }): Promise<Buffer> {
    const dur = Math.max(0.4, Math.min(30, opts.durationSec || 2));
    const freq = opts.frequencyHz ?? 440;
    const workDir = mkdtempSync(join(tmpdir(), "komaslate-dry-aud-"));
    const ext = opts.format === "mp3" ? "mp3" : "wav";
    const outPath = join(workDir, `dry.${ext}`);

    try {
      const codecArgs =
        opts.format === "mp3"
          ? ["-c:a", "libmp3lame", "-q:a", "4"]
          : ["-c:a", "pcm_s16le", "-ar", "44100", "-ac", "1"];
      try {
        await execFileAsync(
          "ffmpeg",
          [
            "-v",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            `sine=frequency=${freq}:duration=${dur.toFixed(3)}`,
            "-af",
            `volume=0.05,afade=t=in:d=0.04,afade=t=out:st=${Math.max(0, dur - 0.08).toFixed(3)}:d=0.08`,
            ...codecArgs,
            outPath,
          ],
          { signal: opts.signal, timeout: 15_000 },
        );
        return readFileSync(outPath);
      } catch (err) {
        if (opts.signal?.aborted) throw err;
        return buildMinimalWav(dur, freq);
      }
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }

  async composeRoughCut(req: RoughCutRequest): Promise<RoughCutResult> {
    if (!req.shots.length) {
      throw new Error("Cannot compose rough cut with zero shots");
    }

    const ordered = [...req.shots].sort((a, b) => a.shotNumber - b.shotNumber);
    const { width, height } = aspectRatioDimensions(req.aspectRatio, "hd");
    const fps = 24;
    const workDir = mkdtempSync(join(tmpdir(), "komaslate-roughcut-"));

    try {
      const segmentPaths: string[] = [];
      const audioFmt = "aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo";

      for (let i = 0; i < ordered.length; i += 1) {
        if (req.signal?.aborted) throw new Error("Rough cut composition aborted");
        const shot = ordered[i]!;
        req.onProgress?.(
          Math.round(((i + 0.5) / (ordered.length + 1)) * 75),
          `Encoding shot ${shot.shotNumber}...`,
        );

        const dur = Math.max(0.5, Number.isFinite(shot.durationSec) && shot.durationSec > 0 ? shot.durationSec : 3);
        const durStr = dur.toFixed(3);
        const frames = Math.max(1, Math.round(dur * fps));
        const segPath = join(workDir, `seg_${String(i).padStart(3, "0")}.mp4`);

        const videoAbs = shot.videoPath ? this.tryResolveExisting(shot.videoPath) : null;
        const imageAbs = shot.imagePath ? this.tryResolveExisting(shot.imagePath) : null;
        const audioAbs = shot.audioPath ? this.tryResolveExisting(shot.audioPath) : null;

        const inputs: string[] = [];
        const filters: string[] = [];
        let videoSourceLabel = "[vout]";

        if (videoAbs) {
          inputs.push("-stream_loop", "-1", "-t", durStr, "-i", videoAbs);
          filters.push(
            `[0:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${fps},trim=duration=${durStr},setpts=PTS-STARTPTS${videoSourceLabel}`,
          );
        } else if (imageAbs) {
          inputs.push("-loop", "1", "-t", durStr, "-i", imageAbs);
          // Scale first to cover/pad target canvas, then apply smooth Ken Burns zoompan
          filters.push(
            `[0:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,zoompan=z='min(zoom+0.0008,1.12)':d=${frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${width}x${height}:fps=${fps},setpts=PTS-STARTPTS${videoSourceLabel}`,
          );
        } else {
          inputs.push("-f", "lavfi", "-i", `color=c=0x131722:s=${width}x${height}:d=${durStr}:r=${fps}`);
          filters.push(`[0:v]setsar=1${videoSourceLabel}`);
        }

        const audioOutLabel = "[aout]";
        if (audioAbs) {
          const audioIdx = inputs.filter((arg) => arg === "-i").length;
          inputs.push("-i", audioAbs);
          filters.push(`[${audioIdx}:a]${audioFmt},apad,atrim=0:${durStr},asetpts=PTS-STARTPTS${audioOutLabel}`);
        } else if (videoAbs && (await this.hasAudioStream(videoAbs, req.signal))) {
          filters.push(`[0:a]${audioFmt},apad,atrim=0:${durStr},asetpts=PTS-STARTPTS${audioOutLabel}`);
        } else {
          const silentIdx = inputs.filter((arg) => arg === "-i").length;
          inputs.push("-f", "lavfi", "-i", `anullsrc=channel_layout=stereo:sample_rate=44100:d=${durStr}`);
          filters.push(`[${silentIdx}:a]${audioFmt},atrim=0:${durStr},asetpts=PTS-STARTPTS${audioOutLabel}`);
        }

        await execFileAsync(
          "ffmpeg",
          [
            "-v",
            "error",
            "-y",
            ...inputs,
            "-filter_complex",
            filters.join(";"),
            "-map",
            videoSourceLabel,
            "-map",
            audioOutLabel,
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "22",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-t",
            durStr,
            "-movflags",
            "+faststart",
            segPath,
          ],
          { signal: req.signal, timeout: 120_000, maxBuffer: 8 * 1024 * 1024 },
        );
        segmentPaths.push(segPath);
      }

      if (req.signal?.aborted) throw new Error("Rough cut composition aborted");
      req.onProgress?.(80, "Concatenating timeline...");

      const concatOut = join(workDir, "concat.mp4");
      if (segmentPaths.length === 1) {
        writeFileSync(concatOut, readFileSync(segmentPaths[0]!));
      } else {
        const concatList = join(workDir, "concat.txt");
        writeFileSync(
          concatList,
          segmentPaths.map((p) => `file '${p.replaceAll("'", "'\\''")}'`).join("\n") + "\n",
          "utf8",
        );
        await execFileAsync(
          "ffmpeg",
          ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", concatList, "-c", "copy", "-movflags", "+faststart", concatOut],
          { signal: req.signal, timeout: 120_000 },
        );
      }

      let currentOut = concatOut;
      const totalDuration = await this.probeDuration(currentOut);

      // Optional BGM mixing with sidechaincompress ducking
      const bgmAbs = req.bgmPath ? this.tryResolveExisting(req.bgmPath) : null;
      if (bgmAbs) {
        req.onProgress?.(88, "Mixing background music...");
        const bgmOut = join(workDir, "bgm.mp4");
        const dStr = totalDuration.toFixed(3);
        const fadeOutStart = Math.max(0, totalDuration - 1.5).toFixed(3);
        const bgmGraph = [
          `[0:a]${audioFmt},apad,atrim=0:${dStr},asplit=2[main][sc]`,
          `[1:a]${audioFmt},atrim=0:${dStr},asetpts=N/SR/TB,afade=t=in:d=1.0,afade=t=out:st=${fadeOutStart}:d=1.5,volume=0.28[bg]`,
          `[bg][sc]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=400[duck]`,
          `[main][duck]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[aout]`,
        ].join(";");

        await execFileAsync(
          "ffmpeg",
          [
            "-v",
            "error",
            "-y",
            "-i",
            currentOut,
            "-stream_loop",
            "-1",
            "-i",
            bgmAbs,
            "-filter_complex",
            bgmGraph,
            "-map",
            "0:v:0",
            "-map",
            "[aout]",
            "-c:v",
            "copy",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-t",
            dStr,
            "-movflags",
            "+faststart",
            bgmOut,
          ],
          { signal: req.signal, timeout: 120_000, maxBuffer: 8 * 1024 * 1024 },
        );
        currentOut = bgmOut;
      }

      // Optional SRT subtitle burn-in
      if (req.subtitleSrt && req.subtitleSrt.trim().length > 0) {
        req.onProgress?.(94, "Burning subtitles...");
        const srtPath = join(workDir, "subs.srt");
        const subOut = join(workDir, "subbed.mp4");
        writeFileSync(srtPath, req.subtitleSrt, "utf8");
        try {
          await execFileAsync(
            "ffmpeg",
            [
              "-v",
              "error",
              "-y",
              "-i",
              currentOut,
              "-vf",
              `subtitles='${escapeFilterPath(srtPath)}'`,
              "-c:v",
              "libx264",
              "-preset",
              "fast",
              "-crf",
              "21",
              "-pix_fmt",
              "yuv420p",
              "-c:a",
              "copy",
              "-movflags",
              "+faststart",
              subOut,
            ],
            { signal: req.signal, timeout: 120_000 },
          );
          currentOut = subOut;
        } catch (err) {
          if (req.signal?.aborted) throw err;
          // Graceful fallback if subtitle font/filter fails in minimal container
        }
      }

      const finalBuffer = readFileSync(currentOut);
      const filename = req.filename?.trim() || `rough_cut_${Date.now()}.mp4`;
      const asset = await this.store.saveBuffer(
        req.projectId,
        "exports",
        filename.endsWith(".mp4") ? filename : `${filename}.mp4`,
        finalBuffer,
        "video/mp4",
      );
      const finalDuration = await this.probeDuration(asset.absolutePath);
      req.onProgress?.(100, "Rough cut complete");

      return {
        asset,
        durationSec: finalDuration,
        shotCount: ordered.length,
      };
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }

  private tryResolveExisting(pathOrRelative: string): string | null {
    try {
      if (existsSync(pathOrRelative)) return pathOrRelative;
      const abs = this.store.resolvePath(pathOrRelative);
      return existsSync(abs) ? abs : null;
    } catch {
      return null;
    }
  }
}
