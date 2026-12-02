import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  Crosshair,
  FilmStrip,
  Image,
  LockSimple,
  Plus,
  SpeakerHigh,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import type { Shot } from "@komaslate/shared";
import { formatDuration, formatShotCode, mediaUrl } from "../lib/timecode";
import { useStudioStore } from "../stores/studioStore";
import { Button, SimpleTooltip } from "./ui";

type ShotFilter = "all" | "locked" | "pending" | "video";

const FILTER_OPTIONS: { id: ShotFilter; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "locked", label: "已锁镜" },
  { id: "pending", label: "待出图" },
  { id: "video", label: "有视频" },
];

interface FilmstripTrackProps {
  shots: Shot[];
  onAddShot: () => void;
  onReorderShots: (shotIds: string[]) => void;
}

export function FilmstripTrack({
  shots,
  onAddShot,
  onReorderShots,
}: FilmstripTrackProps) {
  const selectedShotId = useStudioStore((s) => s.selectedShotId);
  const selectShot = useStudioStore((s) => s.selectShot);
  const animatic = useStudioStore((s) => s.animatic);
  const setAnimatic = useStudioStore((s) => s.setAnimatic);
  const directorGuides = useStudioStore((s) => s.directorGuides);
  const toggleDirectorGuides = useStudioStore((s) => s.toggleDirectorGuides);
  const filmStockMode = useStudioStore((s) => s.filmStockMode);

  const [filter, setFilter] = useState<ShotFilter>("all");
  const [draggedShotId, setDraggedShotId] = useState<string | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);

  const sortedShots = useMemo(
    () => [...shots].sort((a, b) => a.sortOrder - b.sortOrder),
    [shots],
  );

  const filteredShots = useMemo(() => {
    switch (filter) {
      case "locked":
        return sortedShots.filter((s) => s.locked);
      case "pending":
        return sortedShots.filter((s) => !s.imagePath);
      case "video":
        return sortedShots.filter((s) => Boolean(s.videoPath));
      case "all":
      default:
        return sortedShots;
    }
  }, [sortedShots, filter]);

  const activeShotId = animatic.playing
    ? (animatic.currentShotId ?? selectedShotId ?? sortedShots[0]?.id ?? null)
    : (selectedShotId ?? animatic.currentShotId ?? sortedShots[0]?.id ?? null);

  const completionPct = useMemo(() => {
    if (sortedShots.length === 0) return 0;
    const keyframedCount = sortedShots.filter((s) => Boolean(s.imagePath)).length;
    const lockedCount = sortedShots.filter((s) => s.locked).length;
    return Math.min(
      100,
      Math.round(((keyframedCount + lockedCount) / (sortedShots.length * 2)) * 100),
    );
  }, [sortedShots]);

  useEffect(() => {
    if (!activeShotId || !stripRef.current) return;
    const el = stripRef.current.querySelector(`[data-filmstrip-shot-id="${activeShotId}"]`);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
    }
  }, [activeShotId]);

  const handleSelectFrame = (shot: Shot) => {
    selectShot(shot.id, false);
    setAnimatic({ currentShotId: shot.id, elapsedInShotSec: 0 });
  };

  const handleDragStart = (shotId: string) => (e: DragEvent<HTMLElement>) => {
    setDraggedShotId(shotId);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", shotId);
  };

  const handleDragOver = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleDrop = (targetShotId: string) => (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    const sourceId = draggedShotId || e.dataTransfer.getData("text/plain");
    setDraggedShotId(null);
    if (!sourceId || sourceId === targetShotId) return;

    const currentIds = sortedShots.map((s) => s.id);
    const fromIdx = currentIds.indexOf(sourceId);
    const toIdx = currentIds.indexOf(targetShotId);
    if (fromIdx === -1 || toIdx === -1) return;

    const nextIds = [...currentIds];
    const [moved] = nextIds.splice(fromIdx, 1);
    nextIds.splice(toIdx, 0, moved);
    onReorderShots(nextIds);
  };

  return (
    <section
      aria-label="胶片时间线轨道"
      className="h-[156px] shrink-0 border-t border-hairline bg-surface/60 flex flex-col select-none"
    >
      {/* Strip Header (32px / h-8) */}
      <div className="relative h-8 shrink-0 px-4 flex items-center justify-between border-b border-hairline">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="inline-flex items-center gap-1 rounded-md border border-hairline bg-sunken p-0.5"
            role="group"
            aria-label="胶片轨筛选"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id;
              return (
                <Button
                  key={opt.id}
                  type="button"
                  variant={active ? "secondary" : "ghost"}
                  size="sm"
                  aria-pressed={active}
                  onClick={() => setFilter(opt.id)}
                  className={
                    active
                      ? "h-5 px-2 text-xs text-ink"
                      : "h-5 px-2 text-xs text-muted hover:text-ink"
                  }
                >
                  {opt.label}
                </Button>
              );
            })}
          </div>

          <span className="hidden sm:inline font-mono text-xs text-muted tabular-nums">
            {sortedShots.length} 镜
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <SimpleTooltip content="导演构图线 (Shift+G)">
            <Button
              variant={directorGuides ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={directorGuides}
              onClick={() => {
                const next = !directorGuides;
                toggleDirectorGuides();
                toast.success(
                  next ? "已开启导演安全框与 2.39:1 构图线" : "已关闭导演构图线",
                );
              }}
              className={
                directorGuides
                  ? "h-6 px-2 bg-amber-soft text-amber hover:bg-amber-soft hover:text-amber"
                  : "h-6 px-2 text-muted hover:text-ink"
              }
            >
              <Crosshair className="size-3.5" />
              <span className="hidden md:inline">构图线</span>
            </Button>
          </SimpleTooltip>

          <Button
            variant="outline"
            size="sm"
            onClick={onAddShot}
            className="h-6 px-2 text-xs"
          >
            <Plus className="size-3.5" />
            <span>新增镜头</span>
          </Button>
        </div>

        {/* 1px Quiet Production Progress Hairline */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-transparent overflow-hidden"
        >
          <div
            className="h-full bg-amber/75 transition-[width] duration-300 ease-craft"
            style={{ width: `${completionPct}%` }}
          />
        </div>
      </div>

      {/* Horizontal Scrollable 35mm Filmstrip */}
      <div
        ref={stripRef}
        className="flex-1 min-h-0 flex items-center gap-3 px-4 py-1.5 overflow-x-auto"
      >
        {sortedShots.length > 0 && filteredShots.length === 0 ? (
          <div className="flex items-center gap-3 text-xs text-muted px-2">
            <span>当前筛选下暂无镜头</span>
            <Button variant="outline" size="sm" onClick={() => setFilter("all")}>
              查看全部
            </Button>
          </div>
        ) : null}

        {filteredShots.map((shot) => {
          const thumbSrc = mediaUrl(shot.thumbPath ?? shot.imagePath);
          const isActive = shot.id === activeShotId;
          const borderClass = isActive
            ? "border-[var(--ks-ink)]/85 ring-1 ring-[var(--ks-ink)]/30"
            : shot.locked
              ? "border-amber/60 hover:border-amber"
              : "border-hairline hover:border-border-strong";

          return (
            <article
              key={shot.id}
              data-filmstrip-shot-id={shot.id}
              draggable
              tabIndex={0}
              onDragStart={handleDragStart(shot.id)}
              onDragOver={handleDragOver}
              onDrop={handleDrop(shot.id)}
              onClick={() => handleSelectFrame(shot)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleSelectFrame(shot);
                }
              }}
              className="w-[164px] shrink-0 flex flex-col gap-1.5 cursor-pointer group focus-visible:outline-none"
            >
              <div
                className={`relative w-full aspect-video rounded-md border overflow-hidden bg-sunken transition-colors duration-150 ease-craft group-focus-visible:ring-2 group-focus-visible:ring-[var(--accent-a8)] ${borderClass}`}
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
                  <div className="w-full h-full flex items-center justify-center text-muted">
                    <Image className="size-4 opacity-50" weight="duotone" />
                  </div>
                )}

                {/* Soft bottom scrim with quiet mono shot code */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-black/75 via-black/30 to-transparent flex items-end justify-between px-2 pb-1">
                  <span className="font-mono text-xs font-medium text-white/95 tabular-nums">
                    {formatShotCode(shot.shotNumber)}
                  </span>
                </div>

                {/* Top-right Minimal Lock / Media Indicators */}
                <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                  {shot.videoPath ? (
                    <span className="inline-flex h-4 items-center rounded-sm bg-black/55 backdrop-blur-sm px-1 text-white/85">
                      <FilmStrip className="size-3" />
                    </span>
                  ) : null}
                  {shot.audioPath ? (
                    <span className="inline-flex h-4 items-center rounded-sm bg-black/55 backdrop-blur-sm px-1 text-white/85">
                      <SpeakerHigh className="size-3" />
                    </span>
                  ) : null}
                  {shot.locked ? (
                    <span
                      aria-label="已锁镜"
                      className="inline-flex h-4 items-center rounded-sm bg-amber px-1 text-amber-ink shadow-specular"
                    >
                      <LockSimple className="size-3" weight="fill" />
                    </span>
                  ) : null}
                </div>

                {shot.status === "generating" ? (
                  <div className="absolute inset-0 bg-black/55 backdrop-blur-xs flex items-center justify-center">
                    <Crosshair className="size-4 text-amber animate-spin" />
                  </div>
                ) : null}
              </div>

              <div className="flex items-baseline justify-between gap-2 px-0.5">
                <span
                  className={`truncate text-xs leading-4 ${
                    isActive ? "font-medium text-ink" : "text-muted group-hover:text-ink"
                  }`}
                >
                  {shot.title || shot.sceneDescription || "未命名镜头"}
                </span>
                <span className="font-mono text-xs text-subtle tabular-nums shrink-0">
                  {formatDuration(shot.durationSec)}
                </span>
              </div>
            </article>
          );
        })}

        {/* Trailing "+ 新增镜头" Frame Card */}
        <div className="w-[164px] shrink-0 flex flex-col gap-1">
          <Button
            variant="outline"
            size="sm"
            onClick={onAddShot}
            className="w-full h-auto aspect-video rounded-sm border-dashed border-hairline bg-sunken/50 hover:bg-surface-hover hover:border-amber/60 text-muted hover:text-ink flex flex-col items-center justify-center gap-1"
            aria-label="新增镜头"
          >
            <Plus className="size-4" />
            <span className="text-xs">新增镜头</span>
          </Button>
          <span className="text-xs leading-4 text-transparent select-none" aria-hidden="true">
            新增
          </span>
        </div>
      </div>
    </section>
  );
}
