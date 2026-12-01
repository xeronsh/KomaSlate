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
import { Badge, Button, SimpleTooltip } from "./ui";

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
      className={`group relative flex flex-col rounded-md border bg-surface overflow-hidden cursor-pointer transition-colors duration-150 ease-craft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/70 focus-visible:ring-offset-1 focus-visible:ring-offset-ground ${borderClass}`}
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
            <ImagePlus className="size-5 opacity-60" strokeWidth={1.5} />
            <span className="text-xs font-mono">待生成首帧</span>
          </div>
        )}

        {/* Top-left: Shot code + duration */}
        <div className="absolute top-2 left-2 flex items-center gap-1">
          <Badge variant="neutral" className="bg-ground/85 font-mono tabular-nums text-ink">
            {formatShotCode(shot.shotNumber)}
          </Badge>
          <Badge variant="neutral" className="bg-ground/85 font-mono tabular-nums">
            {formatDuration(shot.durationSec)}
          </Badge>
        </div>

        {/* Top-right: Status / Dry-Run / Video / Lock / Stale */}
        <div className="absolute top-2 right-2 flex items-center gap-1">
          {shot.stale ? (
            <SimpleTooltip content="关联角色已更新，建议重绘">
              <span className="size-2.5 rounded-full bg-amber border border-ground" />
            </SimpleTooltip>
          ) : null}

          {isDryRun ? (
            <Badge variant="amber" className="bg-ground/85 font-mono tabular-nums">
              [DRY-RUN]
            </Badge>
          ) : null}

          {shot.videoPath ? (
            <SimpleTooltip content="动态视频已就绪">
              <Badge variant="success" className="bg-ground/85 px-1">
                <Film className="size-3.5" strokeWidth={1.5} />
              </Badge>
            </SimpleTooltip>
          ) : null}

          {shot.audioPath ? (
            <SimpleTooltip content="配音已就绪">
              <Badge variant="info" className="bg-ground/85 px-1">
                <Volume2 className="size-3.5" strokeWidth={1.5} />
              </Badge>
            </SimpleTooltip>
          ) : null}

          {shot.locked ? (
            <SimpleTooltip content="已锁镜">
              <Badge
                variant="amber"
                aria-label="已锁镜"
                className="bg-amber text-amber-ink border-amber px-1"
              >
                <Lock className="size-3.5" strokeWidth={1.5} />
              </Badge>
            </SimpleTooltip>
          ) : null}
        </div>

        {/* Generating indicator */}
        {isGenerating ? (
          <div className="absolute inset-0 bg-ground/60 flex items-center justify-center">
            <Badge variant="info" className="bg-surface px-2.5 py-1 gap-1.5">
              <Loader2 className="size-3.5 animate-spin" strokeWidth={1.5} />
              <span>生成中</span>
            </Badge>
          </div>
        ) : null}

        {/* Hover Quick-Action Bar: bottom dark scrim */}
        <div
          className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 border-t border-hairline bg-ground/90 px-2 py-1.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150 ease-craft"
          onClick={(e) => e.stopPropagation()}
        >
          <SimpleTooltip content="重绘首帧 (R)">
            <Button
              variant="secondary"
              size={compact ? "icon-sm" : "sm"}
              onClick={onRetakeKeyframe}
              className={compact ? undefined : "flex-1 px-2"}
              aria-label="重绘首帧"
            >
              <Sparkles className="size-3.5 text-amber" strokeWidth={1.5} />
              {!compact ? <span>重绘首帧</span> : null}
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content="转视频">
            <Button
              variant="secondary"
              size={compact ? "icon-sm" : "sm"}
              onClick={onGenerateVideo}
              className={compact ? undefined : "flex-1 px-2"}
              aria-label="转视频"
            >
              <Film className="size-3.5 text-info" strokeWidth={1.5} />
              {!compact ? <span>转视频</span> : null}
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content={shot.locked ? "解锁镜头 (L)" : "锁镜 (L)"}>
            <Button
              variant="secondary"
              size="icon-sm"
              onClick={onToggleLock}
              className={
                shot.locked
                  ? "border-amber/40 bg-amber-soft text-amber hover:bg-amber-soft"
                  : undefined
              }
              aria-label={shot.locked ? "解锁镜头" : "锁镜"}
            >
              {shot.locked ? (
                <Lock className="size-3.5" strokeWidth={1.5} />
              ) : (
                <LockOpen className="size-3.5" strokeWidth={1.5} />
              )}
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content="版本对比">
            <Button
              variant="secondary"
              size="icon-sm"
              onClick={onOpenCompare}
              aria-label="版本对比"
            >
              <GitCompare className="size-3.5" strokeWidth={1.5} />
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      {/* Metadata Strip — smoothly hidden at 5-6 col density while keeping thumbnail intact */}
      {!compact ? (
        <div className="p-3 flex flex-col gap-1.5 flex-1">
          {boundCharacters.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1">
              {boundCharacters.slice(0, 3).map((char) => (
                <Badge key={char.id} variant="neutral" className="max-w-[96px] truncate">
                  {char.name}
                </Badge>
              ))}
              {boundCharacters.length > 3 ? (
                <Badge variant="outline" className="font-mono tabular-nums">
                  +{boundCharacters.length - 3}
                </Badge>
              ) : null}
            </div>
          ) : null}

          <p className="text-xs text-ink leading-snug line-clamp-2">
            {shot.sceneDescription || shot.title || "暂无画面描述"}
          </p>

          {shot.dialogue ? (
            <p className="text-xs text-muted leading-snug line-clamp-1">
              “{shot.dialogue}”
            </p>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
