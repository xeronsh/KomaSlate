import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { KomaDb, maskApiKey } from "../db/index.js";
import { createApp } from "../app.js";
import { createMediaFacade } from "../media/index.js";
import type { MediaFacade, StoredAsset } from "../media/contract.js";

function createStubMedia(rootDir: string): MediaFacade {
  const mediaRoot = join(rootDir, "media");
  mkdirSync(mediaRoot, { recursive: true });

  const writeAsset = (
    projectId: string,
    subdir: string,
    filename: string,
    bytes: Buffer,
    mimeType: string,
  ): StoredAsset => {
    const dir = join(mediaRoot, projectId, subdir);
    mkdirSync(dir, { recursive: true });
    const abs = join(dir, filename);
    writeFileSync(abs, bytes);
    return {
      relativePath: `${projectId}/${subdir}/${filename}`,
      absolutePath: abs,
      bytes: bytes.length,
      mimeType,
    };
  };

  let counter = 0;

  return {
    store: {
      getRootDir: () => mediaRoot,
      resolvePath: (rel) => resolve(mediaRoot, rel),
      getPublicUrl: (rel) => `/media/${rel}`,
      saveBuffer: async (projectId, subdir, filename, data, mime = "application/octet-stream") =>
        writeAsset(projectId, subdir, filename, Buffer.from(data), mime),
      copyFile: async (projectId, subdir, sourcePath, filename) =>
        writeAsset(projectId, subdir, filename ?? "copied.bin", Buffer.from(sourcePath), "application/octet-stream"),
      readBuffer: async () => Buffer.from(""),
      exists: async () => true,
      deleteAsset: async () => {},
      deleteProjectAssets: async () => {},
      generateThumbnail: async (relativePath) => {
        const parts = relativePath.split("/");
        const projectId = parts[0] || "proj";
        return writeAsset(projectId, "thumbs", `thumb_${++counter}.webp`, Buffer.from("WEBP"), "image/webp");
      },
      sweepOrphanMedia: async (referenced) => {
        // Count how many referenced files exist (stub returns 1 when called)
        return referenced.size > 0 ? 1 : 0;
      },
    },
    text: {
      generateText: async (config) => ({
        text: JSON.stringify({
          title: "测试分镜短片",
          outline: "第一幕：雨夜相遇。第二幕：霓虹追逐。",
          stylePrompt: "cyberpunk noir, 35mm anamorphic",
          characters: [
            { name: "林雾", description: "女侦探", visualPrompt: "detective in trench coat", voiceId: "zh-CN-XiaoxiaoNeural" },
            { name: "阿泽", description: "机械师", visualPrompt: "cybernetic mechanic", voiceId: "zh-CN-YunxiNeural" },
          ],
          shots: [
            {
              title: "雨夜街口",
              sceneDescription: "霓虹倒映在湿漉漉的柏油路面",
              dialogue: "他应该已经到了。",
              visualPrompt: "rainy cyberpunk street corner, neon reflections",
              videoPrompt: "slow dolly forward in rain",
              cameraNote: "35mm 缓推",
              durationSec: 3.5,
              characterNames: ["林雾"],
            },
            {
              title: "修车铺门前",
              sceneDescription: "卷帘门半开，焊光闪烁",
              dialogue: "别关门，我是来找芯片的。",
              visualPrompt: "garage door half open, welding sparks",
              videoPrompt: "handheld push in",
              cameraNote: "50mm 手持",
              durationSec: 4.0,
              characterNames: ["林雾", "阿泽"],
            },
          ],
        }),
        model: config.model,
        dryRun: config.dryRun,
      }),
      testConnection: async (config) => ({
        ok: true,
        latencyMs: 5,
        message: "stub ok",
        dryRun: config.dryRun,
      }),
    },
    image: {
      generateImage: async (config, req) => {
        const asset = writeAsset(
          req.projectId,
          req.subdir,
          `${req.filenameHint ?? "img"}_${++counter}.png`,
          Buffer.from(`PNG_${counter}_${req.prompt}`),
          "image/png",
        );
        return { asset, model: config.model, dryRun: config.dryRun };
      },
      testConnection: async (config) => ({
        ok: true,
        latencyMs: 5,
        message: "stub ok",
        dryRun: config.dryRun,
      }),
    },
    video: {
      generateVideo: async (config, req) => {
        const asset = writeAsset(
          req.projectId,
          req.subdir,
          `${req.filenameHint ?? "vid"}_${++counter}.mp4`,
          Buffer.from(`MP4_${counter}_${req.firstFrameImagePath ?? "none"}`),
          "video/mp4",
        );
        return {
          asset,
          model: config.model,
          durationSec: req.durationSec ?? 3.5,
          dryRun: config.dryRun,
        };
      },
      testConnection: async (config) => ({
        ok: true,
        latencyMs: 5,
        message: "stub ok",
        dryRun: config.dryRun,
      }),
    },
    tts: {
      synthesizeSpeech: async (config, req) => {
        const asset = writeAsset(
          req.projectId,
          req.subdir,
          `${req.filenameHint ?? "tts"}_${++counter}.wav`,
          Buffer.from(`WAV_${counter}_${req.text}`),
          "audio/wav",
        );
        return {
          asset,
          model: config.model,
          voiceId: req.voiceId ?? "zh-CN-XiaoxiaoNeural",
          durationSec: 2.75,
          dryRun: config.dryRun,
        };
      },
      testConnection: async (config) => ({
        ok: true,
        latencyMs: 5,
        message: "stub ok",
        dryRun: config.dryRun,
      }),
    },
    ffmpeg: {
      checkAvailable: async () => ({ available: true, version: "7.0-stub" }),
      probeDuration: async () => 2.75,
      composeRoughCut: async (req) => {
        const asset = writeAsset(req.projectId, "exports", "rough_cut.mp4", Buffer.from("ROUGHCUT"), "video/mp4");
        return { asset, durationSec: 7.5, shotCount: req.shots.length };
      },
      sliceContactSheet: async (req) =>
        Array.from({ length: Math.max(1, req.count) }, () => Buffer.from("PNG_TILE")),
    },
    editorialPack: {
      buildEditorialPack: async (req) => {
        const asset = writeAsset(req.project.id, "exports", "editorial_pack.zip", Buffer.from("PKZIP"), "application/zip");
        return { asset, filename: "editorial_pack.zip", fileCount: 4 };
      },
    },
  };
}

