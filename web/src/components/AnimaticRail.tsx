import { useEffect, useMemo, useRef } from "react";
import { Maximize2, Pause, Play, SkipBack, SkipForward, Volume2 } from "lucide-react";
import type { Shot } from "@komaslate/shared";
import { formatShotCode, formatTimecode, mediaUrl } from "../lib/timecode";
import { useStudioStore } from "../stores/studioStore";
import { Button, Kbd, SimpleTooltip, Slider } from "./ui";

interface AnimaticRailProps {
  shots: Shot[];
  theaterOpen?: boolean;
  onOpenTheater?: () => void;
}

export function AnimaticRail({ shots, theaterOpen = false, onOpenTheater }: AnimaticRailProps) {
  const animatic = useStudioStore((s) => s.animatic);
  const setAnimatic = useStudioStore((s) => s.setAnimatic);
  const toggleAnimaticPlay = useStudioStore((s) => s.toggleAnimaticPlay);
  const selectShot = useStudioStore((s) => s.selectShot);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const orderedShots = useMemo(
    () => [...shots].sort((a, b) => a.sortOrder - b.sortOrder),
    [shots],
  );

  const activeIndex = useMemo(() => {
    if (orderedShots.length === 0) return -1;
    const idx = orderedShots.findIndex((s) => s.id === animatic.currentShotId);
    return idx >= 0 ? idx : 0;
  }, [orderedShots, animatic.currentShotId]);

  const currentShot = activeIndex >= 0 ? orderedShots[activeIndex] : null;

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
    return Math.min(
      timeline.totalDuration,
      timeline.entries[activeIndex].start + animatic.elapsedInShotSec,
    );
  }, [activeIndex, timeline, animatic.elapsedInShotSec]);

  // Auto-scroll active ShotCard into view while playing on ContactSheet
  useEffect(() => {
    if (!animatic.playing || theaterOpen || !currentShot) return;
    const el = document.querySelector(`[data-shot-id="${currentShot.id}"]`);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [animatic.playing, theaterOpen, currentShot]);

  // Playback timer + HTMLAudioElement sync (paused when TheaterPreviewModal takes over)
  useEffect(() => {
    if (!animatic.playing || theaterOpen || !currentShot) {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      return;
    }

    const duration = Math.max(0.5, currentShot.durationSec || 3);
    const audioSrc = mediaUrl(currentShot.audioPath);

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
      }
    };

    if (audioSrc && typeof Audio !== "undefined") {
      const audio = audioRef.current ?? new Audio();
      audioRef.current = audio;
      if (audio.src !== new URL(audioSrc, window.location.origin).href) {
        audio.src = audioSrc;
      }
      audio.currentTime = Math.min(animatic.elapsedInShotSec, duration);
      audio.play().catch(() => {
        // Autoplay or missing codec fallback: timer advances cleanly
      });
    } else if (audioRef.current) {
      audioRef.current.pause();
    }

    const startedAt = performance.now() - animatic.elapsedInShotSec * 1000;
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
    currentShot?.id,
    currentShot?.audioPath,
    currentShot?.durationSec,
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

  const stepShot = (delta: number) => {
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
    setAnimatic({
      currentShotId: found.shot.id,
      elapsedInShotSec: Math.max(0, nextGlobalSec - found.start),
    });
    selectShot(found.shot.id, false);
  };

  return (
    <footer
      aria-label="动态预演播放条"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-rail w-[min(94vw,760px)] rounded-full bg-dock-bg backdrop-blur-xl border border-border-strong shadow-dock px-3.5 py-2 flex items-center gap-3 select-none"
    >
      {/* Transport Controls */}
      <div className="flex items-center gap-1 shrink-0">
        <SimpleTooltip content="上一镜 (←)">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => stepShot(-1)}
            disabled={orderedShots.length === 0}
            className="rounded-full"
            aria-label="上一镜"
          >
            <SkipBack className="size-4" strokeWidth={1.5} />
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
              <Pause className="size-4" strokeWidth={1.5} />
            ) : (
              <Play className="size-4" strokeWidth={1.5} />
            )}
          </Button>
        </SimpleTooltip>

        <SimpleTooltip content="下一镜 (→)">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => stepShot(1)}
            disabled={orderedShots.length === 0}
            className="rounded-full"
            aria-label="下一镜"
          >
            <SkipForward className="size-4" strokeWidth={1.5} />
          </Button>
        </SimpleTooltip>
      </div>

      {/* Shot Code + Live Subtitle */}
      <div className="hidden sm:flex items-center gap-2 min-w-0 max-w-[200px]">
        {currentShot ? (
          <>
            <span className="font-mono text-xs font-medium text-amber tabular-nums shrink-0">
              {formatShotCode(currentShot.shotNumber)}
            </span>
            {currentShot.audioPath ? (
              <Volume2 className="size-3.5 text-info shrink-0" strokeWidth={1.5} />
            ) : null}
            <span className="truncate text-xs text-ink">
              {currentShot.dialogue || currentShot.sceneDescription || currentShot.title}
            </span>
          </>
        ) : (
          <span className="text-xs text-muted inline-flex items-center gap-1.5">
            按 <Kbd>Space</Kbd> 预演
          </span>
        )}
      </div>

      {/* Timeline Scrubber */}
      <div className="flex-1 min-w-[80px] flex items-center">
        <Slider
          aria-label="预演进度"
          min={0}
          max={Math.max(0.5, timeline.totalDuration)}
          step={0.1}
          value={[globalElapsedSec]}
          onValueChange={([v]) => {
            if (v !== undefined) handleScrub(v);
          }}
          disabled={orderedShots.length === 0}
        />
      </div>

      {/* Mono Timecode */}
      <span className="font-mono tabular-nums text-xs text-muted shrink-0">
        {formatTimecode(globalElapsedSec)} / {formatTimecode(timeline.totalDuration)}
      </span>

      {/* Theater Preview Trigger */}
      {onOpenTheater ? (
        <SimpleTooltip content="影院预演">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onOpenTheater}
            disabled={orderedShots.length === 0}
            className="rounded-full shrink-0"
            aria-label="影院预演"
          >
            <Maximize2 className="size-4" strokeWidth={1.5} />
          </Button>
        </SimpleTooltip>
      ) : null}
    </footer>
  );
}
