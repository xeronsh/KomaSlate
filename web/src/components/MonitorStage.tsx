import { useEffect, useMemo, useRef } from "react";
import {
  CornersOut,
  Crosshair,
  FilmSlate,
  FilmStrip,
  Image,
  LockSimple,
  LockSimpleOpen,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Sparkle,
  SpeakerHigh,
} from "@phosphor-icons/react";
import type { AspectRatio, Shot } from "@komaslate/shared";
import {
  aspectRatioCss,
  formatDuration,
  formatShotCode,
  formatTimecode,
  mediaUrl,
} from "../lib/timecode";
import { useStudioStore } from "../stores/studioStore";
import { DirectorGuidesOverlay } from "./ShotCard";
import { Badge, Button, EmptyState, Kbd, SimpleTooltip, Skeleton, Slider } from "./ui";

interface MonitorStageProps {
  aspectRatio: AspectRatio;
  shots: Shot[];
  theaterOpen?: boolean;
  onAddShot: () => void;
  onRetakeKeyframe: (shot: Shot) => void;
  onGenerateTts: (shot: Shot) => void;
  onGenerateVideo: (shot: Shot) => void;
  onToggleLock: (shot: Shot) => void;
  onOpenTheater: (shot?: Shot | null) => void;
}

function ratioFrameStyle(ratio: AspectRatio): {
  aspectRatio: string;
  width: string;
  height: string;
} {
  switch (ratio) {
    case "9:16":
      return {
        aspectRatio: aspectRatioCss(ratio),
        width: "min(100cqw, calc(100cqh * 9 / 16))",
        height: "min(100cqh, calc(100cqw * 16 / 9))",
      };
    case "1:1":
      return {
        aspectRatio: aspectRatioCss(ratio),
        width: "min(100cqw, 100cqh)",
        height: "min(100cqh, 100cqw)",
      };
    case "4:3":
      return {
        aspectRatio: aspectRatioCss(ratio),
        width: "min(100cqw, calc(100cqh * 4 / 3))",
        height: "min(100cqh, calc(100cqw * 3 / 4))",
      };
    case "16:9":
    default:
      return {
        aspectRatio: aspectRatioCss(ratio),
        width: "min(100cqw, calc(100cqh * 16 / 9))",
        height: "min(100cqh, calc(100cqw * 9 / 16))",
      };
  }
}

