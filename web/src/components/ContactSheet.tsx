import { useState, type DragEvent } from "react";
import { ArrowUpDown, Plus, SlidersHorizontal } from "lucide-react";
import type { AspectRatio, Character, Shot } from "@komaslate/shared";
import { formatTimecode } from "../lib/timecode";
import { useStudioStore, type DensityCols } from "../stores/studioStore";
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
      {/* Contact Sheet Header Strip */}
      <div className="h-10 shrink-0 px-4 border-b border-hairline bg-surface/60 flex items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-xs text-muted">
            <span className="font-mono tabular-nums text-ink font-medium">
              {sortedShots.length} 镜
            </span>
            <span className="text-hairline">|</span>
            <span className="font-mono tabular-nums text-ink">
              {formatTimecode(totalDurationSec)}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs text-muted">
            <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.5} />
            <label htmlFor="density-slider" className="text-[11px]">
              密度
            </label>
            <input
              id="density-slider"
              type="range"
              min={3}
              max={6}
              step={1}
              value={densityCols}
              onChange={(e) => setDensityCols(Number(e.target.value) as DensityCols)}
              className="w-20 accent-[var(--ks-amber)] cursor-pointer"
            />
            <span className="font-mono tabular-nums text-[11px] text-ink w-6">
              {densityCols}列
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSortByShotNumber}
            disabled={sortedShots.length < 2}
            className="h-7 px-2.5 rounded border border-hairline bg-sunken text-muted hover:text-ink hover:border-muted disabled:opacity-40 text-xs inline-flex items-center gap-1.5 transition-colors"
            title="按镜号顺序重排"
          >
            <ArrowUpDown className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span className="hidden sm:inline">一键按序重排</span>
          </button>

          <button
            type="button"
            onClick={onAddShot}
            className="h-7 px-2.5 rounded bg-amber text-amber-ink hover:opacity-90 text-xs font-medium inline-flex items-center gap-1 transition-opacity"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>新增镜头</span>
          </button>
        </div>
      </div>

      {/* Adaptive Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4">
        {sortedShots.length === 0 ? (
          <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center border border-dashed border-hairline rounded-lg p-8">
            <p className="text-sm text-ink font-medium mb-1">分镜台还是空的</p>
            <p className="text-xs text-muted mb-4">
              点击右上角「批量生成 → 生成分镜计划」，或手动新增第一个镜头。
            </p>
            <button
              type="button"
              onClick={onAddShot}
              className="h-8 px-3 rounded bg-amber text-amber-ink text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>新增镜头</span>
            </button>
          </div>
        ) : (
          <div className={`grid gap-3 ${GRID_CLASS_BY_DENSITY[densityCols]}`}>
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
