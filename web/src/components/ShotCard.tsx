import type { DragEvent } from "react";
import {
  Film,
  GitCompare,
  ImagePlus,
  Loader2,
  Lock,
  LockOpen,
  Sparkles,
  Volume2,
} from "lucide-react";
import type { AspectRatio, Character, Shot } from "@komaslate/shared";
import {
  aspectRatioCss,
  formatDuration,
  formatShotCode,
  isDryRunAsset,
  mediaUrl,
} from "../lib/timecode";

interface ShotCardProps {
  shot: Shot;
  aspectRatio: AspectRatio;
  characters: Character[];
  compact: boolean; // true when densityCols >= 5
  selected: boolean;
  isAnimaticActive: boolean;
  onSelect: () => void;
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
  onRetakeKeyframe,
  onGenerateVideo,
  onToggleLock,
  onOpenCompare,
  onDragStart,
  onDragOver,
  onDrop,
}: ShotCardProps) {
  const thumbSrc = mediaUrl(shot.thumbPath ?? shot.imagePath);
  const isDryRun = isDryRunAsset(shot.imagePath) || isDryRunAsset(shot.videoPath);
  const boundCharacters = characters.filter((c) => shot.characterIds.includes(c.id));
  const isGenerating = shot.status === "generating";

  const borderClass = isAnimaticActive
    ? "border-amber ring-2 ring-amber/40"
    : shot.locked
      ? "border-amber"
      : selected
        ? "border-info"
        : "border-hairline hover:border-muted";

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
      className={`group relative flex flex-col rounded-md border bg-surface overflow-hidden cursor-pointer transition-colors ${borderClass}`}
    >
      {/* Artwork Stage (>= 65% visual dominance, NEVER hidden even in 5-6 col zoom) */}
      <div
        className="relative w-full bg-sunken overflow-hidden shrink-0"
        style={{ aspectRatio: aspectRatioCss(aspectRatio) }}
      >
        {thumbSrc ? (
          <img
            src={thumbSrc}
            alt={shot.title || formatShotCode(shot.shotNumber)}
            loading="lazy"
            className="w-full h-full object-cover select-none"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-muted">
            <ImagePlus className="w-5 h-5 opacity-60" strokeWidth={1.5} />
            <span className="text-[11px] font-mono">待生成首帧</span>
          </div>
        )}

        {/* Top-left: Shot code + duration */}
        <div className="absolute top-2 left-2 flex items-center gap-1">
          <span className="px-1.5 py-0.5 rounded bg-ground/85 border border-hairline font-mono tabular-nums text-[11px] font-medium text-ink">
            {formatShotCode(shot.shotNumber)}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-ground/85 border border-hairline font-mono tabular-nums text-[11px] text-muted">
            {formatDuration(shot.durationSec)}
          </span>
        </div>

        {/* Top-right: Status / Dry-Run / Video / Lock / Stale */}
        <div className="absolute top-2 right-2 flex items-center gap-1">
          {shot.stale ? (
            <span
              className="w-2.5 h-2.5 rounded-full bg-amber border border-ground"
              title="关联角色已更新，建议重绘"
            />
          ) : null}

          {isDryRun ? (
            <span className="px-1.5 py-0.5 rounded bg-ground/85 border border-hairline font-mono text-[10px] text-amber">
              [DRY-RUN]
            </span>
          ) : null}

          {shot.videoPath ? (
            <span
              className="p-1 rounded bg-ground/85 border border-hairline text-success"
              title="动态视频已就绪"
            >
              <Film className="w-3 h-3" strokeWidth={1.5} />
            </span>
          ) : null}

          {shot.audioPath ? (
            <span
              className="p-1 rounded bg-ground/85 border border-hairline text-info"
              title="配音已就绪"
            >
              <Volume2 className="w-3 h-3" strokeWidth={1.5} />
            </span>
          ) : null}

          {shot.locked ? (
            <span
              className="p-1 rounded bg-amber text-amber-ink"
              title="已锁镜"
              aria-label="已锁镜"
            >
              <Lock className="w-3 h-3" strokeWidth={1.75} />
            </span>
          ) : null}
        </div>

        {/* Generating indicator */}
        {isGenerating ? (
          <div className="absolute inset-0 bg-ground/60 flex items-center justify-center">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface border border-hairline text-xs text-info">
              <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
              <span>生成中</span>
            </div>
          </div>
        ) : null}

        {/* Hover Quick-Action Bar */}
        <div
          className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between gap-1 rounded bg-ground/90 border border-hairline p-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onRetakeKeyframe}
            className="flex-1 h-7 px-1.5 rounded text-[11px] font-medium text-ink hover:bg-sunken inline-flex items-center justify-center gap-1 transition-colors"
            title="重绘首帧 (R)"
          >
            <Sparkles className="w-3 h-3 text-amber" strokeWidth={1.5} />
            {!compact ? <span>重绘首帧</span> : null}
          </button>

          <button
            type="button"
            onClick={onGenerateVideo}
            className="flex-1 h-7 px-1.5 rounded text-[11px] font-medium text-ink hover:bg-sunken inline-flex items-center justify-center gap-1 transition-colors"
            title="转视频"
          >
            <Film className="w-3 h-3 text-info" strokeWidth={1.5} />
            {!compact ? <span>转视频</span> : null}
          </button>

          <button
            type="button"
            onClick={onToggleLock}
            className={`h-7 px-2 rounded text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors ${
              shot.locked
                ? "text-amber hover:bg-sunken"
                : "text-muted hover:text-ink hover:bg-sunken"
            }`}
            title={shot.locked ? "解锁镜头 (L)" : "锁镜 (L)"}
          >
            {shot.locked ? (
              <Lock className="w-3 h-3" strokeWidth={1.5} />
            ) : (
              <LockOpen className="w-3 h-3" strokeWidth={1.5} />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenCompare}
            className="h-7 px-2 rounded text-[11px] font-medium text-muted hover:text-ink hover:bg-sunken inline-flex items-center justify-center transition-colors"
            title="版本对比"
          >
            <GitCompare className="w-3 h-3" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* Metadata Strip — smoothly hidden at 5-6 col density while keeping thumbnail intact */}
      {!compact ? (
        <div className="p-2.5 flex flex-col gap-1.5 flex-1">
          {boundCharacters.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1">
              {boundCharacters.slice(0, 3).map((char) => (
                <span
                  key={char.id}
                  className="px-1.5 py-0.5 rounded bg-sunken border border-hairline text-[10px] text-muted truncate max-w-[90px]"
                >
                  {char.name}
                </span>
              ))}
              {boundCharacters.length > 3 ? (
                <span className="text-[10px] font-mono text-muted">
                  +{boundCharacters.length - 3}
                </span>
              ) : null}
            </div>
          ) : null}

          <p className="text-xs text-ink leading-snug line-clamp-2">
            {shot.sceneDescription || shot.title || "暂无画面描述"}
          </p>

          {shot.dialogue ? (
            <p className="text-[11px] text-muted leading-snug line-clamp-1">
              “{shot.dialogue}”
            </p>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
