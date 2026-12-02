import { useMemo, useState, type DragEvent } from "react";
import { ArrowsDownUp, Crosshair, FilmSlate, Plus, SlidersHorizontal } from "@phosphor-icons/react";
import { toast } from "sonner";
import type { AspectRatio, Character, Shot } from "@komaslate/shared";
import { formatTimecode } from "../lib/timecode";
import { useStudioStore, type DensityCols } from "../stores/studioStore";
import { Button, EmptyState, SimpleTooltip, Slider } from "./ui";
import { ShotCard } from "./ShotCard";

type ShotFilter = "all" | "locked" | "pending" | "video";

const FILTER_OPTIONS: { id: ShotFilter; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "locked", label: "已锁镜" },
  { id: "pending", label: "待出图" },
  { id: "video", label: "有视频" },
];

interface ContactSheetProps {
  aspectRatio: AspectRatio;
  shots: Shot[];
  characters: Character[];
  onAddShot: () => void;
  onReorderShots: (shotIds: string[]) => void;
  onRetakeKeyframe: (shot: Shot) => void;
  onGenerateVideo: (shot: Shot) => void;
  onToggleLock: (shot: Shot) => void;
  onOpenTheater?: (shot: Shot) => void;
}

const GRID_CLASS_BY_DENSITY: Record<DensityCols, string> = {
  3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
  4: "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4",
  5: "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5",
  6: "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6",
};

