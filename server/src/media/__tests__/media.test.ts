import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import {
  createDefaultProviderSettings,
  type Character,
  type Project,
  type Shot,
} from "@komaslate/shared";
import {
  buildMinimalWav,
  createMediaFacade,
  downloadSafeUrl,
  fcpxmlTime,
  isPublicIpAddress,
  srtTimecode,
} from "../index.js";

const tempDirs: string[] = [];

function makeTempDataDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "komaslate-media-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  vi.unstubAllGlobals();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("SSRF & Path Traversal Guards", () => {
  it("classifies private, loopback, link-local, ULA, and mapped IPv6 addresses as non-public", () => {
    expect(isPublicIpAddress("127.0.0.1")).toBe(false);
    expect(isPublicIpAddress("10.0.0.5")).toBe(false);
    expect(isPublicIpAddress("172.16.0.1")).toBe(false);
    expect(isPublicIpAddress("172.31.255.254")).toBe(false);
    expect(isPublicIpAddress("192.168.1.1")).toBe(false);
    expect(isPublicIpAddress("169.254.169.254")).toBe(false);
    expect(isPublicIpAddress("0.0.0.0")).toBe(false);
    expect(isPublicIpAddress("::1")).toBe(false);
    expect(isPublicIpAddress("fc00::1")).toBe(false);
    expect(isPublicIpAddress("fd12:3456::1")).toBe(false);
    expect(isPublicIpAddress("fe80::1")).toBe(false);
    expect(isPublicIpAddress("::ffff:127.0.0.1")).toBe(false);
    expect(isPublicIpAddress("::ffff:10.0.0.1")).toBe(false);
    expect(isPublicIpAddress("8.8.8.8")).toBe(true);
    expect(isPublicIpAddress("1.1.1.1")).toBe(true);
    expect(isPublicIpAddress("2606:4700:4700::1111")).toBe(true);
  });

  it("rejects private IPs, metadata endpoints, unsafe schemes, and DNS resolving to private IPs", async () => {
    const blockedUrls = [
      "http://127.0.0.1:8080/secret",
      "http://169.254.169.254/latest/meta-data/",
      "http://10.0.0.1/internal.png",
      "http://172.16.5.4/internal.png",
      "http://192.168.1.10/admin",
      "http://0.0.0.0/zero",
      "http://[::1]/loopback",
      "http://[fc00::1]/ula",
      "http://[fe80::1]/link-local",
      "http://[::ffff:127.0.0.1]/mapped",
      "http://localhost/local",
      "file:///etc/passwd",
      "ftp://8.8.8.8/file",
      "http://user:pass@8.8.8.8/secret",
    ];

    for (const url of blockedUrls) {
      await expect(downloadSafeUrl(url)).rejects.toThrow();
    }

    await expect(
      downloadSafeUrl("https://rebind.attacker.example/asset.png", {
        lookupFn: async () => [{ address: "192.168.0.50", family: 4 }],
      }),
    ).rejects.toThrow(/non-public/i);
  });

  it("prevents path traversal in MediaStore", () => {
    const facade = createMediaFacade(makeTempDataDir());
    expect(() => facade.store.resolvePath("../etc/passwd")).toThrow();
    expect(() => facade.store.resolvePath("proj_1/../../secret.txt")).toThrow();
    expect(() => facade.store.resolvePath("/etc/passwd")).toThrow();
    expect(facade.store.getPublicUrl("proj_1/shots/s01.png")).toBe("/media/proj_1/shots/s01.png");
  });
});

