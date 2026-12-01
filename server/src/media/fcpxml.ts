import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, posix } from "node:path";
import { zipSync, type Zippable } from "fflate";
import type { AspectRatio } from "@komaslate/shared";
import type {
  EditorialPackRequest,
  EditorialPackResult,
  EditorialPackService,
} from "./contract.js";
import type { LocalMediaStore } from "./store.js";

export const EDITORIAL_FPS = 24;
export const FCPXML_FRAME_TICKS = 100;
export const FCPXML_TIMESCALE = 2400;

const EDITORIAL_README = `KomaSlate 分镜剪辑包导入说明
==============================

时间线（DaVinci Resolve / Final Cut Pro / Premiere Pro）
- DaVinci Resolve：文件 → 导入 → 时间线（Import → Timeline），选择 timeline.fcpxml。
- Final Cut Pro：文件 → 导入 → XML，选择 timeline.fcpxml。
- Premiere Pro：文件 → 导入，选择 timeline.fcpxml（未渲染镜头会保留占位空隙）。
- 未渲染的镜头在时间线上保留 gap 占位，渲染补齐后重新导出即可自动对位。

素材拼装（剪映 / CapCut / 其他 NLE）
- shots/：按分镜顺序编号的关键帧图片与视频片段（如 01_S01.png、01_S01.mp4）。
- audio/：逐镜配音文件（如 01_S01.wav / .mp3）。
- characters/：角色设定参考图。
- subtitles.srt：与时间线时间码对齐的逐镜字幕，可直接导入剪映「文本 → 导入字幕」。
- manifest.json：逐镜元数据（时长、场景、对白、运镜、提示词、缺失素材清单）。
`;

export function fcpxmlTime(frames: number): string {
  return `${frames * FCPXML_FRAME_TICKS}/${FCPXML_TIMESCALE}s`;
}

export function srtTimecode(totalFrames: number): string {
  const ms = Math.round((totalFrames * 1000) / EDITORIAL_FPS);
  const hours = Math.floor(ms / 3_600_000);
  const remH = ms % 3_600_000;
  const minutes = Math.floor(remH / 60_000);
  const remM = remH % 60_000;
  const seconds = Math.floor(remM / 1_000);
  const millis = remM % 1_000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")},${String(millis).padStart(3, "0")}`;
}

function escapeXmlAttr(value: string): string {
  const escaped = value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
  return `"${escaped}"`;
}

function safeFileStem(name: string, fallback = "item"): string {
  const cleaned = (name || "")
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || fallback;
}

function formatSpecForAspect(aspectRatio: AspectRatio): {
  name: string;
  width: number;
  height: number;
} {
  switch (aspectRatio) {
    case "9:16":
      return { name: "FFVideoFormat1080x1920p24", width: 1080, height: 1920 };
    case "1:1":
      return { name: "FFVideoFormat1080x1080p24", width: 1080, height: 1080 };
    case "4:3":
      return { name: "FFVideoFormat1440x1080p24", width: 1440, height: 1080 };
    case "16:9":
    default:
      return { name: "FFVideoFormat1080p24", width: 1920, height: 1080 };
  }
}

export class LocalEditorialPackService implements EditorialPackService {
  constructor(private readonly store: LocalMediaStore) {}