describe("KomaSlate server-core API & DB", () => {
  let tempDir: string;
  let dbPath: string;
  let db: KomaDb;
  let media: MediaFacade;
  let runtime: ReturnType<typeof createApp>;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), "komaslate-test-"));
    dbPath = join(tempDir, "komaslate.db");
    db = new KomaDb(dbPath);
    media = createStubMedia(tempDir);
    runtime = createApp({ db, media });
  });

  afterEach(() => {
    runtime.queue.cancelAll();
    runtime.wsHub.closeAll();
    db.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it("reports health and supports project CRUD", async () => {
    const healthRes = await runtime.app.request("/api/health");
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as { ok: boolean; db: boolean; ffmpeg: { available: boolean } };
    expect(health.ok).toBe(true);
    expect(health.db).toBe(true);
    expect(health.ffmpeg.available).toBe(true);

    const createRes = await runtime.app.request("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "霓虹雨夜",
        logline: "雨夜侦探追踪失窃芯片",
        aspectRatio: "16:9",
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { id: string; title: string };
    expect(created.title).toBe("霓虹雨夜");

    const listRes = await runtime.app.request("/api/projects");
    expect(listRes.status).toBe(200);
    const list = (await listRes.json()) as Array<{ id: string; shotCount: number }>;
    expect(list).toHaveLength(1);
    expect(list[0].shotCount).toBe(0);

    const patchRes = await runtime.app.request(`/api/projects/${created.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "霓虹雨夜 v2" }),
    });
    expect(patchRes.status).toBe(200);
    expect(((await patchRes.json()) as { title: string }).title).toBe("霓虹雨夜 v2");

    const delRes = await runtime.app.request(`/api/projects/${created.id}`, { method: "DELETE" });
    expect(delRes.status).toBe(200);
    const afterDel = (await (await runtime.app.request("/api/projects")).json()) as unknown[];
    expect(afterDel).toHaveLength(0);
  });

  it("preserves locked characters and locked shots during generatePlan", async () => {
    const proj = db.createProject({ title: "Lock Test", logline: "story" });
    const lockedChar = db.createCharacter({
      projectId: proj.id,
      name: "林雾",
      visualPrompt: "locked custom detective prompt",
      locked: true,
    });
    const unlockedChar = db.createCharacter({
      projectId: proj.id,
      name: "旧角色",
      locked: false,
    });

    const lockedShot = db.createShot({
      projectId: proj.id,
      title: "锁定首镜",
      sceneDescription: "绝对不能被覆盖",
      visualPrompt: "custom locked frame",
      locked: true,
      characterIds: [lockedChar.id],
    });
    const unlockedShot = db.createShot({
      projectId: proj.id,
      title: "未锁定镜头",
      locked: false,
    });

    const planRes = await runtime.app.request(`/api/projects/${proj.id}/plan`, { method: "POST" });
    expect(planRes.status).toBe(202);
    await runtime.queue.waitForIdle();

    const chars = db.listCharacters(proj.id);
    const shots = db.listShots(proj.id);

    // Locked character kept untouched, unlocked deleted, new character added
    expect(chars.find((c) => c.id === lockedChar.id)?.visualPrompt).toBe("locked custom detective prompt");
    expect(chars.find((c) => c.id === unlockedChar.id)).toBeUndefined();
    expect(chars.some((c) => c.name === "阿泽")).toBe(true);

    // Locked shot kept untouched, unlocked deleted, new shots added
    expect(shots.find((s) => s.id === lockedShot.id)?.sceneDescription).toBe("绝对不能被覆盖");
    expect(shots.find((s) => s.id === unlockedShot.id)).toBeUndefined();
    expect(shots.length).toBe(3); // 1 locked + 2 generated
  });

  it("creates immutable versions, marks dependent shots stale, and restores atomically", async () => {
    const proj = db.createProject({ title: "Version Test", stylePrompt: "35mm film" });
    const char = db.createCharacter({ projectId: proj.id, name: "主角", visualPrompt: "hero" });
    const shot = db.createShot({
      projectId: proj.id,
      title: "开场",
      visualPrompt: "first prompt",
      characterIds: [char.id],
    });

    // Generate keyframe v1
    await runtime.app.request(`/api/shots/${shot.id}/keyframe`, { method: "POST" });
    await runtime.queue.waitForIdle();
    const afterV1 = db.getShot(shot.id)!;
    const v1Id = afterV1.activeVersionId!;
    expect(afterV1.imagePath).toBeTruthy();
    expect(afterV1.thumbPath).toBeTruthy();
    expect(afterV1.stale).toBe(false);

    // Generate character portrait -> marks dependent unlocked shot stale=true
    await runtime.app.request(`/api/characters/${char.id}/portrait`, { method: "POST" });
    await runtime.queue.waitForIdle();
    expect(db.getShot(shot.id)!.stale).toBe(true);

    // Update prompt & generate keyframe v2 -> clears stale
    await runtime.app.request(`/api/shots/${shot.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visualPrompt: "second prompt" }),
    });
    await runtime.app.request(`/api/shots/${shot.id}/keyframe`, { method: "POST" });
    await runtime.queue.waitForIdle();
    const afterV2 = db.getShot(shot.id)!;
    expect(afterV2.visualPrompt).toBe("second prompt");
    expect(afterV2.imagePath).not.toBe(afterV1.imagePath);
    expect(afterV2.stale).toBe(false);

    // Restore v1 atomically
    const restoreRes = await runtime.app.request(`/api/versions/${v1Id}/restore`, { method: "POST" });
    expect(restoreRes.status).toBe(200);
    const restored = db.getShot(shot.id)!;
    expect(restored.visualPrompt).toBe("first prompt");
    expect(restored.imagePath).toBe(afterV1.imagePath);
    expect(restored.thumbPath).toBe(afterV1.thumbPath);
    expect(restored.activeVersionId).toBe(v1Id);
  });

  it("supports standalone TTS synthesis without videoPath", async () => {
    const proj = db.createProject({ title: "TTS Test" });
    const shot = db.createShot({
      projectId: proj.id,
      title: "独白",
      dialogue: "这是第一句测试台词。",
      durationSec: 5.0,
    });
    expect(shot.videoPath).toBeNull();

    const ttsRes = await runtime.app.request(`/api/shots/${shot.id}/tts`, { method: "POST" });
    expect(ttsRes.status).toBe(202);
    await runtime.queue.waitForIdle();

    const updated = db.getShot(shot.id)!;
    expect(updated.audioPath).toMatch(/\.wav$/);
    expect(updated.durationSec).toBe(2.75);
    expect(updated.videoPath).toBeNull();
    expect(updated.status).toBe("ready");
  });

  it("persists copilot toolConfirmation across server restarts and executes on approval", async () => {
    const proj = db.createProject({ title: "Copilot Test" });
    const shot = db.createShot({
      projectId: proj.id,
      shotNumber: 1,
      title: "第一镜",
      visualPrompt: "initial shot prompt",
    });

    const chatRes = await runtime.app.request(`/api/copilot/${proj.id}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: "请帮我修改 S01 的提示词，加上霓虹雨夜氛围" }),
    });
    expect(chatRes.status).toBe(200);
    const chatBody = (await chatRes.json()) as {
      messages: Array<{ id: string; confirmation?: { id: string; status: string } | null }>;
    };
    const confMsg = chatBody.messages.find((m) => m.confirmation);
    expect(confMsg?.confirmation?.status).toBe("pending");
    const confId = confMsg!.confirmation!.id;

    // Simulate server restart with a brand new KomaDb + createApp instance on the same SQLite file
    runtime.queue.cancelAll();
    runtime.wsHub.closeAll();
    db.close();

    db = new KomaDb(dbPath);
    runtime = createApp({ db, media });

    const messagesAfterRestart = (await (
      await runtime.app.request(`/api/copilot/${proj.id}/messages`)
    ).json()) as Array<{ confirmation?: { id: string; status: string } | null }>;
    expect(messagesAfterRestart.find((m) => m.confirmation?.id === confId)?.confirmation?.status).toBe("pending");

    // Approve confirmation after restart
    const confirmRes = await runtime.app.request(`/api/copilot/confirm/${confId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approved: true }),
    });
    expect(confirmRes.status).toBe(200);
    const confirmData = (await confirmRes.json()) as {
      message: { confirmation: { status: string } };
    };
    expect(confirmData.message.confirmation.status).toBe("approved");
    expect(db.getShot(shot.id)!.visualPrompt).toContain("霓虹雨夜");
  });

  it("masks API keys in settings responses and recovers interrupted jobs on startup", async () => {
    const putRes = await runtime.app.request("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tts: { apiKey: "sk-secret-1234567890", dryRun: false },
      }),
    });
    expect(putRes.status).toBe(200);
    const masked = (await putRes.json()) as { tts: { apiKey: string; dryRun: boolean }; image: { dryRun: boolean } };
    expect(masked.tts.apiKey).toBe(maskApiKey("sk-secret-1234567890"));
    expect(masked.tts.apiKey).not.toContain("1234567890");
    expect(masked.tts.dryRun).toBe(false);
    expect(masked.image.dryRun).toBe(true); // independent per capability!

    // Sending back masked value must preserve raw key in DB
    await runtime.app.request("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tts: { apiKey: masked.tts.apiKey, model: "tts-1-hd" },
      }),
    });
    expect(db.getCapabilityConfig("tts", false).apiKey).toBe("sk-secret-1234567890");

    // Startup recovery check
    const proj = db.createProject({ title: "Recovery" });
    db.updateProject(proj.id, { status: "generating" });
    const stuckJob = db.createJob({ projectId: proj.id, kind: "image", status: "running" });

    db.close();
    db = new KomaDb(dbPath);
    runtime = createApp({ db, media });

    const recoveredJob = db.getJob(stuckJob.id)!;
    expect(recoveredJob.status).toBe("failed");
    expect(recoveredJob.error).toBe("Interrupted by server restart");
    expect(db.getProject(proj.id)!.status).toBe("draft");
  });

  it("blocks path traversal on /media/* and runs media sweep", async () => {
    const travRes = await runtime.app.request("/media/..%2f..%2fetc/passwd");
    expect(travRes.status).toBe(404);

    const travRes2 = await runtime.app.request("/media/proj/..%2f..%2f..%2fetc/passwd");
    expect(travRes2.status).toBe(404);

    const sweepRes = await runtime.app.request("/api/media/sweep", { method: "POST" });
    expect(sweepRes.status).toBe(200);
    const sweepData = (await sweepRes.json()) as { deleted: number };
    expect(typeof sweepData.deleted).toBe("number");
  });

  it("integrates with real dry-run createMediaFacade end-to-end", async () => {
    const realDir = mkdtempSync(join(tmpdir(), "komaslate-real-"));
    const realDb = new KomaDb(join(realDir, "komaslate.db"));
    const realMedia = createMediaFacade(realDir);
    const realApp = createApp({ db: realDb, media: realMedia });

    try {
      const projRes = await realApp.app.request("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "集成测试", logline: "雨夜霓虹" }),
      });
      const proj = (await projRes.json()) as { id: string };

      await realApp.app.request(`/api/projects/${proj.id}/plan`, { method: "POST" });
      await realApp.queue.waitForIdle();

      const shots = realDb.listShots(proj.id);
      expect(shots.length).toBeGreaterThan(0);

      await realApp.app.request(`/api/shots/${shots[0].id}/keyframe`, { method: "POST" });
      await realApp.queue.waitForIdle();

      const updatedShot = realDb.getShot(shots[0].id)!;
      expect(updatedShot.imagePath).toBeTruthy();

      await realApp.app.request(`/api/shots/${shots[0].id}/keyframe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: "retake v2" }),
      });
      await realApp.queue.waitForIdle();

      const versions = realDb.listProjectVersions(proj.id, "shot", shots[0].id);
      expect(versions.length).toBe(2);
      expect(versions[0].imagePath).not.toBe(versions[1].imagePath);
      expect(versions[0].thumbPath).not.toBe(versions[1].thumbPath);

      const mediaRes = await realApp.app.request(`/media/${updatedShot.imagePath}`);
      expect(mediaRes.status).toBe(200);
      expect(mediaRes.headers.get("cache-control")).toContain("immutable");

      const exportRes = await realApp.app.request(`/api/projects/${proj.id}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ includeMedia: true }),
      });
      expect(exportRes.status).toBe(200);
      const exportData = (await exportRes.json()) as { url: string; filename: string; fileCount: number };
      expect(exportData.url).toMatch(/^\/media\//);
      expect(exportData.fileCount).toBeGreaterThan(0);

      // Contact-sheet grid slicing (skips locked shots) + Multi-shot direct video
      await realApp.app.request(`/api/shots/${shots[1].id}/lock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locked: true }),
      });
      const lockedImgBefore = realDb.getShot(shots[1].id)!.imagePath;

      const sheetRes = await realApp.app.request(`/api/projects/${proj.id}/contact-sheet`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ layout: "2x2" }),
      });
      expect(sheetRes.status).toBe(202);
      const sheetPayload = (await sheetRes.json()) as { job: { id: string } };
      await realApp.queue.waitForIdle();

      const sheetJob = realDb.getJob(sheetPayload.job.id)!;
      expect(sheetJob.status).toBe("succeeded");
      expect(typeof sheetJob.output?.sheetUrl).toBe("string");
      expect(Number(sheetJob.output?.slicedCount)).toBeGreaterThanOrEqual(2);
      expect(realDb.getShot(shots[1].id)!.imagePath).toBe(lockedImgBefore);
      expect(realDb.getShot(shots[2].id)!.imagePath).toBeTruthy();

      const sheetImgRes = await realApp.app.request(String(sheetJob.output?.sheetUrl));
      expect(sheetImgRes.status).toBe(200);

      const multiRes = await realApp.app.request(`/api/projects/${proj.id}/multi-shot-video`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shotIds: shots.slice(0, 3).map((s) => s.id),
          durationSec: 6,
          useContactSheetRef: true,
        }),
      });
      expect(multiRes.status).toBe(202);
      const multiPayload = (await multiRes.json()) as { job: { id: string } };
      await realApp.queue.waitForIdle();

      const multiJob = realDb.getJob(multiPayload.job.id)!;
      expect(multiJob.status).toBe("succeeded");
      expect(String(multiJob.output?.url)).toMatch(/^\/media\//);
      const multiVidRes = await realApp.app.request(String(multiJob.output?.url));
      expect(multiVidRes.status).toBe(200);
    } finally {
      realApp.queue.cancelAll();
      realApp.wsHub.closeAll();
      realDb.close();
      rmSync(realDir, { recursive: true, force: true });
    }
  });
});
