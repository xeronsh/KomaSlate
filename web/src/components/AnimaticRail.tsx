import { useEffect, useMemo, useRef } from "react";
import { Pause, Play, SkipBack, SkipForward, Volume2 } from "lucide-react";
import type { Shot } from "@komaslate/shared";
import { formatShotCode, formatTimecode, mediaUrl } from "../lib/timecode";
import { useStudioStore } from "../stores/studioStore";
import { Badge, Button, Kbd, SimpleTooltip, Slider } from "./ui";

interface AnimaticRailProps {
  shots: Shot[];
}

export function AnimaticRail({ shots }: AnimaticRailProps) {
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

  // Compute timeline offsets for scrubbing & global timecode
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

  // Auto-scroll active ShotCard into view while playing
  useEffect(() => {
    if (!animatic.playing || !currentShot) return;
    const el = document.querySelector(`[data-shot-id="${currentShot.id}"]`);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [animatic.playing, currentShot]);

  // Playback timer + HTMLAudioElement sync
  useEffect(() => {
    if (!animatic.playing || !currentShot) {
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
        // Reached end of reel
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
        // Autoplay or missing codec fallback: timer below still advances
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
    currentShot?.id,
    currentShot?.audioPath,
    currentShot?.durationSec,
    activeIndex,
    orderedShots,
    setAnimatic,
    selectShot,
  ]);

  // Clean up audio on unmount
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
      className="relative z-rail h-14 shrink-0 border-t border-hairline bg-surface px-4 flex items-center gap-4 select-none"
    >
      {/* Transport Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        <SimpleTooltip content="上一镜 (←)">
          <Button
            variant="secondary"
            size="icon"
            onClick={() => stepShot(-1)}
            disabled={orderedShots.length === 0}
            aria-label="上一镜"
          >
            <SkipBack className="size-[18px]" strokeWidth={1.5} />
          </Button>
        </SimpleTooltip>

        <SimpleTooltip content="预演播放 / 暂停 (Space)">
          <Button
            variant="primary"
            size="md"
            onClick={() => toggleAnimaticPlay(orderedShots[0]?.id ?? null)}
            disabled={orderedShots.length === 0}
            className="font-semibold"
          >
            {animatic.playing ? (
              <Pause className="size-[18px]" strokeWidth={1.5} />
            ) : (
              <Play className="size-[18px]" strokeWidth={1.5} />
            )}
            <span className="hidden sm:inline">{animatic.playing ? "暂停" : "预演"}</span>
            <Kbd className="hidden lg:inline-flex border-amber-ink/25 bg-amber-ink/15 text-amber-ink">
              Space
            </Kbd>
          </Button>
        </SimpleTooltip>

        <SimpleTooltip content="下一镜 (→)">
          <Button
            variant="secondary"
            size="icon"
            onClick={() => stepShot(1)}
            disabled={orderedShots.length === 0}
            aria-label="下一镜"
          >
            <SkipForward className="size-[18px]" strokeWidth={1.5} />
          </Button>
        </SimpleTooltip>
      </div>

      {/* Scrub Bar + Subtitle Overlay */}
      <div className="flex-1 min-w-0 flex flex-col justify-center gap-0.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            {currentShot ? (
              <>
                <Badge variant="amber" className="font-mono tabular-nums shrink-0">
                  {formatShotCode(currentShot.shotNumber)}
                </Badge>
                {currentShot.audioPath ? (
                  <Volume2 className="size-3.5 text-info shrink-0" strokeWidth={1.5} />
                ) : null}
                <span className="truncate text-ink">
                  {currentShot.dialogue || currentShot.sceneDescription || currentShot.title}
                </span>
              </>
            ) : (
              <span className="text-muted inline-flex items-center gap-1.5">
                按 <Kbd>Space</Kbd> 开始接触印相表动态预演
              </span>
            )}
          </div>

          <span className="font-mono tabular-nums text-xs text-muted shrink-0">
            {formatTimecode(globalElapsedSec)} / {formatTimecode(timeline.totalDuration)}
          </span>
        </div>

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
    </footer>
  );
}
