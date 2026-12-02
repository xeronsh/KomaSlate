import type { DragEvent } from "react";
import {
  ArrowsLeftRight,
  CornersOut,
  Crosshair,
  FilmStrip,
  Image,
  LockSimple,
  LockSimpleOpen,
  Sparkle,
  SpeakerHigh,
} from "@phosphor-icons/react";
import type { AspectRatio, Character, Shot } from "@komaslate/shared";
import {
  aspectRatioCss,
  formatDuration,
  formatShotCode,
  isDryRunAsset,
  mediaUrl,
} from "../lib/timecode";
import { useStudioStore } from "../stores/studioStore";
import { Badge, Button, SimpleTooltip, Skeleton } from "./ui";

/** Non-interactive ARRI/Cinema safe-area viewfinder overlay (2.39:1 scope hairlines, 85% action-safe, crosshair, 24P telemetry). */
export function DirectorGuidesOverlay() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* 2.39:1 Scope letterbox hairlines */}
      <div className="absolute inset-x-0 top-[12.8%] border-t border-white/25" />
      <div className="absolute inset-x-0 bottom-[12.8%] border-t border-white/25" />

      {/* 85% Action-Safe dashed frame */}
      <div className="absolute inset-[7.5%] rounded-sm border border-dashed border-white/25" />

      {/* Center optical crosshair */}
      <span className="absolute left-1/2 top-1/2 h-px w-3 -translate-x-1/2 -translate-y-1/2 bg-white/40" />
      <span className="absolute left-1/2 top-1/2 h-3 w-px -translate-x-1/2 -translate-y-1/2 bg-white/40" />

      {/* 24P corner telemetry */}
      <span className="absolute bottom-1.5 right-2 font-mono text-xs font-medium text-white/60 tabular-nums">
        24P
      </span>
    </div>
  );
}

interface ShotCardProps {
  shot: Shot;
  aspectRatio: AspectRatio;
  characters: Character[];
  compact: boolean; // true when densityCols >= 5
  selected: boolean;
  isAnimaticActive: boolean;
  onSelect: () => void;
  onDoubleClick?: () => void;
  onOpenTheater?: () => void;
  onRetakeKeyframe: () => void;
  onGenerateVideo: () => void;
  onToggleLock: () => void;
  onOpenCompare: () => void;
  onDragStart?: (e: DragEvent<HTMLDivElement>) => void;
  onDragOver?: (e: DragEvent<HTMLDivElement>) => void;
  onDrop?: (e: DragEvent<HTMLDivElement>) => void;
}

