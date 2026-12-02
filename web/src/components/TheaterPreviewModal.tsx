import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowClockwise,
  Image,
  LockSimple,
  LockSimpleOpen,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SpeakerHigh,
  X,
} from "@phosphor-icons/react";
import type { AspectRatio, Character, Shot } from "@komaslate/shared";
import { isEditableTarget } from "../lib/shortcuts";
import { aspectRatioCss, formatDuration, formatShotCode, formatTimecode, mediaUrl } from "../lib/timecode";
import { useStudioStore } from "../stores/studioStore";
import { DirectorGuidesOverlay } from "./ShotCard";
import {
  Badge,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Kbd,
  SimpleTooltip,
  Slider,
} from "./ui";

export interface TheaterPreviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shots: Shot[];
  characters: Character[];
  aspectRatio: AspectRatio;
  initialShotId?: string | null;
  onSelectShot?: (shotId: string) => void;
  onRetakeKeyframe: (shot: Shot) => void;
  onToggleLock: (shot: Shot) => void;
}

export function TheaterPreviewModal({
  open,
  onOpenChange,
  shots,
  characters,
  aspectRatio,
  initialShotId,
  onSelectShot,
  onRetakeKeyframe,
  onToggleLock,
}: TheaterPreviewModalProps) {
  const directorGuides = useStudioStore((s) => s.directorGuides);
  const filmStockMode = useStudioStore((s) => s.filmStockMode);

  const orderedShots = useMemo(
    () => [...shots].sort((a, b) => a.sortOrder - b.sortOrder),
    [shots],
  );

  const [activeShotId, setActiveShotId] = useState<string | null>(initialShotId ?? null);
  const [playing, setPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (open) {
      const target = initialShotId && orderedShots.some((s) => s.id === initialShotId)
        ? initialShotId
        : (orderedShots[0]?.id ?? null);
      setActiveShotId(target);
      setElapsedSec(0);
      setPlaying(false);
    } else {
      setPlaying(false);
      if (audioRef.current) {
        audioRef.current.pause();
      }
      if (videoRef.current) {
        videoRef.current.pause();
      }
    }
  }, [open, initialShotId, orderedShots]);

  const activeIndex = useMemo(() => {
    if (orderedShots.length === 0) return -1;
    const idx = orderedShots.findIndex((s) => s.id === activeShotId);
    return idx >= 0 ? idx : 0;
  }, [orderedShots, activeShotId]);

  const activeShot = activeIndex >= 0 ? orderedShots[activeIndex] : null;
  const activeDuration = Math.max(0.5, activeShot?.durationSec || 3);

  const videoSrc = mediaUrl(activeShot?.videoPath);
  const imageSrc = mediaUrl(activeShot?.imagePath ?? activeShot?.thumbPath);
  const audioSrc = mediaUrl(activeShot?.audioPath);

  const boundCharacters = useMemo(() => {
    if (!activeShot) return [];
    return characters.filter((c) => activeShot.characterIds.includes(c.id));
  }, [activeShot, characters]);

  const selectIndex = (idx: number) => {
    const target = orderedShots[idx];
    if (!target) return;
    setActiveShotId(target.id);
    setElapsedSec(0);
    onSelectShot?.(target.id);
  };

  const stepShot = (delta: -1 | 1) => {
    if (orderedShots.length === 0) return;
    const nextIdx = Math.max(0, Math.min(orderedShots.length - 1, activeIndex + delta));
    selectIndex(nextIdx);
  };

  // Playback timer + video/audio sync inside Theater
  useEffect(() => {
    if (!open || !playing || !activeShot) {
      if (audioRef.current) audioRef.current.pause();
      if (videoRef.current) videoRef.current.pause();
      return;
    }

    if (videoRef.current) {
      videoRef.current.currentTime = Math.min(elapsedSec, activeDuration);
      videoRef.current.play().catch(() => {
        // fallback cleanly to timer
      });
    }

    if (audioSrc && typeof Audio !== "undefined") {
      const audio = audioRef.current ?? new Audio();
      audioRef.current = audio;
      if (audio.src !== new URL(audioSrc, window.location.origin).href) {
        audio.src = audioSrc;
      }
      audio.currentTime = Math.min(elapsedSec, activeDuration);
      audio.play().catch(() => {
        // ignore autoplay blocks
      });
    } else if (audioRef.current) {
      audioRef.current.pause();
    }

    const startedAt = performance.now() - elapsedSec * 1000;
    const timer = window.setInterval(() => {
      const nextElapsed = (performance.now() - startedAt) / 1000;
      if (nextElapsed >= activeDuration) {
        window.clearInterval(timer);
        if (activeIndex + 1 < orderedShots.length) {
          const nextShot = orderedShots[activeIndex + 1];
          setActiveShotId(nextShot.id);
          setElapsedSec(0);
          onSelectShot?.(nextShot.id);
        } else {
          setPlaying(false);
          setElapsedSec(0);
          if (orderedShots[0]) {
            setActiveShotId(orderedShots[0].id);
            onSelectShot?.(orderedShots[0].id);
          }
        }
      } else {
        setElapsedSec(nextElapsed);
      }
    }, 100);

    return () => {
      window.clearInterval(timer);
    };
  }, [
    open,
    playing,
    activeShot?.id,
    activeDuration,
    audioSrc,
    activeIndex,
    orderedShots,
    onSelectShot,
  ]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  // Theater keyboard shortcuts (Space, ←/→, R, L)
  useEffect(() => {
    if (!open || !activeShot) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      switch (event.key) {
        case " ": {
          event.preventDefault();
          setPlaying((v) => !v);
          break;
        }
        case "ArrowLeft": {
          event.preventDefault();
          stepShot(-1);
          break;
        }
        case "ArrowRight": {
          event.preventDefault();
          stepShot(1);
          break;
        }
        case "r":
        case "R": {
          event.preventDefault();
          onRetakeKeyframe(activeShot);
          break;
        }
        case "l":
        case "L": {
          event.preventDefault();
          onToggleLock(activeShot);
          break;
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, activeShot, activeIndex, orderedShots, onRetakeKeyframe, onToggleLock]);

  const handleScrub = (nextSec: number) => {
    setElapsedSec(nextSec);
    if (videoRef.current) {
      videoRef.current.currentTime = nextSec;
    }
    if (audioRef.current && audioSrc) {
      audioRef.current.currentTime = nextSec;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        maxWidth="1040px"
        className="bg-ground p-0 overflow-hidden gap-0 shadow-dock"
      >
        <DialogTitle className="sr-only">影院预演播放器</DialogTitle>
        <DialogDescription className="sr-only">
          全幅暗房剧场预览，支持分镜播放、切镜、重绘首帧与锁镜
        </DialogDescription>

        {/* Top Theater Bar */}
        <div className="h-12 shrink-0 border-b border-hairline bg-surface px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {activeShot ? (
              <>
                <Badge variant="neutral" className="font-mono tabular-nums shrink-0">
                  {formatShotCode(activeShot.shotNumber)}
                </Badge>
                <span className="text-sm font-medium text-ink truncate">
                  {activeShot.title || "未命名镜头"}
                </span>
                <span className="font-mono text-xs text-muted tabular-nums shrink-0">
                  {formatDuration(activeDuration)}
                </span>
                {activeShot.locked ? (
                  <Badge variant="amber" className="shrink-0">
                    <LockSimple className="size-3.5" weight="fill" />
                    <span>已锁镜</span>
                  </Badge>
                ) : null}
                {boundCharacters.slice(0, 2).map((c) => (
                  <span key={c.id} className="hidden md:inline text-xs text-muted truncate">
                    · {c.name}
                  </span>
                ))}
              </>
            ) : (
              <span className="text-sm text-muted">影院预演</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeShot ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onRetakeKeyframe(activeShot)}
                >
                  <ArrowClockwise className="size-3.5 text-muted" />
                  <span>重绘首帧</span>
                  <Kbd className="hidden sm:inline-flex">R</Kbd>
                </Button>

                <Button
                  variant={activeShot.locked ? "primary" : "outline"}
                  size="sm"
                  onClick={() => onToggleLock(activeShot)}
                >
                  {activeShot.locked ? (
                    <LockSimple className="size-3.5" weight="fill" />
                  ) : (
                    <LockSimpleOpen className="size-3.5 text-muted" />
                  )}
                  <span>{activeShot.locked ? "已锁镜" : "锁镜"}</span>
                  <Kbd className="hidden sm:inline-flex">L</Kbd>
                </Button>
              </>
            ) : null}

            <DialogClose>
              <Button variant="ghost" size="icon-sm" aria-label="退出影院预演">
                <X className="size-4" />
              </Button>
            </DialogClose>
          </div>
        </div>

        {/* Full-Stage Darkroom Viewport */}
        <div
          className="relative bg-[#040406] flex items-center justify-center min-h-[320px] h-[54vh] overflow-hidden"
          style={{ containerType: "size" }}
        >
          {imageSrc ? (
            <img
              src={imageSrc}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-[0.12] blur-3xl scale-125"
            />
          ) : null}
          {activeShot ? (
            <>
              <div
                className="relative max-h-full max-w-full flex items-center justify-center overflow-hidden"
                style={{
                  aspectRatio: aspectRatioCss(aspectRatio),
                  width:
                    aspectRatio === "9:16"
                      ? "min(100cqw, calc(100cqh * 9 / 16))"
                      : aspectRatio === "1:1"
                        ? "min(100cqw, 100cqh)"
                        : aspectRatio === "4:3"
                          ? "min(100cqw, calc(100cqh * 4 / 3))"
                          : "min(100cqw, calc(100cqh * 16 / 9))",
                  height:
                    aspectRatio === "9:16"
                      ? "min(100cqh, calc(100cqw * 16 / 9))"
                      : aspectRatio === "1:1"
                        ? "min(100cqh, 100cqw)"
                        : aspectRatio === "4:3"
                          ? "min(100cqh, calc(100cqw * 3 / 4))"
                          : "min(100cqh, calc(100cqw * 9 / 16))",
                }}
              >
                {videoSrc ? (
                  <video
                    ref={videoRef}
                    key={videoSrc}
                    src={videoSrc}
                    poster={imageSrc}
                    playsInline
                    muted={Boolean(audioSrc)}
                    className={`w-full h-full object-contain ${
                      filmStockMode ? "ks-film-stock" : ""
                    }`}
                  />
                ) : imageSrc ? (
                  <img
                    src={imageSrc}
                    alt={activeShot.title || formatShotCode(activeShot.shotNumber)}
                    className={`w-full h-full object-contain select-none ${
                      filmStockMode ? "ks-film-stock" : ""
                    }`}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center gap-2 text-muted p-12">
                    <Image className="size-5 opacity-50" weight="duotone" />
                    <span className="text-xs font-mono">当前镜头尚未生成首帧</span>
                  </div>
                )}

                {directorGuides ? <DirectorGuidesOverlay /> : null}
              </div>

              {/* Lower-Third Cinema Subtitle */}
              {activeShot.dialogue || activeShot.sceneDescription ? (
                <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center px-6">
                  <div className="max-w-2xl rounded-md border border-white/15 bg-black/75 backdrop-blur-md px-4 py-2 text-center shadow-dock">
                    <p className="text-sm text-white leading-snug">
                      {activeShot.dialogue
                        ? `“${activeShot.dialogue}”`
                        : activeShot.sceneDescription}
                    </p>
                  </div>
                </div>
              ) : null}
            </>
          ) : null}
        </div>

        {/* Transport Controls + Bottom Interactive Filmstrip */}
        <div className="border-t border-hairline bg-surface px-4 py-3 flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 shrink-0">
              <SimpleTooltip content="上一镜 (←)">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => stepShot(-1)}
                  disabled={activeIndex <= 0}
                  aria-label="上一镜"
                >
                  <SkipBack className="size-4" />
                </Button>
              </SimpleTooltip>

              <SimpleTooltip content="播放 / 暂停 (Space)">
                <Button
                  variant="primary"
                  size="icon-sm"
                  onClick={() => setPlaying((v) => !v)}
                  disabled={!activeShot}
                  className="rounded-full"
                  aria-label={playing ? "暂停" : "播放"}
                >
                  {playing ? (
                    <Pause className="size-3.5" weight="fill" />
                  ) : (
                    <Play className="size-3.5" weight="fill" />
                  )}
                </Button>
              </SimpleTooltip>

              <SimpleTooltip content="下一镜 (→)">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => stepShot(1)}
                  disabled={activeIndex < 0 || activeIndex >= orderedShots.length - 1}
                  aria-label="下一镜"
                >
                  <SkipForward className="size-4" />
                </Button>
              </SimpleTooltip>
            </div>

            {activeShot?.audioPath ? (
              <SpeakerHigh className="size-4 text-muted shrink-0" />
            ) : null}

            <div className="flex-1 min-w-0">
              <Slider
                aria-label="当前镜头进度"
                min={0}
                max={activeDuration}
                step={0.1}
                value={[Math.min(elapsedSec, activeDuration)]}
                onValueChange={([v]) => {
                  if (v !== undefined) handleScrub(v);
                }}
                disabled={!activeShot}
              />
            </div>

            <span className="font-mono text-xs text-muted tabular-nums shrink-0">
              {formatTimecode(elapsedSec)} / {formatTimecode(activeDuration)}
            </span>
          </div>

          {/* Interactive Bottom Filmstrip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {orderedShots.map((shot, idx) => {
              const thumb = mediaUrl(shot.thumbPath ?? shot.imagePath);
              const isActive = shot.id === activeShot?.id;
              return (
                <Button
                  key={shot.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => selectIndex(idx)}
                  className={`relative h-14 w-24 shrink-0 p-0 overflow-hidden bg-sunken rounded-md ${
                    isActive
                      ? "!shadow-[inset_0_0_0_2px_var(--ks-ink)]"
                      : "opacity-65 hover:opacity-100"
                  }`}
                  aria-label={`跳转 ${formatShotCode(shot.shotNumber)}`}
                >
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={formatShotCode(shot.shotNumber)}
                      className={`w-full h-full object-cover ${
                        filmStockMode ? "ks-film-stock" : ""
                      }`}
                    />
                  ) : (
                    <Image className="size-4 text-muted opacity-50" />
                  )}
                  <span className="absolute bottom-1 left-1 rounded-sm bg-black/75 px-1 font-mono text-xs text-white tabular-nums">
                    {formatShotCode(shot.shotNumber)}
                  </span>
                </Button>
              );
            })}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