describe("Strict Per-Capability dryRun Isolation", () => {
  it("runs TTS against live HTTP endpoint even when image, video, and text have dryRun=true", async () => {
    const facade = createMediaFacade(makeTempDataDir());
    const settings = createDefaultProviderSettings();

    // Image, Video, Text stay dryRun=true; only TTS is dryRun=false
    settings.image.dryRun = true;
    settings.video.dryRun = true;
    settings.text.dryRun = true;
    settings.tts = {
      capability: "tts",
      presetId: "tts-openai",
      providerName: "OpenAI TTS",
      baseUrl: "https://api.openai.com/v1",
      apiKey: "sk-test-tts-key",
      model: "gpt-4o-mini-tts",
      dryRun: false,
    };

    const wavBytes = buildMinimalWav(1.5, 520);
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      expect(url).toBe("https://api.openai.com/v1/audio/speech");
      return new Response(new Uint8Array(wavBytes), {
        status: 200,
        headers: { "Content-Type": "audio/wav" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const imageRes = await facade.image.generateImage(settings.image, {
      projectId: "proj_iso",
      subdir: "shots",
      filenameHint: "s01",
      prompt: "Rainy neon street",
      aspectRatio: "16:9",
    });
    expect(imageRes.dryRun).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();

    const ttsRes = await facade.tts.synthesizeSpeech(settings.tts, {
      projectId: "proj_iso",
      subdir: "audio",
      filenameHint: "s01_tts",
      text: "你好，雨夜的咖啡馆。",
      voiceId: "alloy",
      format: "wav",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(ttsRes.dryRun).toBe(false);
    expect(ttsRes.durationSec).toBeGreaterThan(1.0);
    expect(existsSync(ttsRes.asset.absolutePath)).toBe(true);
  });

  it("keeps TTS in dryRun when tts.dryRun=true even if image.dryRun=false", async () => {
    const facade = createMediaFacade(makeTempDataDir());
    const settings = createDefaultProviderSettings();
    settings.image.dryRun = false;
    settings.tts.dryRun = true;

    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const ttsRes = await facade.tts.synthesizeSpeech(settings.tts, {
      projectId: "proj_iso_2",
      subdir: "audio",
      filenameHint: "s01_tts",
      text: "测试本地模拟语音",
      format: "wav",
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(ttsRes.dryRun).toBe(true);
    expect(ttsRes.durationSec).toBeGreaterThan(0.5);
    expect(existsSync(ttsRes.asset.absolutePath)).toBe(true);
  });
});

describe("FCPXML v1.9 + fflate Editorial Pack & Rough Cut & Sweep", () => {
  it("builds a valid FCPXML v1.9 ZIP archive with 100/2400s frame alignment and gap placeholders", async () => {
    const facade = createMediaFacade(makeTempDataDir());
    const settings = createDefaultProviderSettings();

    expect(fcpxmlTime(72)).toBe("7200/2400s");
    expect(srtTimecode(72)).toBe("00:00:03,000");

    const now = new Date().toISOString();
    const project: Project = {
      id: "proj_pack",
      title: "Rainy Cafe & Co",
      logline: "Two strangers meet in a rainy cafe.",
      aspectRatio: "16:9",
      stylePrompt: "35mm neo-noir",
      status: "ready",
      createdAt: now,
      updatedAt: now,
    };

    const charImg = await facade.image.generateImage(settings.image, {
      projectId: project.id,
      subdir: "characters",
      filenameHint: "linwu",
      prompt: "East Asian woman photographer in trench coat",
      aspectRatio: "16:9",
    });
    const shot1Img = await facade.image.generateImage(settings.image, {
      projectId: project.id,
      subdir: "shots",
      filenameHint: "shot_1",
      prompt: "Wide rainy cafe window",
      aspectRatio: "16:9",
    });
    const shot1Vid = await facade.video.generateVideo(settings.video, {
      projectId: project.id,
      subdir: "shots",
      filenameHint: "shot_1_clip",
      prompt: "Slow dolly toward cafe window",
      aspectRatio: "16:9",
      durationSec: 2,
      firstFrameImagePath: shot1Img.asset.relativePath,
    });
    const shot1Audio = await facade.tts.synthesizeSpeech(settings.tts, {
      projectId: project.id,
      subdir: "audio",
      filenameHint: "shot_1_tts",
      text: "五年没回这条老街了。",
      format: "wav",
    });

    const characters: Character[] = [
      {
        id: "char_1",
        projectId: project.id,
        name: "林雾",
        description: "Photographer",
        visualPrompt: "Trench coat",
        imagePath: charImg.asset.relativePath,
        refImages: [],
        locked: true,
        status: "ready",
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
      },
    ];

    const shots: Shot[] = [
      {
        id: "shot_1",
        projectId: project.id,
        shotNumber: 1,
        title: "Opening Street",
        sceneDescription: "Rainy corner",
        dialogue: "五年没回这条老街了。",
        visualPrompt: "Cafe window",
        videoPrompt: "Slow dolly",
        cameraNote: "24mm wide",
        durationSec: 3,
        characterIds: ["char_1"],
        imagePath: shot1Img.asset.relativePath,
        videoPath: shot1Vid.asset.relativePath,
        audioPath: shot1Audio.asset.relativePath,
        locked: false,
        stale: false,
        status: "ready",
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "shot_2",
        projectId: project.id,
        shotNumber: 2,
        title: "Unrendered Gap Shot",
        sceneDescription: "Pending shot",
        dialogue: "位置一直留着。",
        visualPrompt: "Coffee cup",
        videoPrompt: "Slow pan",
        cameraNote: "85mm",
        durationSec: 2,
        characterIds: [],
        locked: false,
        stale: false,
        status: "draft",
        sortOrder: 1,
        createdAt: now,
        updatedAt: now,
      },
    ];

    const pack = await facade.editorialPack.buildEditorialPack({
      project,
      characters,
      shots,
      includeMedia: true,
    });

    expect(pack.filename).toMatch(/^editorial_proj_pack_.*\.zip$/);
    expect(existsSync(pack.asset.absolutePath)).toBe(true);

    const zipBytes = await facade.store.readBuffer(pack.asset.relativePath);
    const unzipped = unzipSync(new Uint8Array(zipBytes));
    const entries = Object.keys(unzipped);

    expect(entries).toContain("timeline.fcpxml");
    expect(entries).toContain("subtitles.srt");
    expect(entries).toContain("manifest.json");
    expect(entries).toContain("README_IMPORT.txt");
    expect(entries).toContain("shots/01_S01.png");
    expect(entries).toContain("shots/01_S01.mp4");
    expect(entries).toContain("audio/01_S01.wav");
    expect(entries.some((e) => e.startsWith("characters/char_1_"))).toBe(true);

    const fcpxml = strFromU8(unzipped["timeline.fcpxml"]!);
    expect(fcpxml).toContain('<fcpxml version="1.9">');
    expect(fcpxml).toContain('frameDuration="100/2400s"');
    expect(fcpxml).toContain('duration="12000/2400s"'); // 3s + 2s = 5s = 120 frames
    expect(fcpxml).toContain('src="./shots/01_S01.mp4"');
    expect(fcpxml).toContain('<asset-clip name="01_S01.wav"');
    expect(fcpxml).toContain('<gap name="S02 Unrendered Gap Shot"');
    expect(fcpxml).toContain("Rainy Cafe &amp; Co");

    const srt = strFromU8(unzipped["subtitles.srt"]!);
    expect(srt).toContain("00:00:00,000 --> 00:00:03,000");
    expect(srt).toContain("00:00:03,000 --> 00:00:05,000");
    expect(srt).toContain("五年没回这条老街了。");

    // Compose rough cut with image/video/audio shots & sweep orphan check
    const rough = await facade.ffmpeg.composeRoughCut({
      projectId: project.id,
      aspectRatio: "16:9",
      shots: [
        {
          shotId: "shot_1",
          shotNumber: 1,
          title: "S01",
          durationSec: 2,
          videoPath: shot1Vid.asset.relativePath,
          audioPath: shot1Audio.asset.relativePath,
        },
        {
          shotId: "shot_2",
          shotNumber: 2,
          title: "S02",
          durationSec: 1.5,
          imagePath: shot1Img.asset.relativePath,
        },
      ],
      subtitleSrt: srt,
    });
    expect(rough.shotCount).toBe(2);
    expect(rough.durationSec).toBeGreaterThan(2.5);
    expect(existsSync(rough.asset.absolutePath)).toBe(true);

    // Sweep orphans keeping only rough cut & shot1Img
    const orphanAsset = await facade.store.saveBuffer(project.id, "tmp", "orphan.txt", Buffer.from("bye"));
    expect(await facade.store.exists(orphanAsset.relativePath)).toBe(true);
    const swept = await facade.store.sweepOrphanMedia(
      new Set([rough.asset.relativePath, shot1Img.asset.relativePath]),
    );
    expect(swept).toBeGreaterThanOrEqual(1);
    expect(await facade.store.exists(orphanAsset.relativePath)).toBe(false);
    expect(await facade.store.exists(rough.asset.relativePath)).toBe(true);
  }, 60_000);
});
