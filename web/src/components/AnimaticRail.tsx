import { useEffect, useMemo, useRef } from "react";
import { Pause, Play, SkipBack, SkipForward, Volume2 } from "lucide-react";
import type { Shot } from "@komaslate/shared";
import { formatShotCode, formatTimecode, mediaUrl } from "../lib/timecode";
import { useStudioStore } from "../stores/studioStore";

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
      className="h-14 shrink-0 border-t border-hairline bg-surface px-4 flex items-center gap-4 select-none"
    >
      {/* Transport Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => stepShot(-1)}
          disabled={orderedShots.length === 0}
          className="h-8 w-8 rounded border border-hairline bg-sunken text-muted hover:text-ink disabled:opacity-40 inline-flex items-center justify-center transition-colors"
          title="上一镜 (←)"
          aria-label="上一镜"
        >
          <SkipBack className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>

        <button
          type="button"
          onClick={() => toggleAnimaticPlay(orderedShots[0]?.id ?? null)}
          disabled={orderedShots.length === 0}
          className="h-8 px-3 rounded bg-amber text-amber-ink hover:opacity-90 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5 transition-opacity"
          title="预演播放 / 暂停 (Space)"
        >
          {animatic.playing ? (
            <Pause className="w-3.5 h-3.5" strokeWidth={2} />
          ) : (
            <Play className="w-3.5 h-3.5" strokeWidth={2} />
          )}
          <span className="hidden sm:inline">{animatic.playing ? "暂停" : "预演"}</span>
        </button>

        <button
          type="button"
          onClick={() => stepShot(1)}
          disabled={orderedShots.length === 0}
          className="h-8 w-8 rounded border border-hairline bg-sunken text-muted hover:text-ink disabled:opacity-40 inline-flex items-center justify-center transition-colors"
          title="下一镜 (→)"
          aria-label="下一镜"
        >
          <SkipForward className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
      </div>

      {/* Scrub Bar + Subtitle Overlay */}
      <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            {currentShot ? (
              <>
                <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded bg-sunken border border-hairline text-amber shrink-0">
                  {formatShotCode(currentShot.shotNumber)}
                </span>
                {currentShot.audioPath ? (
                  <Volume2 className="w-3.5 h-3.5 text-info shrink-0" strokeWidth={1.5} />
                ) : null}
                <span className="truncate text-ink">
                  {currentShot.dialogue || currentShot.sceneDescription || currentShot.title}
                </span>
              </>
            ) : (
              <span className="text-muted">按 Space 开始接触印相表动态预演</span>
            )}
          </div>

          <span className="font-mono tabular-nums text-[11px] text-muted shrink-0">
            {formatTimecode(globalElapsedSec)} / {formatTimecode(timeline.totalDuration)}
          </span>
        </div>

        <input
          type="range"
          aria-label="预演进度"
          min={0}
          max={Math.max(0.5, timeline.totalDuration)}
          step={0.1}
          value={globalElapsedSec}
          onChange={(e) => handleScrub(Number(e.target.value))}
          disabled={orderedShots.length === 0}
          className="w-full h-1.5 accent-[var(--ks-amber)] cursor-pointer"
        />
      </div>
    </footer>
  );
}
