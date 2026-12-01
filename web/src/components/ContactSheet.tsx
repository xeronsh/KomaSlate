import { useState, type DragEvent } from "react";
import { ArrowUpDown, Film, Plus, SlidersHorizontal } from "lucide-react";
import type { AspectRatio, Character, Shot } from "@komaslate/shared";
import { formatTimecode } from "../lib/timecode";
import { useStudioStore, type DensityCols } from "../stores/studioStore";
import { Badge, Button, EmptyState, SimpleTooltip, Slider } from "./ui";
import { ShotCard } from "./ShotCard";

interface ContactSheetProps {
  aspectRatio: AspectRatio;
  shots: Shot[];
  characters: Character[];
  onAddShot: () => void;
  onReorderShots: (shotIds: string[]) => void;
  onRetakeKeyframe: (shot: Shot) => void;
  onGenerateVideo: (shot: Shot) => void;
  onToggleLock: (shot: Shot) => void;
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
}: ContactSheetProps) {
  const densityCols = useStudioStore((s) => s.densityCols);
  const setDensityCols = useStudioStore((s) => s.setDensityCols);
  const selectedShotId = useStudioStore((s) => s.selectedShotId);
  const selectShot = useStudioStore((s) => s.selectShot);
  const openDrawer = useStudioStore((s) => s.openDrawer);
  const animaticShotId = useStudioStore((s) => s.animatic.currentShotId);
  const animaticPlaying = useStudioStore((s) => s.animatic.playing);

  const [draggedShotId, setDraggedShotId] = useState<string | null>(null);

  const sortedShots = [...shots].sort((a, b) => a.sortOrder - b.sortOrder);
  const totalDurationSec = sortedShots.reduce((acc, s) => acc + (s.durationSec || 0), 0);
  const compact = densityCols >= 5;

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
      {/* Contact Sheet Sub-Toolbar (44px / h-11) */}
      <div className="h-11 shrink-0 px-5 border-b border-hairline bg-surface flex items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Badge variant="neutral" className="font-mono tabular-nums text-ink">
              {sortedShots.length} 镜
            </Badge>
            <Badge variant="outline" className="font-mono tabular-nums">
              {formatTimecode(totalDurationSec)}
            </Badge>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs text-muted">
            <SlidersHorizontal className="size-3.5" strokeWidth={1.5} />
            <span id="density-slider-label">密度</span>
            <Slider
              aria-labelledby="density-slider-label"
              aria-label="网格密度"
              min={3}
              max={6}
              step={1}
              value={[densityCols]}
              onValueChange={([v]) => {
                if (v !== undefined) setDensityCols(v as DensityCols);
              }}
              className="w-24"
            />
            <Badge variant="neutral" className="w-10 justify-center font-mono tabular-nums text-ink">
              {densityCols}列
            </Badge>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <SimpleTooltip content="按镜号顺序重排">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleSortByShotNumber}
              disabled={sortedShots.length < 2}
              aria-label="一键按序重排"
            >
              <ArrowUpDown className="size-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">一键按序重排</span>
            </Button>
          </SimpleTooltip>

          <Button variant="primary" size="sm" onClick={onAddShot}>
            <Plus className="size-3.5" strokeWidth={1.5} />
            <span>新增镜头</span>
          </Button>
        </div>
      </div>

      {/* Adaptive Grid (p-5 / 20px, gap-4 at 3-4 cols, gap-3 at 5-6 cols) */}
      <div className="flex-1 min-h-0 overflow-y-auto p-5">
        {sortedShots.length === 0 ? (
          <EmptyState
            className="h-full min-h-[320px]"
            icon={<Film className="size-5" strokeWidth={1.5} />}
            title="分镜台还是空的"
            description="点击右上角「批量生成 → 生成分镜计划」，或手动新增第一个镜头。"
            action={
              <Button variant="primary" size="md" onClick={onAddShot}>
                <Plus className="size-4" strokeWidth={1.5} />
                <span>新增镜头</span>
              </Button>
            }
          />
        ) : (
          <div
            className={`grid ${compact ? "gap-3" : "gap-4"} ${GRID_CLASS_BY_DENSITY[densityCols]}`}
          >
            {sortedShots.map((shot) => (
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
                  selectShot(shot.id, true);
                  openDrawer("inspector", "edit");
                }}
                onRetakeKeyframe={() => onRetakeKeyframe(shot)}
                onGenerateVideo={() => onGenerateVideo(shot)}
                onToggleLock={() => onToggleLock(shot)}
                onOpenCompare={() => {
                  selectShot(shot.id, true);
                  openDrawer("inspector", "versions");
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
