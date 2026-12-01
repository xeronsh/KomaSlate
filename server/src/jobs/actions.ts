import type { Character, Job, Project, ProviderConfig, Shot } from "@komaslate/shared";
import type { KomaDb } from "../db/index.js";
import type { MediaFacade, RoughCutShotInput } from "../media/contract.js";
import type { WsHub } from "../ws.js";
import type { JobExecutionContext, JobQueue } from "./queue.js";

interface PlanCharacterDraft {
  name: string;
  description?: string;
  visualPrompt?: string;
  voiceId?: string | null;
}

interface PlanShotDraft {
  title?: string;
  sceneDescription?: string;
  dialogue?: string;
  visualPrompt?: string;
  videoPrompt?: string;
  cameraNote?: string;
  durationSec?: number;
  characterNames?: string[];
}

interface PlanPayload {
  title?: string;
  outline?: string;
  stylePrompt?: string;
  characters?: PlanCharacterDraft[];
  shots?: PlanShotDraft[];
}

function extractJsonObject(raw: string): PlanPayload {
  const cleaned = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("LLM did not return a valid JSON plan");
  }
  return JSON.parse(cleaned.slice(start, end + 1)) as PlanPayload;
}

function formatSrtTimestamp(sec: number): string {
  const totalMs = Math.max(0, Math.round(sec * 1000));
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const s = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

function buildSrtFromShots(shots: Shot[]): string {
  let cursor = 0;
  const blocks: string[] = [];
  let idx = 1;
  for (const shot of shots) {
    const dur = Math.max(0.5, shot.durationSec || 3.0);
    const text = shot.dialogue.trim();
    if (text) {
      blocks.push(`${idx}\n${formatSrtTimestamp(cursor)} --> ${formatSrtTimestamp(cursor + dur)}\n${text}`);
      idx++;
    }
    cursor += dur;
  }
  return blocks.join("\n\n");
}

function snapshotCharacter(c: Character, extra?: Record<string, unknown>): Record<string, unknown> {
  return {
    name: c.name,
    description: c.description,
    visualPrompt: c.visualPrompt,
    refImages: c.refImages,
    voiceId: c.voiceId ?? null,
    seed: c.seed ?? null,
    imagePath: c.imagePath ?? null,
    thumbPath: c.thumbPath ?? null,
    ...extra,
  };
}

function snapshotShot(s: Shot, extra?: Record<string, unknown>): Record<string, unknown> {
  return {
    title: s.title,
    sceneDescription: s.sceneDescription,
    dialogue: s.dialogue,
    visualPrompt: s.visualPrompt,
    videoPrompt: s.videoPrompt,
    cameraNote: s.cameraNote,
    durationSec: s.durationSec,
    characterIds: s.characterIds,
    seed: s.seed ?? null,
    imagePath: s.imagePath ?? null,
    thumbPath: s.thumbPath ?? null,
    videoPath: s.videoPath ?? null,
    audioPath: s.audioPath ?? null,
    ...extra,
  };
}

const CONTACT_SHEET_LAYOUTS = {
  "2x2": { rows: 2, cols: 2 },
  "2x3": { rows: 2, cols: 3 },
  "3x3": { rows: 3, cols: 3 },
} as const;

export type ContactSheetLayout = keyof typeof CONTACT_SHEET_LAYOUTS;

export class StudioActions {
  constructor(
    private readonly db: KomaDb,
    private readonly media: MediaFacade,
    private readonly queue: JobQueue,
    private readonly wsHub: WsHub,
  ) {}

  private preflightFor(config: ProviderConfig, estimatedCalls = 1): Job["preflight"] {
    return {
      provider: config.providerName,
      model: config.model,
      dryRun: config.dryRun,
      estimatedCalls,
    };
  }

  private broadcastProject(project: Project): void {
    this.wsHub.broadcast(project.id, {
      type: "project:updated",
      projectId: project.id,
      project,
    });
  }

  private broadcastCharacter(character: Character): void {
    this.wsHub.broadcast(character.projectId, {
      type: "character:updated",
      projectId: character.projectId,
      character,
    });
  }

  private broadcastShot(shot: Shot): void {
    this.wsHub.broadcast(shot.projectId, {
      type: "shot:updated",
      projectId: shot.projectId,
      shot,
    });
  }

  enqueuePlan(projectId: string, promptOverride?: string): Job {
    const project = this.db.getProject(projectId);
    if (!project) throw new Error(`Project not found: ${projectId}`);
    const config = this.db.getCapabilityConfig("text");

    return this.queue.enqueue(
      {
        projectId,
        entityType: "project",
        entityId: projectId,
        kind: "text",
        message: "正在策划分镜与角色设定...",
        preflight: this.preflightFor(config, 1),
        input: { promptOverride },
      },
      (ctx) => this.executePlan(projectId, ctx, promptOverride),
    );
  }

  async executePlan(projectId: string, ctx: JobExecutionContext, promptOverride?: string): Promise<Record<string, unknown>> {
    const project = this.db.getProject(projectId);
    if (!project) throw new Error(`Project not found: ${projectId}`);
    const config = this.db.getCapabilityConfig("text");

    const prevStatus = project.status;
    const generating = this.db.updateProject(projectId, { status: "generating" })!;
    this.broadcastProject(generating);

    try {
      ctx.setProgress(15, "调用文本模型生成分镜计划...");

      const existingChars = this.db.listCharacters(projectId);
      const existingShots = this.db.listShots(projectId);
      const lockedChars = existingChars.filter((c) => c.locked);
      const lockedShots = existingShots.filter((s) => s.locked);

      const systemPrompt = [
        "You are KomaSlate's senior storyboard director & screenwriter.",
        "Return ONLY valid JSON with keys: title, outline, stylePrompt, characters, shots.",
        "characters[]: { name, description, visualPrompt, voiceId }.",
        "shots[]: { title, sceneDescription, dialogue, visualPrompt, videoPrompt, cameraNote, durationSec, characterNames }.",
        "Keep visualPrompt detailed and cinematic, cameraNote concise (e.g. '35mm 中景推轨'), durationSec between 2.5 and 6.0.",
      ].join(" ");

      const userPrompt = [
        `Title: ${project.title}`,
        `Aspect Ratio: ${project.aspectRatio}`,
        `Logline / Concept: ${promptOverride || project.logline || project.title}`,
        project.stylePrompt ? `Existing Style Prompt: ${project.stylePrompt}` : "",
        lockedChars.length
          ? `Locked Characters (preserve & reuse names if relevant): ${lockedChars.map((c) => c.name).join(", ")}`
          : "",
        lockedShots.length
          ? `Note: ${lockedShots.length} locked shots already exist and will be preserved.`
          : "",
      ]
        .filter(Boolean)
        .join("\n");

      const textRes = await this.media.text.generateText(config, {
        systemPrompt,
        prompt: userPrompt,
        jsonMode: true,
        temperature: 0.7,
        signal: ctx.signal,
      });

      if (ctx.signal.aborted) {
        throw new Error("Aborted");
      }

      ctx.setProgress(70, "写入角色圣经与分镜卡片...");
      const parsed = extractJsonObject(textRes.text);

      const deletedCharIds: string[] = [];
      const deletedShotIds: string[] = [];
      const upsertedChars: Character[] = [];
      const createdShots: Shot[] = [];
      let updatedProject!: Project;

      this.db.sqlite.transaction(() => {
        const currentChars = this.db.listCharacters(projectId);
        const currentShots = this.db.listShots(projectId);

        // Preserve locked characters and any character referenced by a locked shot
        const lockedShotCharIds = new Set<string>();
        for (const s of currentShots) {
          if (s.locked) {
            for (const cid of s.characterIds) lockedShotCharIds.add(cid);
          }
        }

        const charNameToId = new Map<string, string>();
        for (const c of currentChars) {
          if (c.locked || lockedShotCharIds.has(c.id)) {
            charNameToId.set(c.name.trim().toLowerCase(), c.id);
            upsertedChars.push(c);
          } else {
            this.db.deleteCharacter(c.id);
            deletedCharIds.push(c.id);
          }
        }

        for (const s of currentShots) {
          if (!s.locked) {
            this.db.deleteShot(s.id);
            deletedShotIds.push(s.id);
          }
        }

        const draftChars = Array.isArray(parsed.characters) ? parsed.characters : [];
        let charOrder = upsertedChars.length;
        for (const dc of draftChars) {
          const name = (dc.name ?? "").trim();
          if (!name) continue;
          const key = name.toLowerCase();
          if (charNameToId.has(key)) {
            continue;
          }
          const created = this.db.createCharacter({
            projectId,
            name,
            description: dc.description ?? "",
            visualPrompt: dc.visualPrompt ?? dc.description ?? "",
            voiceId: dc.voiceId ?? null,
            sortOrder: charOrder++,
          });
          charNameToId.set(key, created.id);
          upsertedChars.push(created);
        }

        const remainingLockedShots = this.db.listShots(projectId);
        let nextOrder = remainingLockedShots.length;
        let nextShotNum = remainingLockedShots.reduce((m, s) => Math.max(m, s.shotNumber), 0) + 1;

        const draftShots = Array.isArray(parsed.shots) ? parsed.shots : [];
        for (const ds of draftShots) {
          const charIds: string[] = [];
          for (const cn of ds.characterNames ?? []) {
            const matchedId = charNameToId.get(cn.trim().toLowerCase());
            if (matchedId && !charIds.includes(matchedId)) {
              charIds.push(matchedId);
            }
          }
          const created = this.db.createShot({
            projectId,
            shotNumber: nextShotNum++,
            title: ds.title?.trim() || `镜头 ${nextOrder + 1}`,
            sceneDescription: ds.sceneDescription ?? "",
            dialogue: ds.dialogue ?? "",
            visualPrompt: ds.visualPrompt ?? ds.sceneDescription ?? "",
            videoPrompt: ds.videoPrompt ?? ds.visualPrompt ?? ds.sceneDescription ?? "",
            cameraNote: ds.cameraNote ?? "",
            durationSec:
              typeof ds.durationSec === "number" && ds.durationSec > 0
                ? Math.min(15, Math.max(1, ds.durationSec))
                : 3.5,
            characterIds: charIds,
            sortOrder: nextOrder++,
          });
          createdShots.push(created);
        }

        const nextStylePrompt =
          project.stylePrompt.trim().length > 0
            ? project.stylePrompt
            : parsed.stylePrompt?.trim() || project.stylePrompt;

        const nextTitle =
          project.title === "未命名项目" && parsed.title?.trim()
            ? parsed.title.trim()
            : project.title;

        const ver = this.db.createVersion({
          projectId,
          entityType: "project",
          entityId: projectId,
          label: textRes.dryRun ? "模拟策划方案" : "AI 策划方案",
          snapshot: {
            title: nextTitle,
            logline: project.logline,
            outline: parsed.outline ?? null,
            aspectRatio: project.aspectRatio,
            stylePrompt: nextStylePrompt,
            dryRun: textRes.dryRun,
            model: textRes.model,
          },
          jobId: ctx.jobId,
        });

        updatedProject = this.db.updateProject(projectId, {
          title: nextTitle,
          outline: parsed.outline ?? project.outline ?? "",
          stylePrompt: nextStylePrompt,
          status: "ready",
          activeVersionId: ver.id,
        })!;
      })();

      for (const cid of deletedCharIds) {
        this.wsHub.broadcast(projectId, { type: "character:deleted", projectId, characterId: cid });
      }
      for (const sid of deletedShotIds) {
        this.wsHub.broadcast(projectId, { type: "shot:deleted", projectId, shotId: sid });
      }
      for (const c of upsertedChars) {
        this.broadcastCharacter(c);
      }
      for (const s of createdShots) {
        this.broadcastShot(s);
      }
      this.broadcastProject(updatedProject);

      return {
        characterCount: upsertedChars.length,
        shotCount: createdShots.length,
        dryRun: textRes.dryRun,
      };
    } catch (err) {
      const restored = this.db.updateProject(projectId, {
        status: prevStatus === "generating" ? "draft" : prevStatus,
      });
      if (restored) this.broadcastProject(restored);
      throw err;
    }
  }

  enqueueCharacterPortrait(characterId: string, note?: string): Job {
    const char = this.db.getCharacter(characterId);
    if (!char) throw new Error(`Character not found: ${characterId}`);
    const config = this.db.getCapabilityConfig("image");

    return this.queue.enqueue(
      {
        projectId: char.projectId,
        entityType: "character",
        entityId: characterId,
        kind: "image",
        message: `正在生成角色定妆照: ${char.name}`,
        preflight: this.preflightFor(config, 1),
        input: { note },
      },
      (ctx) => this.executeCharacterPortrait(characterId, ctx, note),
    );
  }

  async executeCharacterPortrait(
    characterId: string,
    ctx: JobExecutionContext,
    note?: string,
  ): Promise<Record<string, unknown>> {
    const char = this.db.getCharacter(characterId);
    if (!char) throw new Error(`Character not found: ${characterId}`);
    const project = this.db.getProject(char.projectId);
    if (!project) throw new Error(`Project not found: ${char.projectId}`);
    const config = this.db.getCapabilityConfig("image");

    const generating = this.db.updateCharacter(characterId, { status: "generating" })!;
    this.broadcastCharacter(generating);

    try {
      const prompt = [
        project.stylePrompt,
        `Character portrait of ${char.name}`,
        char.visualPrompt || char.description,
        note,
      ]
        .filter((v) => Boolean(v && v.trim()))
        .join(", ");

      const res = await this.media.image.generateImage(config, {
        projectId: char.projectId,
        subdir: "characters",
        filenameHint: `${char.id}_${ctx.jobId}`,
        prompt,
        aspectRatio: "1:1",
        referenceImagePaths: char.refImages,
        seed: char.seed ?? undefined,
        signal: ctx.signal,
        onProgress: (p, msg) => ctx.setProgress(p, msg),
      });

      const thumb = await this.media.store.generateThumbnail(res.asset.relativePath, 480);

      const ver = this.db.createVersion({
        projectId: char.projectId,
        entityType: "character",
        entityId: char.id,
        label: res.dryRun ? "模拟定妆照" : "角色定妆照",
        snapshot: snapshotCharacter(char, {
          imagePath: res.asset.relativePath,
          thumbPath: thumb?.relativePath ?? null,
          note: note ?? null,
          model: res.model,
          dryRun: res.dryRun,
        }),
        imagePath: res.asset.relativePath,
        thumbPath: thumb?.relativePath ?? null,
        jobId: ctx.jobId,
      });

      const updated = this.db.updateCharacter(char.id, {
        imagePath: res.asset.relativePath,
        thumbPath: thumb?.relativePath ?? null,
        status: "ready",
        activeVersionId: ver.id,
      })!;
      this.broadcastCharacter(updated);

      const staleShots = this.db.markDependentShotsStale(char.projectId, char.id);
      for (const s of staleShots) {
        this.broadcastShot(s);
      }

      return {
        imagePath: updated.imagePath,
        thumbPath: updated.thumbPath,
        versionId: ver.id,
        staleShots: staleShots.length,
        dryRun: res.dryRun,
      };
    } catch (err) {
      const fallbackStatus = char.imagePath ? "ready" : "error";
      const restored = this.db.updateCharacter(char.id, { status: fallbackStatus });
      if (restored) this.broadcastCharacter(restored);
      throw err;
    }
  }

  enqueueShotKeyframe(shotId: string, note?: string): Job {
    const shot = this.db.getShot(shotId);
    if (!shot) throw new Error(`Shot not found: ${shotId}`);
    const config = this.db.getCapabilityConfig("image");

    return this.queue.enqueue(
      {
        projectId: shot.projectId,
        entityType: "shot",
        entityId: shotId,
        kind: "image",
        message: `正在生成首帧: S${String(shot.shotNumber).padStart(2, "0")}`,
        preflight: this.preflightFor(config, 1),
        input: { note },
      },
      (ctx) => this.executeShotKeyframe(shotId, ctx, note),
    );
  }

  async executeShotKeyframe(
    shotId: string,
    ctx: JobExecutionContext,
    note?: string,
  ): Promise<Record<string, unknown>> {
    const shot = this.db.getShot(shotId);
    if (!shot) throw new Error(`Shot not found: ${shotId}`);
    const project = this.db.getProject(shot.projectId);
    if (!project) throw new Error(`Project not found: ${shot.projectId}`);
    const config = this.db.getCapabilityConfig("image");

    const generating = this.db.updateShot(shotId, { status: "generating", errorMessage: null })!;
    this.broadcastShot(generating);

    try {
      const allChars = this.db.listCharacters(project.id);
      const boundChars = allChars.filter((c) => shot.characterIds.includes(c.id));

      const referenceImagePaths: string[] = [];
      const charDescriptions: string[] = [];
      for (const c of boundChars) {
        if (c.imagePath) referenceImagePaths.push(c.imagePath);
        for (const r of c.refImages) {
          if (!referenceImagePaths.includes(r)) referenceImagePaths.push(r);
        }
        charDescriptions.push(`${c.name}: ${c.visualPrompt || c.description}`);
      }

      const prompt = [
        project.stylePrompt,
        charDescriptions.join("; "),
        shot.visualPrompt || shot.sceneDescription,
        shot.cameraNote,
        note,
      ]
        .filter((v) => Boolean(v && v.trim()))
        .join(", ");

      const res = await this.media.image.generateImage(config, {
        projectId: shot.projectId,
        subdir: "shots",
        filenameHint: `${shot.id}_key_${ctx.jobId}`,
        prompt,
        aspectRatio: project.aspectRatio,
        referenceImagePaths,
        seed: shot.seed ?? undefined,
        signal: ctx.signal,
        onProgress: (p, msg) => ctx.setProgress(p, msg),
      });

      const thumb = await this.media.store.generateThumbnail(res.asset.relativePath, 480);

      const ver = this.db.createVersion({
        projectId: shot.projectId,
        entityType: "shot",
        entityId: shot.id,
        label: res.dryRun ? "模拟首帧" : "分镜首帧",
        snapshot: snapshotShot(shot, {
          imagePath: res.asset.relativePath,
          thumbPath: thumb?.relativePath ?? null,
          note: note ?? null,
          model: res.model,
          dryRun: res.dryRun,
        }),
        imagePath: res.asset.relativePath,
        thumbPath: thumb?.relativePath ?? null,
        videoPath: shot.videoPath ?? null,
        audioPath: shot.audioPath ?? null,
        jobId: ctx.jobId,
      });

      const updated = this.db.updateShot(shot.id, {
        imagePath: res.asset.relativePath,
        thumbPath: thumb?.relativePath ?? null,
        stale: false,
        errorMessage: null,
        status: "ready",
        activeVersionId: ver.id,
      })!;
      this.broadcastShot(updated);

      return {
        imagePath: updated.imagePath,
        thumbPath: updated.thumbPath,
        versionId: ver.id,
        dryRun: res.dryRun,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const hasAsset = Boolean(shot.imagePath || shot.videoPath || shot.audioPath);
      const restored = this.db.updateShot(shot.id, {
        status: hasAsset ? "ready" : "error",
        errorMessage: errMsg,
      });
      if (restored) this.broadcastShot(restored);
      throw err;
    }
  }

  enqueueShotVideo(shotId: string, note?: string): Job {
    const shot = this.db.getShot(shotId);
    if (!shot) throw new Error(`Shot not found: ${shotId}`);
    const config = this.db.getCapabilityConfig("video");

    return this.queue.enqueue(
      {
        projectId: shot.projectId,
        entityType: "shot",
        entityId: shotId,
        kind: "video",
        message: `正在生成视频: S${String(shot.shotNumber).padStart(2, "0")}`,
        preflight: this.preflightFor(config, 1),
        input: { note },
      },
      (ctx) => this.executeShotVideo(shotId, ctx, note),
    );
  }

  async executeShotVideo(
    shotId: string,
    ctx: JobExecutionContext,
    note?: string,
  ): Promise<Record<string, unknown>> {
    const shot = this.db.getShot(shotId);
    if (!shot) throw new Error(`Shot not found: ${shotId}`);
    const project = this.db.getProject(shot.projectId);
    if (!project) throw new Error(`Project not found: ${shot.projectId}`);
    const config = this.db.getCapabilityConfig("video");

    const generating = this.db.updateShot(shotId, { status: "generating", errorMessage: null })!;
    this.broadcastShot(generating);

    try {
      const prompt = [
        project.stylePrompt,
        shot.videoPrompt || shot.visualPrompt || shot.sceneDescription,
        shot.cameraNote,
        note,
      ]
        .filter((v) => Boolean(v && v.trim()))
        .join(", ");

      const res = await this.media.video.generateVideo(config, {
        projectId: shot.projectId,
        subdir: "videos",
        filenameHint: `${shot.id}_vid_${ctx.jobId}`,
        prompt,
        aspectRatio: project.aspectRatio,
        durationSec: shot.durationSec,
        firstFrameImagePath: shot.imagePath ?? undefined,
        signal: ctx.signal,
        onProgress: (p, msg) => ctx.setProgress(p, msg),
      });

      const ver = this.db.createVersion({
        projectId: shot.projectId,
        entityType: "shot",
        entityId: shot.id,
        label: res.dryRun ? "模拟视频" : "分镜视频",
        snapshot: snapshotShot(shot, {
          videoPath: res.asset.relativePath,
          durationSec: res.durationSec || shot.durationSec,
          note: note ?? null,
          model: res.model,
          dryRun: res.dryRun,
        }),
        imagePath: shot.imagePath ?? null,
        thumbPath: shot.thumbPath ?? null,
        videoPath: res.asset.relativePath,
        audioPath: shot.audioPath ?? null,
        jobId: ctx.jobId,
      });

      const updated = this.db.updateShot(shot.id, {
        videoPath: res.asset.relativePath,
        durationSec: res.durationSec > 0 ? res.durationSec : shot.durationSec,
        errorMessage: null,
        status: "ready",
        activeVersionId: ver.id,
      })!;
      this.broadcastShot(updated);

      return {
        videoPath: updated.videoPath,
        durationSec: updated.durationSec,
        versionId: ver.id,
        dryRun: res.dryRun,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const hasAsset = Boolean(shot.imagePath || shot.videoPath || shot.audioPath);
      const restored = this.db.updateShot(shot.id, {
        status: hasAsset ? "ready" : "error",
        errorMessage: errMsg,
      });
      if (restored) this.broadcastShot(restored);
      throw err;
    }
  }

  enqueueShotTts(shotId: string): Job {
    const shot = this.db.getShot(shotId);
    if (!shot) throw new Error(`Shot not found: ${shotId}`);
    const config = this.db.getCapabilityConfig("tts");

    return this.queue.enqueue(
      {
        projectId: shot.projectId,
        entityType: "shot",
        entityId: shotId,
        kind: "tts",
        message: `正在合成配音: S${String(shot.shotNumber).padStart(2, "0")}`,
        preflight: this.preflightFor(config, 1),
      },
      (ctx) => this.executeShotTts(shotId, ctx),
    );
  }

  async executeShotTts(shotId: string, ctx: JobExecutionContext): Promise<Record<string, unknown>> {
    const shot = this.db.getShot(shotId);
    if (!shot) throw new Error(`Shot not found: ${shotId}`);
    const config = this.db.getCapabilityConfig("tts");

    const dialogue = shot.dialogue.trim();
    if (!dialogue) {
      throw new Error("镜头台词为空，无法合成配音");
    }

    const generating = this.db.updateShot(shotId, { status: "generating", errorMessage: null })!;
    this.broadcastShot(generating);

    try {
      const chars = this.db.listCharacters(shot.projectId);
      const voiceChar = chars.find((c) => shot.characterIds.includes(c.id) && c.voiceId);

      const res = await this.media.tts.synthesizeSpeech(config, {
        projectId: shot.projectId,
        subdir: "audio",
        filenameHint: `${shot.id}_tts_${ctx.jobId}`,
        text: dialogue,
        voiceId: voiceChar?.voiceId ?? undefined,
        signal: ctx.signal,
        onProgress: (p, msg) => ctx.setProgress(p, msg),
      });

      let probedDuration = res.durationSec;
      if (!probedDuration || probedDuration <= 0) {
        try {
          probedDuration = await this.media.ffmpeg.probeDuration(res.asset.absolutePath);
        } catch {
          probedDuration = shot.durationSec;
        }
      }
      const nextDuration =
        probedDuration && probedDuration > 0.2 ? Number(probedDuration.toFixed(2)) : shot.durationSec;

      const ver = this.db.createVersion({
        projectId: shot.projectId,
        entityType: "shot",
        entityId: shot.id,
        label: res.dryRun ? "模拟配音" : "镜头配音",
        snapshot: snapshotShot(shot, {
          audioPath: res.asset.relativePath,
          durationSec: nextDuration,
          model: res.model,
          voiceId: res.voiceId,
          dryRun: res.dryRun,
        }),
        imagePath: shot.imagePath ?? null,
        thumbPath: shot.thumbPath ?? null,
        videoPath: shot.videoPath ?? null,
        audioPath: res.asset.relativePath,
        jobId: ctx.jobId,
      });

      const updated = this.db.updateShot(shot.id, {
        audioPath: res.asset.relativePath,
        durationSec: nextDuration,
        errorMessage: null,
        status: "ready",
        activeVersionId: ver.id,
      })!;
      this.broadcastShot(updated);

      return {
        audioPath: updated.audioPath,
        durationSec: updated.durationSec,
        versionId: ver.id,
        dryRun: res.dryRun,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const hasAsset = Boolean(shot.imagePath || shot.videoPath || shot.audioPath);
      const restored = this.db.updateShot(shot.id, {
        status: hasAsset ? "ready" : "error",
        errorMessage: errMsg,
      });
      if (restored) this.broadcastShot(restored);
      throw err;
    }
  }

  enqueueBatch(projectId: string, kind: "portraits" | "keyframes" | "videos" | "tts"): Job {
    const project = this.db.getProject(projectId);
    if (!project) throw new Error(`Project not found: ${projectId}`);

    const cap = kind === "portraits" || kind === "keyframes" ? "image" : kind === "videos" ? "video" : "tts";
    const config = this.db.getCapabilityConfig(cap);

    const characters = this.db.listCharacters(projectId);
    const shots = this.db.listShots(projectId);

    const targets =
      kind === "portraits"
        ? characters.filter((c) => !c.locked && !c.imagePath).map((c) => c.id)
        : kind === "keyframes"
          ? shots.filter((s) => !s.locked && (!s.imagePath || s.stale)).map((s) => s.id)
          : kind === "videos"
            ? shots.filter((s) => !s.locked && !s.videoPath).map((s) => s.id)
            : shots.filter((s) => !s.locked && !s.audioPath && s.dialogue.trim().length > 0).map((s) => s.id);

    return this.queue.enqueue(
      {
        projectId,
        entityType: "project",
        entityId: projectId,
        kind: cap,
        message: `批量生成 (${kind}): 共 ${targets.length} 项`,
        preflight: this.preflightFor(config, targets.length),
        input: { batchKind: kind, targetIds: targets },
      },
      async (ctx) => {
        if (targets.length === 0) {
          return { completed: 0, skipped: true };
        }
        let completed = 0;
        for (let i = 0; i < targets.length; i++) {
          if (ctx.signal.aborted) throw new Error("Aborted");
          const id = targets[i];
          ctx.setProgress(Math.round((i / targets.length) * 100), `正在处理 ${i + 1}/${targets.length}...`);
          if (kind === "portraits") {
            await this.executeCharacterPortrait(id, ctx);
          } else if (kind === "keyframes") {
            await this.executeShotKeyframe(id, ctx);
          } else if (kind === "videos") {
            await this.executeShotVideo(id, ctx);
          } else {
            await this.executeShotTts(id, ctx);
          }
          completed++;
        }
        return { completed, total: targets.length };
      },
    );
  }

  enqueueContactSheet(
    projectId: string,
    opts: { layout?: ContactSheetLayout; shotIds?: string[]; note?: string } = {},
  ): Job {
    const project = this.db.getProject(projectId);
    if (!project) throw new Error(`Project not found: ${projectId}`);
    const layout: ContactSheetLayout = opts.layout && opts.layout in CONTACT_SHEET_LAYOUTS ? opts.layout : "2x2";
    const { rows, cols } = CONTACT_SHEET_LAYOUTS[layout];
    const maxSlots = rows * cols;
    const allShots = this.db.listShots(projectId);
    const requestedSet = opts.shotIds?.length ? new Set(opts.shotIds) : null;
    const targets = allShots
      .filter((s) => !s.locked && (!requestedSet || requestedSet.has(s.id)))
      .slice(0, maxSlots);

    if (targets.length === 0) {
      throw new Error("没有可写入的未锁定镜头");
    }

    const config = this.db.getCapabilityConfig("image");
    const targetIds = targets.map((s) => s.id);

    return this.queue.enqueue(
      {
        projectId,
        entityType: "project",
        entityId: projectId,
        kind: "image",
        message: `正在生成 ${layout} 分镜网格 (${targets.length} 镜)...`,
        preflight: this.preflightFor(config, 1),
        input: {
          mode: "contact-sheet",
          layout,
          rows,
          cols,
          shotIds: targetIds,
          note: opts.note,
        },
      },
      async (ctx) => {
        const currentProject = this.db.getProject(projectId);
        if (!currentProject) throw new Error(`Project not found: ${projectId}`);
        const currentShots = targetIds
          .map((id) => this.db.getShot(id))
          .filter((s): s is Shot => Boolean(s && !s.locked));
        if (currentShots.length === 0) {
          throw new Error("目标镜头已全部锁定或已删除");
        }

        const allChars = this.db.listCharacters(projectId);
        const charById = new Map(allChars.map((c) => [c.id, c]));
        const referenceImagePaths: string[] = [];
        const charDescriptions: string[] = [];
        const seenCharIds = new Set<string>();

        for (const s of currentShots) {
          for (const cid of s.characterIds) {
            if (seenCharIds.has(cid)) continue;
            seenCharIds.add(cid);
            const ch = charById.get(cid);
            if (!ch) continue;
            if (ch.imagePath && referenceImagePaths.length < 4 && !referenceImagePaths.includes(ch.imagePath)) {
              referenceImagePaths.push(ch.imagePath);
            }
            for (const ref of ch.refImages) {
              if (referenceImagePaths.length < 4 && !referenceImagePaths.includes(ref)) {
                referenceImagePaths.push(ref);
              }
            }
            charDescriptions.push(`${ch.name}: ${ch.visualPrompt || ch.description}`);
          }
        }

        const panelLines = currentShots.map((s, idx) => {
          const r = Math.floor(idx / cols) + 1;
          const c = (idx % cols) + 1;
          const shotText = [s.visualPrompt || s.sceneDescription, s.cameraNote]
            .filter((v) => Boolean(v && v.trim()))
            .join(", ");
          return `Panel ${idx + 1} (Row ${r}, Col ${c}): ${shotText}`;
        });

        const prompt = [
          `Cinematic storyboard contact sheet in a strict ${rows}x${cols} grid layout (${rows} rows by ${cols} columns).`,
          `Each panel must match ${currentProject.aspectRatio} framing with razor-thin clean borders, NO panel numbers, NO captions, NO watermarks.`,
          "Keep characters, wardrobe, lighting, and visual palette strictly consistent across all panels.",
          currentProject.stylePrompt ? `Global style: ${currentProject.stylePrompt}.` : "",
          charDescriptions.length ? `Characters: ${charDescriptions.join("; ")}.` : "",
          opts.note?.trim() ? `Director note: ${opts.note.trim()}.` : "",
          panelLines.join("\n"),
        ]
          .filter(Boolean)
          .join("\n");

        ctx.setProgress(20, `调用生图模型绘制 ${layout} 联络表...`);
        const sheetRes = await this.media.image.generateImage(config, {
          projectId,
          subdir: "sheets",
          filenameHint: `sheet_${ctx.jobId}`,
          prompt,
          aspectRatio: currentProject.aspectRatio,
          referenceImagePaths,
          gridLayout: { rows, cols },
          signal: ctx.signal,
          onProgress: (p, msg) => ctx.setProgress(Math.round(p * 0.6), msg),
        });

        ctx.setProgress(70, `使用 ffmpeg 自动切分 ${currentShots.length} 个分镜首帧...`);
        const slicedBuffers = await this.media.ffmpeg.sliceContactSheet({
          sourcePath: sheetRes.asset.absolutePath,
          rows,
          cols,
          count: currentShots.length,
          aspectRatio: currentProject.aspectRatio,
          signal: ctx.signal,
        });

        const updatedShotIds: string[] = [];
        for (let idx = 0; idx < currentShots.length; idx += 1) {
          const s = currentShots[idx]!;
          const buf = slicedBuffers[idx];
          if (!buf) continue;
          const asset = await this.media.store.saveBuffer(
            projectId,
            "shots",
            `${s.id}_sheet_${ctx.jobId}.png`,
            buf,
            "image/png",
          );
          const thumb = await this.media.store.generateThumbnail(asset.relativePath, 480);
          const ver = this.db.createVersion({
            projectId,
            entityType: "shot",
            entityId: s.id,
            label: sheetRes.dryRun ? `模拟网格切分 (${layout})` : `分镜网格切分 (${layout})`,
            snapshot: snapshotShot(s, {
              imagePath: asset.relativePath,
              thumbPath: thumb?.relativePath ?? null,
              contactSheetPath: sheetRes.asset.relativePath,
              layout,
              panelIndex: idx + 1,
              model: sheetRes.model,
              dryRun: sheetRes.dryRun,
            }),
            imagePath: asset.relativePath,
            thumbPath: thumb?.relativePath ?? null,
            videoPath: s.videoPath ?? null,
            audioPath: s.audioPath ?? null,
            jobId: ctx.jobId,
          });
          const updated = this.db.updateShot(s.id, {
            imagePath: asset.relativePath,
            thumbPath: thumb?.relativePath ?? null,
            stale: false,
            errorMessage: null,
            status: "ready",
            activeVersionId: ver.id,
          })!;
          this.broadcastShot(updated);
          updatedShotIds.push(updated.id);
        }

        ctx.setProgress(100, `已完成 ${layout} 网格切分与首帧入镜`);
        return {
          sheetPath: sheetRes.asset.relativePath,
          sheetUrl: this.media.store.getPublicUrl(sheetRes.asset.relativePath),
          layout,
          rows,
          cols,
          slicedCount: updatedShotIds.length,
          shotIds: updatedShotIds,
          dryRun: sheetRes.dryRun,
        };
      },
    );
  }

  enqueueMultiShotVideo(
    projectId: string,
    opts: { shotIds: string[]; durationSec?: number; note?: string; useContactSheetRef?: boolean },
  ): Job {
    const project = this.db.getProject(projectId);
    if (!project) throw new Error(`Project not found: ${projectId}`);
    const idSet = new Set(opts.shotIds);
    const selectedShots = this.db
      .listShots(projectId)
      .filter((s) => idSet.has(s.id))
      .slice(0, 6);
    if (selectedShots.length < 2) {
      throw new Error("至少需要选择 2 个有效镜头");
    }

    const config = this.db.getCapabilityConfig("video");
    const orderedIds = selectedShots.map((s) => s.id);
    const firstCode = `S${String(selectedShots[0]!.shotNumber).padStart(2, "0")}`;
    const lastCode = `S${String(selectedShots[selectedShots.length - 1]!.shotNumber).padStart(2, "0")}`;

    return this.queue.enqueue(
      {
        projectId,
        entityType: "shot",
        entityId: selectedShots[0]!.id,
        kind: "video",
        message: `多镜直出视频 (${firstCode}–${lastCode})...`,
        preflight: this.preflightFor(config, 1),
        input: {
          mode: "multi-shot-video",
          shotIds: orderedIds,
          durationSec: opts.durationSec,
          note: opts.note,
          useContactSheetRef: Boolean(opts.useContactSheetRef),
        },
      },
      async (ctx) => {
        const currentProject = this.db.getProject(projectId);
        if (!currentProject) throw new Error(`Project not found: ${projectId}`);
        const shots = orderedIds
          .map((id) => this.db.getShot(id))
          .filter((s): s is Shot => Boolean(s));
        if (shots.length < 2) {
          throw new Error("所选镜头数量不足 2 个");
        }

        const anchorShot = shots[0]!;
        const lastShot = shots[shots.length - 1]!;
        const sumDuration = shots.reduce((acc, s) => acc + (s.durationSec || 3), 0);
        const targetDuration = Math.max(
          4,
          Math.min(15, Math.round(opts.durationSec ?? sumDuration)),
        );

        let cursor = 0;
        const scaledStep = targetDuration / shots.length;
        const beatLines = shots.map((s, idx) => {
          const start = cursor.toFixed(1);
          cursor += scaledStep;
          const end = cursor.toFixed(1);
          const desc = [s.videoPrompt || s.visualPrompt || s.sceneDescription, s.cameraNote]
            .filter((v) => Boolean(v && v.trim()))
            .join(", ");
          return `[Cut ${idx + 1} · ${start}s-${end}s · S${String(s.shotNumber).padStart(2, "0")}]: ${desc}`;
        });

        const prompt = [
          "Single continuous full-frame multi-shot cinematic video sequence. NO split screen, NO grid borders, seamless editorial cuts.",
          currentProject.stylePrompt ? `Global style: ${currentProject.stylePrompt}.` : "",
          opts.note?.trim() ? `Director guidance: ${opts.note.trim()}.` : "",
          beatLines.join("\n"),
        ]
          .filter(Boolean)
          .join("\n");

        let firstFrameImagePath = anchorShot.imagePath ?? undefined;
        let lastFrameImagePath =
          lastShot.id !== anchorShot.id ? (lastShot.imagePath ?? undefined) : undefined;

        if (opts.useContactSheetRef) {
          const latestSheetJob = this.db
            .listProjectJobs(projectId)
            .find(
              (j) =>
                j.status === "succeeded" &&
                j.input?.mode === "contact-sheet" &&
                typeof j.output?.sheetPath === "string",
            );
          if (latestSheetJob && typeof latestSheetJob.output?.sheetPath === "string") {
            firstFrameImagePath = latestSheetJob.output.sheetPath;
            lastFrameImagePath = undefined;
          }
        }

        const res = await this.media.video.generateVideo(config, {
          projectId,
          subdir: "videos",
          filenameHint: `multishot_${ctx.jobId}`,
          prompt,
          aspectRatio: currentProject.aspectRatio,
          durationSec: targetDuration,
          firstFrameImagePath,
          lastFrameImagePath,
          signal: ctx.signal,
          onProgress: (p, msg) => ctx.setProgress(p, msg),
        });

        const labelRange = `${firstCode}–${lastCode}`;
        const ver = this.db.createVersion({
          projectId,
          entityType: "shot",
          entityId: anchorShot.id,
          label: res.dryRun ? `模拟多镜视频 (${labelRange})` : `多镜直出视频 (${labelRange})`,
          snapshot: snapshotShot(anchorShot, {
            videoPath: res.asset.relativePath,
            durationSec: res.durationSec || targetDuration,
            shotIds: orderedIds,
            model: res.model,
            dryRun: res.dryRun,
          }),
          imagePath: anchorShot.imagePath ?? null,
          thumbPath: anchorShot.thumbPath ?? null,
          videoPath: res.asset.relativePath,
          audioPath: anchorShot.audioPath ?? null,
          jobId: ctx.jobId,
        });

        const updated = this.db.updateShot(anchorShot.id, {
          videoPath: res.asset.relativePath,
          errorMessage: null,
          status: "ready",
          activeVersionId: ver.id,
        })!;
        this.broadcastShot(updated);

        return {
          videoPath: res.asset.relativePath,
          url: this.media.store.getPublicUrl(res.asset.relativePath),
          durationSec: res.durationSec,
          shotIds: orderedIds,
          anchorShotId: anchorShot.id,
          dryRun: res.dryRun,
        };
      },
    );
  }

  enqueueRenderVideo(
    projectId: string,
    opts: { includeAudio?: boolean; burnSubtitles?: boolean; bgmPath?: string | null } = {},
  ): Job {
    const project = this.db.getProject(projectId);
    if (!project) throw new Error(`Project not found: ${projectId}`);

    return this.queue.enqueue(
      {
        projectId,
        entityType: "project",
        entityId: projectId,
        kind: "render",
        message: "正在合成成片 MP4...",
        preflight: { provider: "ffmpeg", model: "h264", dryRun: false, estimatedCalls: 1 },
        input: opts,
      },
      async (ctx) => {
        const shots = this.db.listShots(projectId);
        if (shots.length === 0) {
          throw new Error("没有可合成的分镜镜头");
        }
        const roughShots: RoughCutShotInput[] = shots.map((s) => ({
          shotId: s.id,
          shotNumber: s.shotNumber,
          title: s.title,
          durationSec: s.durationSec,
          videoPath: s.videoPath ?? null,
          imagePath: s.imagePath ?? null,
          audioPath: opts.includeAudio === false ? null : (s.audioPath ?? null),
        }));

        const subtitleSrt = opts.burnSubtitles ? buildSrtFromShots(shots) : null;
        const res = await this.media.ffmpeg.composeRoughCut({
          projectId,
          aspectRatio: project.aspectRatio,
          shots: roughShots,
          bgmPath: opts.bgmPath ?? null,
          subtitleSrt: subtitleSrt && subtitleSrt.trim() ? subtitleSrt : null,
          signal: ctx.signal,
          onProgress: (p, msg) => ctx.setProgress(p, msg),
        });

        const updated = this.db.updateProject(projectId, {
          roughCutPath: res.asset.relativePath,
          status: "ready",
        })!;
        this.broadcastProject(updated);

        return {
          roughCutPath: res.asset.relativePath,
          url: this.media.store.getPublicUrl(res.asset.relativePath),
          durationSec: res.durationSec,
          shotCount: res.shotCount,
        };
      },
    );
  }

  async exportEditorialPack(
    projectId: string,
    opts: { includeMedia?: boolean } = {},
  ): Promise<{ job: Job; url: string; filename: string; fileCount: number }> {
    const project = this.db.getProject(projectId);
    if (!project) throw new Error(`Project not found: ${projectId}`);

    const { job, result } = await this.queue.runNow(
      {
        projectId,
        entityType: "project",
        entityId: projectId,
        kind: "export",
        message: "正在打包非编剪辑工程包 (FCPXML + SRT)...",
        preflight: { provider: "editorial-pack", model: "fcpxml-1.9", dryRun: false, estimatedCalls: 1 },
        input: opts,
      },
      async (ctx) => {
        const characters = this.db.listCharacters(projectId);
        const shots = this.db.listShots(projectId);
        const res = await this.media.editorialPack.buildEditorialPack({
          project,
          characters,
          shots,
          includeMedia: opts.includeMedia ?? true,
          roughCutPath: project.roughCutPath ?? null,
          signal: ctx.signal,
          onProgress: (p, msg) => ctx.setProgress(p, msg),
        });
        return {
          relativePath: res.asset.relativePath,
          url: this.media.store.getPublicUrl(res.asset.relativePath),
          filename: res.filename,
          fileCount: res.fileCount,
        };
      },
    );

    return {
      job,
      url: String(result.url),
      filename: String(result.filename),
      fileCount: Number(result.fileCount),
    };
  }
}