export function ContactSheet({
  aspectRatio,
  shots,
  characters,
  onAddShot,
  onReorderShots,
  onRetakeKeyframe,
  onGenerateVideo,
  onToggleLock,
  onOpenTheater,
}: ContactSheetProps) {
  const densityCols = useStudioStore((s) => s.densityCols);
  const setDensityCols = useStudioStore((s) => s.setDensityCols);
  const selectedShotId = useStudioStore((s) => s.selectedShotId);
  const selectShot = useStudioStore((s) => s.selectShot);
  const openDrawer = useStudioStore((s) => s.openDrawer);
  const setInspectorTab = useStudioStore((s) => s.setInspectorTab);
  const inspectorDocked = useStudioStore((s) => s.inspectorDocked);
  const setStudioView = useStudioStore((s) => s.setStudioView);
  const animaticShotId = useStudioStore((s) => s.animatic.currentShotId);
  const animaticPlaying = useStudioStore((s) => s.animatic.playing);
  const directorGuides = useStudioStore((s) => s.directorGuides);
  const toggleDirectorGuides = useStudioStore((s) => s.toggleDirectorGuides);

  const shouldOpenSheetInspector = () => {
    if (!inspectorDocked) return true;
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      return !window.matchMedia("(min-width: 1024px)").matches;
    }
    return false;
  };

  const [draggedShotId, setDraggedShotId] = useState<string | null>(null);
  const [filter, setFilter] = useState<ShotFilter>("all");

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

  const totalDurationSec = sortedShots.reduce((acc, s) => acc + (s.durationSec || 0), 0);
  const compact = densityCols >= 5;
  const completionPct = useMemo(() => {
    if (sortedShots.length === 0) return 0;
    const keyframedCount = sortedShots.filter((s) => Boolean(s.imagePath)).length;
    const lockedCount = sortedShots.filter((s) => s.locked).length;
    return Math.min(100, Math.round(((keyframedCount + lockedCount) / (sortedShots.length * 2)) * 100));
  }, [sortedShots]);

  const handleDragStart = (shotId: string) => (e: DragEvent<HTMLDivElement>) => {
    setDraggedShotId(shotId);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", shotId);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleDrop = (targetShotId: string) => (e: DragEvent<HTMLDivElement>) => {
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

  const handleSortByShotNumber = () => {
    const byNumber = [...sortedShots]
      .sort((a, b) => a.shotNumber - b.shotNumber)
      .map((s) => s.id);
    onReorderShots(byNumber);
  };

  return (
    <section
      aria-label="分镜台"
      className="flex-1 min-h-0 flex flex-col bg-ground"
    >
      {/* Quiet Sub-Toolbar (44px / h-11) */}
      <div className="relative h-11 shrink-0 px-5 border-b border-hairline bg-ground flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* Segmented Smart Filter Pills */}
          <div
            className="inline-flex items-center gap-1 rounded-md border border-hairline bg-sunken p-0.5"
            role="group"
            aria-label="镜头筛选"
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
                      ? "h-6 px-2.5 text-xs text-ink"
                      : "h-6 px-2.5 text-xs text-muted hover:text-ink"
                  }
                >
                  {opt.label}
                </Button>
              );
            })}
          </div>

          <span className="hidden sm:inline font-mono text-xs text-muted tabular-nums shrink-0">
            {sortedShots.length} 镜 · {formatTimecode(totalDurationSec)}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden md:flex items-center gap-2 text-xs text-muted">
            <SlidersHorizontal className="size-3.5" />
            <Slider
              aria-label="网格密度"
              min={3}
              max={6}
              step={1}
              value={[densityCols]}
              onValueChange={([v]) => {
                if (v !== undefined) setDensityCols(v as DensityCols);
              }}
              className="w-20"
            />
            <span className="w-8 text-right font-mono tabular-nums text-muted">
              {densityCols}列
            </span>
          </div>

          <SimpleTooltip content="导演构图线 (Shift+G)">
            <Button
              variant={directorGuides ? "secondary" : "ghost"}
              size="icon-sm"
              aria-pressed={directorGuides}
              onClick={() => {
                const next = !directorGuides;
                toggleDirectorGuides();
                toast.success(next ? "已开启导演安全框与 2.39:1 构图线" : "已关闭导演构图线");
              }}
              className={
                directorGuides
                  ? "bg-amber-soft text-amber hover:bg-amber-soft hover:text-amber"
                  : undefined
              }
              aria-label="导演构图线"
            >
              <Crosshair className="size-3.5" />
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content="按镜号顺序重排">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={handleSortByShotNumber}
              disabled={sortedShots.length < 2}
              aria-label="按序重排"
            >
              <ArrowsDownUp className="size-3.5" />
            </Button>
          </SimpleTooltip>

          <Button variant="outline" size="sm" onClick={onAddShot}>
            <Plus className="size-3.5" />
            <span>新增镜头</span>
          </Button>
        </div>

        {/* 2px Production Progress Micro-Bar */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-transparent overflow-hidden"
        >
          <div
            className="h-full bg-amber transition-all duration-300 ease-craft"
            style={{ width: `${completionPct}%` }}
          />
        </div>
      </div>

      {/* Adaptive Grid (p-5 / 20px, pb-24 clearance for floating Animatic dock) */}
      <div className="flex-1 min-h-0 overflow-y-auto p-5 pb-24">
        {sortedShots.length === 0 ? (
          <EmptyState
            className="h-full min-h-[320px]"
            icon={<FilmSlate className="size-5" weight="duotone" />}
            title="分镜台还是空的"
            description="点击右上角「批量生成 → 生成分镜计划」，或手动新增第一个镜头。"
            action={
              <Button variant="primary" size="md" onClick={onAddShot}>
                <Plus className="size-4" />
                <span>新增镜头</span>
              </Button>
            }
          />
        ) : filteredShots.length === 0 ? (
          <EmptyState
            className="h-full min-h-[280px]"
            icon={<FilmSlate className="size-5" weight="duotone" />}
            title="当前筛选下暂无镜头"
            description="切换其他筛选条件或查看全部镜头。"
            action={
              <Button variant="outline" size="sm" onClick={() => setFilter("all")}>
                查看全部镜头
              </Button>
            }
          />
        ) : (
          <div
            className={`grid ${compact ? "gap-3" : "gap-4"} ${GRID_CLASS_BY_DENSITY[densityCols]}`}
          >
            {filteredShots.map((shot) => (
              <ShotCard
                key={shot.id}
                shot={shot}
                aspectRatio={aspectRatio}
                characters={characters}
                compact={compact}
                selected={selectedShotId === shot.id}
                isAnimaticActive={
                  animaticShotId === shot.id && (animaticPlaying || selectedShotId === shot.id)
                }
                onSelect={() => {
                  const openSheet = shouldOpenSheetInspector();
                  selectShot(shot.id, openSheet);
                  if (openSheet) openDrawer("inspector", "edit");
                }}
                onDoubleClick={() => {
                  selectShot(shot.id, false);
                  setStudioView("monitor");
                }}
                onOpenTheater={onOpenTheater ? () => onOpenTheater(shot) : undefined}
                onRetakeKeyframe={() => onRetakeKeyframe(shot)}
                onGenerateVideo={() => onGenerateVideo(shot)}
                onToggleLock={() => onToggleLock(shot)}
                onOpenCompare={() => {
                  const openSheet = shouldOpenSheetInspector();
                  selectShot(shot.id, openSheet);
                  setInspectorTab("versions");
                  if (openSheet) openDrawer("inspector", "versions");
                }}
                onDragStart={handleDragStart(shot.id)}
                onDragOver={handleDragOver}
                onDrop={handleDrop(shot.id)}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