  private async readLocalAsset(pathOrRelative: string | null | undefined): Promise<{
    bytes: Uint8Array;
    ext: string;
  } | null> {
    if (!pathOrRelative) return null;
    try {
      const abs = existsSync(pathOrRelative)
        ? pathOrRelative
        : this.store.resolvePath(pathOrRelative);
      if (!existsSync(abs)) return null;
      const buf = await readFile(abs);
      return {
        bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength),
        ext: extname(abs).toLowerCase(),
      };
    } catch {
      return null;
    }
  }

  async buildEditorialPack(req: EditorialPackRequest): Promise<EditorialPackResult> {
    if (!req.shots.length) {
      throw new Error("No shots available to build editorial pack");
    }
    if (req.signal?.aborted) {
      throw new Error("Editorial pack export aborted");
    }

    const includeMedia = req.includeMedia !== false;
    const orderedShots = [...req.shots].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.shotNumber - b.shotNumber,
    );

    const zipEntries: Zippable = {};
    const missingAssets: Array<{
      kind: string;
      id: string;
      source: string;
      reason: string;
    }> = [];

    const stageMedia = async (
      sourcePath: string | null | undefined,
      entryStem: string,
      defaultExt: string,
      kind: string,
      ownerId: string,
    ): Promise<string | null> => {
      if (!sourcePath) return null;
      if (!includeMedia) {
        return `${entryStem}${extname(sourcePath).toLowerCase() || defaultExt}`;
      }
      const loaded = await this.readLocalAsset(sourcePath);
      if (!loaded) {
        missingAssets.push({
          kind,
          id: ownerId,
          source: sourcePath,
          reason: "missing_or_external",
        });
        return null;
      }
      const entryName = `${entryStem}${loaded.ext || defaultExt}`;
      zipEntries[entryName] = [loaded.bytes, { level: 0 }];
      return entryName;
    };

    req.onProgress?.(15, "Collecting character assets...");
    const manifestCharacters: Array<Record<string, unknown>> = [];
    for (const char of req.characters) {
      if (req.signal?.aborted) throw new Error("Editorial pack export aborted");
      const assetPath = await stageMedia(
        char.imagePath,
        `characters/${safeFileStem(char.id, "char")}_${safeFileStem(char.name, "character")}`,
        ".png",
        "character_image",
        char.id,
      );
      manifestCharacters.push({
        id: char.id,
        name: char.name,
        description: char.description,
        visualPrompt: char.visualPrompt,
        voiceId: char.voiceId ?? null,
        locked: char.locked,
        assetPath,
      });
    }

    const format = formatSpecForAspect(req.project.aspectRatio);
    const resources: string[] = [
      `<format id="r1" name=${escapeXmlAttr(format.name)} frameDuration="${FCPXML_FRAME_TICKS}/${FCPXML_TIMESCALE}s" width="${format.width}" height="${format.height}" colorSpace="1-1-1 (Rec. 709)"/>`,
    ];
    const spine: string[] = [];
    const srtBlocks: string[] = [];
    const manifestShots: Array<Record<string, unknown>> = [];

    let offsetFrames = 0;
    let nextRef = 2;

    const addResourceAsset = (
      entry: string,
      durationAttr: string,
      hasVideo: 0 | 1,
      hasAudio: 0 | 1,
    ): string => {
      const ref = `r${nextRef}`;
      nextRef += 1;
      const entryName = posix.basename(entry);
      resources.push(
        `<asset id="${ref}" name=${escapeXmlAttr(entryName)} start="0s" duration="${durationAttr}" hasVideo="${hasVideo}" hasAudio="${hasAudio}" format="r1"><media-rep kind="original-media" src=${escapeXmlAttr(`./${entry}`)}/></asset>`,
      );
      return ref;
    };

    for (let i = 0; i < orderedShots.length; i += 1) {
      if (req.signal?.aborted) throw new Error("Editorial pack export aborted");
      const shot = orderedShots[i]!;
      const idx = i + 1;
      req.onProgress?.(
        20 + Math.round((idx / orderedShots.length) * 60),
        `Staging shot S${String(shot.shotNumber).padStart(2, "0")}...`,
      );

      const durationSec =
        Number.isFinite(shot.durationSec) && shot.durationSec > 0 ? shot.durationSec : 4;
      const frames = Math.max(1, Math.round(durationSec * EDITORIAL_FPS));
      const startFrames = offsetFrames;
      const endFrames = startFrames + frames;
      offsetFrames = endFrames;

      const idxTag = String(idx).padStart(2, "0");
      const shotTag = `S${String(shot.shotNumber).padStart(2, "0")}`;
      const stem = `${idxTag}_${shotTag}`;

      const frameEntry = await stageMedia(
        shot.imagePath,
        `shots/${stem}`,
        ".png",
        "frame",
        shot.id,
      );
      const clipEntry = await stageMedia(
        shot.videoPath,
        `shots/${stem}`,
        ".mp4",
        "clip",
        shot.id,
      );
      const audioEntry = await stageMedia(
        shot.audioPath,
        `audio/${stem}`,
        ".wav",
        "tts",
        shot.id,
      );

      const dur = fcpxmlTime(frames);
      const offset = fcpxmlTime(startFrames);
      const clipRef = clipEntry ? addResourceAsset(clipEntry, dur, 1, 0) : null;
      const frameRef = frameEntry ? addResourceAsset(frameEntry, dur, 1, 0) : null;
      const audioRef = audioEntry ? addResourceAsset(audioEntry, dur, 0, 1) : null;

      const clipName = escapeXmlAttr(
        shot.title?.trim() ? `${shotTag} ${shot.title.trim()}` : `Shot ${shotTag}`,
      );
      const audioChild =
        audioRef && audioEntry
          ? `<asset-clip name=${escapeXmlAttr(posix.basename(audioEntry))} ref="${audioRef}" lane="-1" offset="0s" start="0s" duration="${dur}"/>`
          : "";

      if (clipRef && clipEntry) {
        spine.push(
          `<asset-clip name=${clipName} ref="${clipRef}" offset="${offset}" start="0s" duration="${dur}" format="r1">${audioChild}</asset-clip>`,
        );
      } else if (frameRef && frameEntry) {
        spine.push(
          `<video name=${clipName} ref="${frameRef}" offset="${offset}" start="0s" duration="${dur}">${audioChild}</video>`,
        );
      } else {
        spine.push(
          audioChild
            ? `<gap name=${clipName} offset="${offset}" start="0s" duration="${dur}">${audioChild}</gap>`
            : `<gap name=${clipName} offset="${offset}" start="0s" duration="${dur}"/>`,
        );
      }

      if (shot.dialogue && shot.dialogue.trim()) {
        srtBlocks.push(
          `${srtBlocks.length + 1}\n${srtTimecode(startFrames)} --> ${srtTimecode(endFrames)}\n${shot.dialogue.trim()}\n`,
        );
      }

      manifestShots.push({
        index: idx,
        id: shot.id,
        shotNumber: shot.shotNumber,
        title: shot.title,
        durationSec,
        startSec: Number((startFrames / EDITORIAL_FPS).toFixed(3)),
        endSec: Number((endFrames / EDITORIAL_FPS).toFixed(3)),
        sceneDescription: shot.sceneDescription,
        dialogue: shot.dialogue,
        visualPrompt: shot.visualPrompt,
        videoPrompt: shot.videoPrompt,
        cameraNote: shot.cameraNote,
        characterIds: shot.characterIds,
        seed: shot.seed ?? null,
        locked: shot.locked,
        frameAsset: frameEntry,
        clipAsset: clipEntry,
        audioAsset: audioEntry,
      });
    }

    if (req.roughCutPath) {
      await stageMedia(
        req.roughCutPath,
        "rough_cut",
        ".mp4",
        "rough_cut",
        req.project.id,
      );
    }

    const projectName = escapeXmlAttr(req.project.title || "Untitled");
    const timelineXml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      "<!DOCTYPE fcpxml>",
      '<fcpxml version="1.9">',
      "  <resources>",
      ...resources.map((line) => `    ${line}`),
      "  </resources>",
      "  <library>",
      `    <event name=${projectName}>`,
      `      <project name=${projectName}>`,
      `        <sequence format="r1" duration="${fcpxmlTime(offsetFrames)}" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k">`,
      "          <spine>",
      ...spine.map((line) => `            ${line}`),
      "          </spine>",
      "        </sequence>",
      "      </project>",
      "    </event>",
      "  </library>",
      "</fcpxml>",
      "",
    ].join("\n");

    const manifest = {
      version: "2.0",
      fps: EDITORIAL_FPS,
      timescale: FCPXML_TIMESCALE,
      project: {
        id: req.project.id,
        title: req.project.title,
        logline: req.project.logline,
        aspectRatio: req.project.aspectRatio,
        stylePrompt: req.project.stylePrompt,
      },
      characters: manifestCharacters,
      shots: manifestShots,
      missingAssets,
    };

    const encoder = new TextEncoder();
    zipEntries["timeline.fcpxml"] = [encoder.encode(timelineXml), { level: 6 }];
    zipEntries["subtitles.srt"] = [encoder.encode(srtBlocks.join("\n")), { level: 6 }];
    zipEntries["manifest.json"] = [
      encoder.encode(JSON.stringify(manifest, null, 2)),
      { level: 6 },
    ];
    zipEntries["README_IMPORT.txt"] = [encoder.encode(EDITORIAL_README), { level: 6 }];

    req.onProgress?.(90, "Compressing ZIP archive...");
    const zipped = zipSync(zipEntries);
    const fileCount = Object.keys(zipEntries).length;
    const filename = `editorial_${safeFileStem(req.project.id, "project")}_${Date.now()}.zip`;
    const asset = await this.store.saveBuffer(
      req.project.id,
      "exports",
      filename,
      Buffer.from(zipped.buffer, zipped.byteOffset, zipped.byteLength),
      "application/zip",
    );

    req.onProgress?.(100, "Editorial pack ready");
    return {
      asset,
      filename,
      fileCount,
    };
  }
}
