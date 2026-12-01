import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { deflateSync } from "node:zlib";
import type { AspectRatio } from "@komaslate/shared";
import type {
  FfmpegService,
  RoughCutRequest,
  RoughCutResult,
} from "./contract.js";
import type { LocalMediaStore } from "./store.js";

const execFileAsync = promisify(execFile);

const SLATE_PALETTE = [
  "0x131722",
  "0x1b192e",
  "0x162229",
  "0x1f1a24",
  "0x13241e",
  "0x241c16",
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

function escapeDrawtext(value: string): string {
  return value
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 64)
    .replaceAll("\\", "\\\\")
    .replaceAll("'", "\\'")
    .replaceAll(":", "\\:")
    .replaceAll("%", "\\%");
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

/** Pure-Node fallback solid PNG generator so dry-run works even without ffmpeg/libfreetype. */
export function buildSolidPng(width: number, height: number, rgb: [number, number, number] = [24, 28, 42]): Buffer {
  const w = Math.max(16, Math.min(2048, width));
  const h = Math.max(16, Math.min(2048, height));
  const rowSize = 1 + w * 3;
  const raw = Buffer.alloc(rowSize * h);
  for (let y = 0; y < h; y += 1) {
    const rowStart = y * rowSize;
    raw[rowStart] = 0; // Filter type 0 (None)
    const isBorder = y < 4 || y >= h - 4;
    for (let x = 0; x < w; x += 1) {
      const idx = rowStart + 1 + x * 3;
      if (isBorder || x < 4 || x >= w - 4) {
        raw[idx] = 245;
        raw[idx + 1] = 158;
        raw[idx + 2] = 11;
      } else {
        raw[idx] = rgb[0];
        raw[idx + 1] = rgb[1];
        raw[idx + 2] = rgb[2];
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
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
    signal?: AbortSignal;
  }): Promise<Buffer> {
    const digest = Number.parseInt(createHash("sha1").update(opts.title).digest("hex").slice(0, 8), 16);
    const bgColor = SLATE_PALETTE[digest % SLATE_PALETTE.length]!;
    const workDir = mkdtempSync(join(tmpdir(), "komaslate-dry-img-"));
    const outPath = join(workDir, "slate.png");
    const safeTitle = escapeDrawtext(opts.title || "Slate");
    const safeSub = escapeDrawtext(opts.subtitle || "Simulated Keyframe");

    try {
      const drawFilters = [
        `drawbox=x=16:y=16:w=iw-32:h=ih-32:color=0xf59e0b@0.45:t=2`,
        `drawtext=text='[DRY-RUN]':fontcolor=0xf59e0b:fontsize=34:x=(w-text_w)/2:y=h*0.36`,
        `drawtext=text='${safeTitle}':fontcolor=white:fontsize=24:x=(w-text_w)/2:y=h*0.48`,
        `drawtext=text='${safeSub}':fontcolor=white@0.72:fontsize=18:x=(w-text_w)/2:y=h*0.58`,
      ].join(",");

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
            `color=c=${bgColor}:s=${opts.width}x${opts.height}:d=1`,
            "-vf",
            drawFilters,
            "-frames:v",
            "1",
            outPath,
          ],
          { signal: opts.signal, timeout: 15_000 },
        );
        return readFileSync(outPath);
      } catch (err) {
        if (opts.signal?.aborted) throw err;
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
              `color=c=${bgColor}:s=${opts.width}x${opts.height}:d=1`,
              "-vf",
              "drawbox=x=12:y=12:w=iw-24:h=ih-24:color=0xf59e0b@0.65:t=3",
              "-frames:v",
              "1",
              outPath,
            ],
            { signal: opts.signal, timeout: 15_000 },
          );
          return readFileSync(outPath);
        } catch {
          return buildSolidPng(opts.width, opts.height);
        }
      }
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
    const dur = Math.max(0.5, Math.min(30, opts.durationSec || 3));
    const digest = Number.parseInt(createHash("sha1").update(opts.title).digest("hex").slice(0, 8), 16);
    const bgColor = SLATE_PALETTE[digest % SLATE_PALETTE.length]!;
    const workDir = mkdtempSync(join(tmpdir(), "komaslate-dry-vid-"));
    const outPath = join(workDir, "slate.mp4");
    const safeTitle = escapeDrawtext(opts.title || "Dry-Run Clip");
    const safeSub = escapeDrawtext(opts.subtitle || `${dur.toFixed(1)}s`);

    try {
      const hasFirstFrame = Boolean(opts.firstFrameImagePath && existsSync(this.resolveInputPath(opts.firstFrameImagePath)));
      const inputArgs = hasFirstFrame
        ? ["-loop", "1", "-t", dur.toFixed(3), "-i", this.resolveInputPath(opts.firstFrameImagePath!)]
        : ["-f", "lavfi", "-i", `color=c=${bgColor}:s=${opts.width}x${opts.height}:d=${dur.toFixed(3)}:r=24`];

      const baseScale = `scale=${opts.width}:${opts.height}:force_original_aspect_ratio=decrease,pad=${opts.width}:${opts.height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=24`;
      const drawFilters = [
        baseScale,
        `drawtext=text='[DRY-RUN VIDEO]':fontcolor=0xf59e0b:fontsize=30:x=(w-text_w)/2:y=h*0.12`,
        `drawtext=text='${safeTitle}':fontcolor=white:fontsize=22:x=(w-text_w)/2:y=h*0.80`,
        `drawtext=text='${safeSub}':fontcolor=white@0.75:fontsize=16:x=(w-text_w)/2:y=h*0.88`,
      ].join(",");

      const commonOut = [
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
      ];

      try {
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
            drawFilters,
            ...commonOut,
          ],
          { signal: opts.signal, timeout: 45_000 },
        );
      } catch (err) {
        if (opts.signal?.aborted) throw err;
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
            baseScale,
            ...commonOut,
          ],
          { signal: opts.signal, timeout: 45_000 },
        );
      }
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