export function MonitorStage({
  aspectRatio,
  shots,
  theaterOpen = false,
  onAddShot,
  onRetakeKeyframe,
  onGenerateTts,
  onGenerateVideo,
  onToggleLock,
  onOpenTheater,
}: MonitorStageProps) {
  const selectedShotId = useStudioStore((s) => s.selectedShotId);
  const selectShot = useStudioStore((s) => s.selectShot);
  const animatic = useStudioStore((s) => s.animatic);
  const setAnimatic = useStudioStore((s) => s.setAnimatic);
  const toggleAnimaticPlay = useStudioStore((s) => s.toggleAnimaticPlay);
  const directorGuides = useStudioStore((s) => s.directorGuides);
  const filmStockMode = useStudioStore((s) => s.filmStockMode);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const orderedShots = useMemo(
    () => [...shots].sort((a, b) => a.sortOrder - b.sortOrder),
    [shots],
  );

  const activeShotId = animatic.playing
    ? (animatic.currentShotId ?? selectedShotId ?? orderedShots[0]?.id ?? null)
    : (selectedShotId ?? animatic.currentShotId ?? orderedShots[0]?.id ?? null);

  const activeIndex = useMemo(() => {
    if (orderedShots.length === 0) return -1;
    const idx = orderedShots.findIndex((s) => s.id === activeShotId);
    return idx >= 0 ? idx : 0;
  }, [orderedShots, activeShotId]);

  const activeShot = activeIndex >= 0 ? orderedShots[activeIndex] : null;

  const timeline = useMemo(() => {
    let cursor = 0;
    const entries = orderedShots.map((s) => {
      const dur = Math.max(0.5, s.durationSec || 3);
      const start = cursor;
      cursor += dur;
      return { shot: s, start, duration: dur, end: cursor };
    });
    return { entries, totalDuration: cursor };
  }, [orderedShots]);

  const globalElapsedSec = useMemo(() => {
    if (activeIndex < 0 || !timeline.entries[activeIndex]) return 0;
    const inShotElapsed =
      animatic.currentShotId === activeShot?.id ? animatic.elapsedInShotSec : 0;
    return Math.min(
      timeline.totalDuration,
      timeline.entries[activeIndex].start + inShotElapsed,
    );
  }, [activeIndex, timeline, animatic.currentShotId, animatic.elapsedInShotSec, activeShot?.id]);

  // Playback timer + audio/video sync (paused when TheaterPreviewModal takes over)
  useEffect(() => {
    if (!animatic.playing || theaterOpen || !activeShot) {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      if (videoRef.current) {
        videoRef.current.pause();
      }
      return;
    }

    const duration = Math.max(0.5, activeShot.durationSec || 3);
    const audioSrc = mediaUrl(activeShot.audioPath);
    const initialElapsed =
      animatic.currentShotId === activeShot.id ? animatic.elapsedInShotSec : 0;

    if (videoRef.current) {
      videoRef.current.currentTime = Math.min(initialElapsed, duration);
      videoRef.current.play().catch(() => {
        // Fallback cleanly to timer
      });
    }

    const advanceToNext = () => {
      if (activeIndex + 1 < orderedShots.length) {
        const nextShot = orderedShots[activeIndex + 1];
        setAnimatic({ currentShotId: nextShot.id, elapsedInShotSec: 0 });
        selectShot(nextShot.id, false);
      } else {
        setAnimatic({
          playing: false,
          currentShotId: orderedShots[0]?.id ?? null,
          elapsedInShotSec: 0,
        });
        if (orderedShots[0]) {
          selectShot(orderedShots[0].id, false);
        }
      }
    };

    if (audioSrc && typeof Audio !== "undefined") {
      const audio = audioRef.current ?? new Audio();
      audioRef.current = audio;
      if (audio.src !== new URL(audioSrc, window.location.origin).href) {
        audio.src = audioSrc;
      }
      audio.currentTime = Math.min(initialElapsed, duration);
      audio.play().catch(() => {
        // Autoplay or missing codec fallback: timer advances cleanly
      });
    } else if (audioRef.current) {
      audioRef.current.pause();
    }

    const startedAt = performance.now() - initialElapsed * 1000;
    const interval = window.setInterval(() => {
      const elapsed = (performance.now() - startedAt) / 1000;
      if (elapsed >= duration) {
        window.clearInterval(interval);
        advanceToNext();
      } else {
        setAnimatic({ elapsedInShotSec: elapsed });
      }
    }, 100);

    return () => {
      window.clearInterval(interval);
    };
  }, [
    animatic.playing,
    theaterOpen,
    activeShot?.id,
    activeShot?.audioPath,
    activeShot?.durationSec,
    activeIndex,
    orderedShots,
    setAnimatic,
    selectShot,
  ]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const stepShot = (delta: -1 | 1) => {
    if (orderedShots.length === 0) return;
    const nextIdx = Math.max(0, Math.min(orderedShots.length - 1, activeIndex + delta));
    const target = orderedShots[nextIdx];
    setAnimatic({ currentShotId: target.id, elapsedInShotSec: 0 });
    selectShot(target.id, false);
  };

  const handleScrub = (nextGlobalSec: number) => {
    const found =
      timeline.entries.find((e) => nextGlobalSec <= e.end) ??
      timeline.entries[timeline.entries.length - 1];
    if (!found) return;
    const localSec = Math.max(0, nextGlobalSec - found.start);
    setAnimatic({
      currentShotId: found.shot.id,
      elapsedInShotSec: localSec,
    });
    selectShot(found.shot.id, false);
    if (videoRef.current && found.shot.id === activeShot?.id) {
      videoRef.current.currentTime = localSec;
    }
    if (audioRef.current && found.shot.audioPath && found.shot.id === activeShot?.id) {
      audioRef.current.currentTime = localSec;
    }
  };

  const videoSrc = mediaUrl(activeShot?.videoPath);
  const imageSrc = mediaUrl(activeShot?.imagePath ?? activeShot?.thumbPath);
  const isGenerating = activeShot?.status === "generating";
  const counterLabel =
    activeShot && orderedShots.length > 0
      ? `${formatShotCode(activeShot.shotNumber)} / ${String(orderedShots.length).padStart(2, "0")}`
      : "00 / 00";

  return (
    <section
      aria-label="导演监视器"
      className="flex-1 min-h-0 flex flex-col bg-ground overflow-hidden"
    >
      {/* Cinema Monitor Viewport */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-4 sm:p-6 overflow-hidden relative">
        {activeShot ? (
          <div
            className="w-full h-full flex items-center justify-center relative"
            style={{ containerType: "size" }}
          >
            <div
              className="group relative max-h-full max-w-full shadow-dock rounded-md border border-hairline overflow-hidden bg-sunken flex items-center justify-center"
              style={ratioFrameStyle(aspectRatio)}
            >
              {videoSrc ? (
                <video
                  ref={videoRef}
                  key={videoSrc}
                  src={videoSrc}
                  poster={imageSrc}
                  playsInline
                  muted={Boolean(activeShot.audioPath)}
                  onClick={() => toggleAnimaticPlay(orderedShots[0]?.id ?? null)}
                  className={`w-full h-full object-contain bg-black cursor-pointer select-none ${
                    filmStockMode ? "ks-film-stock" : ""
                  }`}
                />
              ) : imageSrc ? (
                <img
                  src={imageSrc}
                  alt={activeShot.title || formatShotCode(activeShot.shotNumber)}
                  className={`w-full h-full object-cover select-none ${
                    filmStockMode ? "ks-film-stock" : ""
                  }`}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 text-muted p-6">
                  <Image className="size-6 opacity-50" weight="duotone" />
                  <span className="text-xs font-mono">
                    {formatShotCode(activeShot.shotNumber)} · 待生成首帧
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onRetakeKeyframe(activeShot)}
                  >
                    <Sparkle className="size-3.5 text-amber" />
                    <span>生成首帧</span>
                  </Button>
                </div>
              )}

              {/* Optical Viewfinder Guides */}
              {directorGuides ? <DirectorGuidesOverlay /> : null}

              {/* Top-left Shot Glass Telemetry */}
              <div className="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-sm border border-white/15 bg-black/70 backdrop-blur-md px-2 py-0.5 font-mono text-xs font-medium text-white tabular-nums">
                <span>{formatShotCode(activeShot.shotNumber)}</span>
                <span className="text-white/45" aria-hidden="true">
                  ·
                </span>
                <span className="text-white/80">{formatDuration(activeShot.durationSec)}</span>
                {activeShot.title ? (
                  <>
                    <span className="text-white/45" aria-hidden="true">
                      ·
                    </span>
                    <span className="max-w-[200px] truncate text-white/90 font-sans">
                      {activeShot.title}
                    </span>
                  </>
                ) : null}
              </div>

              {/* Top-right Asset & Lock Badges */}
              <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-1.5">
                {activeShot.videoPath ? (
                  <span className="inline-flex h-6 items-center gap-1 rounded-sm border border-white/15 bg-black/70 backdrop-blur-md px-1.5 text-xs text-emerald-400">
                    <FilmStrip className="size-3.5" />
                    <span className="hidden sm:inline">视频</span>
                  </span>
                ) : null}
                {activeShot.audioPath ? (
                  <span className="inline-flex h-6 items-center gap-1 rounded-sm border border-white/15 bg-black/70 backdrop-blur-md px-1.5 text-xs text-sky-400">
                    <SpeakerHigh className="size-3.5" />
                    <span className="hidden sm:inline">配音</span>
                  </span>
                ) : null}
                {activeShot.locked ? (
                  <span className="inline-flex h-6 items-center gap-1 rounded-sm bg-amber px-2 text-xs font-medium text-amber-ink shadow-specular">
                    <LockSimple className="size-3.5" weight="fill" />
                    <span>已锁镜</span>
                  </span>
                ) : null}
              </div>

              {/* Darkroom Exposure Shimmer */}
              {isGenerating ? (
                <div className="absolute inset-0 bg-black/55 backdrop-blur-sm flex items-center justify-center">
                  <Skeleton className="absolute inset-0 rounded-none bg-sunken/40" />
                  <Badge
                    variant="amber"
                    className="relative bg-surface-elevated/95 px-3 py-1.5 gap-1.5 shadow-dock"
                  >
                    <Crosshair className="size-3.5 animate-spin" />
                    <span>显影生成中…</span>
                  </Badge>
                </div>
              ) : null}

              {/* Lower-Third Cinema Subtitle Bar */}
              {activeShot.dialogue ? (
                <div className="pointer-events-none absolute inset-x-0 bottom-4 group-hover:bottom-14 group-focus-within:bottom-14 transition-[bottom] duration-150 ease-craft flex justify-center px-6">
                  <div className="max-w-xl rounded-md border border-white/15 bg-black/75 backdrop-blur-md px-3.5 py-1.5 text-center shadow-dock">
                    <p className="text-sm text-white leading-snug">
                      “{activeShot.dialogue}”
                    </p>
                  </div>
                </div>
              ) : null}

              {/* Sleek Bottom-Center Frosted Glass Hover Action Dock */}
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-full bg-black/75 backdrop-blur-md border border-white/15 p-1 shadow-dock opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150 ease-craft">
                <SimpleTooltip content="重绘首帧 (R)">
                  <Button
                    variant="glass"
                    size="sm"
                    onClick={() => onRetakeKeyframe(activeShot)}
                    className="rounded-full border-transparent bg-transparent shadow-none hover:bg-white/15"
                  >
                    <Sparkle className="size-3.5 text-amber" />
                    <span>重绘首帧</span>
                  </Button>
                </SimpleTooltip>

                <SimpleTooltip content="合成对白配音">
                  <Button
                    variant="glass"
                    size="sm"
                    onClick={() => onGenerateTts(activeShot)}
                    className="rounded-full border-transparent bg-transparent shadow-none hover:bg-white/15"
                  >
                    <SpeakerHigh className="size-3.5 text-sky-400" />
                    <span>合成配音</span>
                  </Button>
                </SimpleTooltip>

                <SimpleTooltip content="生成动态视频">
                  <Button
                    variant="glass"
                    size="sm"
                    onClick={() => onGenerateVideo(activeShot)}
                    className="rounded-full border-transparent bg-transparent shadow-none hover:bg-white/15"
                  >
                    <FilmStrip className="size-3.5 text-emerald-400" />
                    <span>生成视频</span>
                  </Button>
                </SimpleTooltip>

                <SimpleTooltip content={activeShot.locked ? "解锁镜头 (L)" : "锁镜 (L)"}>
                  <Button
                    variant="glass"
                    size="sm"
                    onClick={() => onToggleLock(activeShot)}
                    className={`rounded-full border-transparent bg-transparent shadow-none hover:bg-white/15 ${
                      activeShot.locked ? "text-amber" : ""
                    }`}
                  >
                    {activeShot.locked ? (
                      <LockSimple className="size-3.5" weight="fill" />
                    ) : (
                      <LockSimpleOpen className="size-3.5" />
                    )}
                    <span>{activeShot.locked ? "已锁镜" : "锁镜"}</span>
                  </Button>
                </SimpleTooltip>

                <SimpleTooltip content="全屏影院预演">
                  <Button
                    variant="glass"
                    size="sm"
                    onClick={() => onOpenTheater(activeShot)}
                    className="rounded-full border-transparent bg-transparent shadow-none hover:bg-white/15"
                  >
                    <CornersOut className="size-3.5" />
                    <span>全屏影院</span>
                  </Button>
                </SimpleTooltip>
              </div>
            </div>
          </div>
        ) : (
          <EmptyState
            className="max-w-md"
            icon={<FilmSlate className="size-5" weight="duotone" />}
            title="监视器暂无镜头"
            description="点击右上角「批量生成 → 生成分镜计划」，或新增第一个镜头。"
            action={
              <Button variant="primary" size="md" onClick={onAddShot}>
                <Plus className="size-4" />
                <span>新增镜头</span>
              </Button>
            }
          />
        )}
      </div>

      {/* Integrated Transport Strip (44px / h-11) */}
      <div
        aria-label="监视器走带控制"
        className="h-11 shrink-0 px-5 border-t border-hairline flex items-center justify-between gap-4 bg-ground select-none"
      >
        {/* Left: Transport + Counter + Space Kbd */}
        <div className="flex items-center gap-1.5 shrink-0">
          <SimpleTooltip content="上一镜 (←)">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => stepShot(-1)}
              disabled={orderedShots.length === 0 || activeIndex <= 0}
              aria-label="上一镜"
            >
              <SkipBack className="size-4" />
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content="预演播放 / 暂停 (Space)">
            <Button
              variant="accent"
              size="icon-sm"
              onClick={() => toggleAnimaticPlay(orderedShots[0]?.id ?? null)}
              disabled={orderedShots.length === 0}
              className="rounded-full"
              aria-label={animatic.playing ? "暂停预演" : "播放预演"}
            >
              {animatic.playing ? (
                <Pause className="size-4" weight="fill" />
              ) : (
                <Play className="size-4" weight="fill" />
              )}
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content="下一镜 (→)">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => stepShot(1)}
              disabled={orderedShots.length === 0 || activeIndex >= orderedShots.length - 1}
              aria-label="下一镜"
            >
              <SkipForward className="size-4" />
            </Button>
          </SimpleTooltip>

          <span className="ml-1.5 font-mono text-xs font-medium text-ink tabular-nums">
            {counterLabel}
          </span>
          <Kbd className="hidden sm:inline-flex">Space</Kbd>
        </div>

        {/* Center: Radix Slider Scrubber + Live Subtitle Snippet */}
        <div className="flex-1 min-w-[100px] flex items-center gap-3">
          <Slider
            aria-label="时间线进度"
            min={0}
            max={Math.max(0.5, timeline.totalDuration)}
            step={0.1}
            value={[globalElapsedSec]}
            onValueChange={([v]) => {
              if (v !== undefined) handleScrub(v);
            }}
            disabled={orderedShots.length === 0}
            className="flex-1"
          />

          {activeShot ? (
            <div className="hidden xl:flex items-center gap-1.5 max-w-[220px] shrink-0 text-xs text-muted">
              {activeShot.audioPath ? (
                <SpeakerHigh className="size-3.5 text-info shrink-0" />
              ) : null}
              <span className="truncate">
                {activeShot.dialogue || activeShot.sceneDescription || activeShot.title}
              </span>
            </div>
          ) : null}
        </div>

        {/* Right: Mono Timecode + Theater Preview Button */}
        <div className="flex items-center gap-3 shrink-0">
          <span className="font-mono tabular-nums text-xs text-muted">
            {formatTimecode(globalElapsedSec)} / {formatTimecode(timeline.totalDuration)}
          </span>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => onOpenTheater(activeShot)}
            disabled={orderedShots.length === 0}
          >
            <CornersOut className="size-3.5" />
            <span className="hidden sm:inline">影院预演</span>
          </Button>
        </div>
      </div>
    </section>
  );
}