export function ShotCard({
  shot,
  aspectRatio,
  characters,
  compact,
  selected,
  isAnimaticActive,
  onSelect,
  onDoubleClick,
  onOpenTheater,
  onRetakeKeyframe,
  onGenerateVideo,
  onToggleLock,
  onOpenCompare,
  onDragStart,
  onDragOver,
  onDrop,
}: ShotCardProps) {
  const directorGuides = useStudioStore((s) => s.directorGuides);
  const filmStockMode = useStudioStore((s) => s.filmStockMode);
  const thumbSrc = mediaUrl(shot.thumbPath ?? shot.imagePath);
  const isDryRun = isDryRunAsset(shot.imagePath) || isDryRunAsset(shot.videoPath);
  const boundCharacters = characters.filter((c) => shot.characterIds.includes(c.id));
  const isGenerating = shot.status === "generating";
  const showCornerTicks = selected || shot.locked || isAnimaticActive;

  const borderClass =
    shot.locked || isAnimaticActive
      ? "border-amber ring-1 ring-[var(--accent-a7)]"
      : selected
        ? "border-border-strong"
        : "border-hairline hover:border-border-strong";

  return (
    <article
      data-shot-id={shot.id}
      data-locked={shot.locked ? "true" : "false"}
      data-compact={compact ? "true" : "false"}
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onClick={onSelect}
      onDoubleClick={() => (onDoubleClick ? onDoubleClick() : onOpenTheater?.())}
      className={`group relative flex flex-col rounded-md border bg-surface shadow-specular overflow-hidden cursor-pointer transition-colors duration-150 ease-craft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-a8)] focus-visible:ring-offset-1 focus-visible:ring-offset-ground ${borderClass}`}
    >
      {/* Artwork Stage (>= 68% visual dominance, NEVER hidden even in 5-6 col zoom) */}
      <div
        className="relative w-full bg-sunken overflow-hidden shrink-0"
        style={{ aspectRatio: aspectRatioCss(aspectRatio) }}
      >
        {thumbSrc ? (
          <img
            src={thumbSrc}
            alt={shot.title || formatShotCode(shot.shotNumber)}
            loading="lazy"
            className={`w-full h-full object-cover select-none ${
              filmStockMode ? "ks-film-stock" : ""
            }`}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-muted">
            <Image className="size-5 opacity-50" weight="duotone" />
            <span className="text-xs font-mono">待生成首帧</span>
          </div>
        )}

        {/* ARRI / Cinema Safe-Area Guides */}
        {directorGuides ? <DirectorGuidesOverlay /> : null}

        {/* Viewfinder corner L-ticks (8px thin amber brackets) */}
        {showCornerTicks ? (
          <div aria-hidden="true" className="pointer-events-none absolute inset-1.5">
            <span className="absolute top-0 left-0 size-2 border-t border-l border-amber" />
            <span className="absolute top-0 right-0 size-2 border-t border-r border-amber" />
            <span className="absolute bottom-0 left-0 size-2 border-b border-l border-amber" />
            <span className="absolute bottom-0 right-0 size-2 border-b border-r border-amber" />
          </div>
        ) : null}

        {/* Top-left: Single compact glass badge (S01 · 4.0s) */}
        <div className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-sm border border-white/15 bg-black/70 backdrop-blur-md px-1.5 py-0.5 font-mono text-xs font-medium text-white tabular-nums">
          <span>{formatShotCode(shot.shotNumber)}</span>
          <span className="text-white/45" aria-hidden="true">
            ·
          </span>
          <span className="text-white/80">{formatDuration(shot.durationSec)}</span>
        </div>

        {/* Top-right: Subtle lock / video / audio / stale indicators */}
        <div className="absolute top-2 right-2 flex items-center gap-1">
          {shot.stale ? (
            <SimpleTooltip content="关联角色已更新，建议重绘">
              <span className="size-2.5 rounded-full bg-amber border border-black/60" />
            </SimpleTooltip>
          ) : null}

          {shot.videoPath ? (
            <SimpleTooltip content="动态视频已就绪">
              <span className="inline-flex h-5 items-center rounded-sm border border-white/15 bg-black/70 backdrop-blur-md px-1 text-emerald-400">
                <FilmStrip className="size-3.5" />
              </span>
            </SimpleTooltip>
          ) : null}

          {shot.audioPath ? (
            <SimpleTooltip content="配音已就绪">
              <span className="inline-flex h-5 items-center rounded-sm border border-white/15 bg-black/70 backdrop-blur-md px-1 text-sky-400">
                <SpeakerHigh className="size-3.5" />
              </span>
            </SimpleTooltip>
          ) : null}

          {shot.locked ? (
            <SimpleTooltip content="已锁镜">
              <span
                aria-label="已锁镜"
                className="inline-flex h-5 items-center rounded-sm bg-amber px-1 text-amber-ink shadow-specular"
              >
                <LockSimple className="size-3.5" weight="fill" />
              </span>
            </SimpleTooltip>
          ) : null}
        </div>

        {/* Darkroom Exposure Shimmer */}
        {isGenerating ? (
          <div className="absolute inset-0 bg-black/55 backdrop-blur-sm flex items-center justify-center">
            <Skeleton className="absolute inset-0 rounded-none bg-sunken/40" />
            <Badge
              variant="amber"
              className="relative bg-surface-elevated/95 px-2.5 py-1 gap-1.5 shadow-dock"
            >
              <Crosshair className="size-3.5 animate-spin" />
              <span>显影生成中…</span>
            </Badge>
          </div>
        ) : null}

        {/* High-Contrast Frosted Glass Hover Dock */}
        <div
          className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-0.5 bg-black/75 backdrop-blur-md border border-white/15 rounded-full p-1 shadow-dock opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150 ease-craft"
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <SimpleTooltip content="重绘首帧 (R)">
            <Button
              variant="glass"
              size="icon-sm"
              onClick={onRetakeKeyframe}
              className="rounded-full border-transparent bg-transparent shadow-none hover:bg-white/15"
              aria-label="重绘首帧"
            >
              <Sparkle className="size-3.5" />
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content="生成视频">
            <Button
              variant="glass"
              size="icon-sm"
              onClick={onGenerateVideo}
              className="rounded-full border-transparent bg-transparent shadow-none hover:bg-white/15"
              aria-label="转视频"
            >
              <FilmStrip className="size-3.5" />
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content={shot.locked ? "解锁镜头 (L)" : "锁镜 (L)"}>
            <Button
              variant="glass"
              size="icon-sm"
              onClick={onToggleLock}
              className={`rounded-full border-transparent bg-transparent shadow-none hover:bg-white/15 ${
                shot.locked ? "text-amber" : ""
              }`}
              aria-label={shot.locked ? "解锁镜头" : "锁镜"}
            >
              {shot.locked ? (
                <LockSimple className="size-3.5" weight="fill" />
              ) : (
                <LockSimpleOpen className="size-3.5" />
              )}
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content="版本对比">
            <Button
              variant="glass"
              size="icon-sm"
              onClick={onOpenCompare}
              className="rounded-full border-transparent bg-transparent shadow-none hover:bg-white/15"
              aria-label="版本对比"
            >
              <ArrowsLeftRight className="size-3.5" />
            </Button>
          </SimpleTooltip>

          {onOpenTheater ? (
            <SimpleTooltip content="影院预演">
              <Button
                variant="glass"
                size="icon-sm"
                onClick={onOpenTheater}
                className="rounded-full border-transparent bg-transparent shadow-none hover:bg-white/15"
                aria-label="影院预演"
              >
                <CornersOut className="size-3.5" />
              </Button>
            </SimpleTooltip>
          ) : null}
        </div>
      </div>

      {/* Editorial Card Body — hidden at 5-6 col density while keeping thumbnail intact */}
      {!compact ? (
        <div className="p-3.5 flex flex-col gap-1.5 flex-1">
          <p className="text-sm text-ink leading-snug line-clamp-2">
            {shot.sceneDescription || shot.title || "暂无画面描述"}
          </p>

          {shot.dialogue ? (
            <p className="text-xs text-muted leading-snug line-clamp-1">
              “{shot.dialogue}”
            </p>
          ) : null}

          {boundCharacters.length > 0 || isDryRun ? (
            <div className="mt-auto pt-1 flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                {boundCharacters.slice(0, 3).map((char) => (
                  <span
                    key={char.id}
                    className="inline-flex items-center gap-1.5 max-w-[96px] text-xs text-muted"
                  >
                    <span className="size-1.5 rounded-full bg-amber/80 shrink-0" />
                    <span className="truncate">{char.name}</span>
                  </span>
                ))}
                {boundCharacters.length > 3 ? (
                  <span className="font-mono text-xs text-subtle tabular-nums">
                    +{boundCharacters.length - 3}
                  </span>
                ) : null}
              </div>

              {isDryRun ? (
                <span className="font-mono text-xs text-subtle shrink-0">[DRY-RUN]</span>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
