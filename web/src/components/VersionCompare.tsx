import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { GripVertical, History, RotateCcw } from "lucide-react";
import type { AspectRatio, EntityVersion } from "@komaslate/shared";
import { aspectRatioCss, mediaUrl } from "../lib/timecode";
import {
  Badge,
  Button,
  EmptyState,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Slider,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "./ui";

interface VersionCompareProps {
  versions: EntityVersion[];
  aspectRatio: AspectRatio;
  onRestore: (versionId: string) => void;
  restoring?: boolean;
}

function readSnapshotString(snapshot: Record<string, unknown>, key: string): string {
  const val = snapshot[key];
  return typeof val === "string" ? val : val != null ? String(val) : "";
}

export function VersionCompare({
  versions,
  aspectRatio,
  onRestore,
  restoring = false,
}: VersionCompareProps) {
  const sorted = useMemo(
    () => [...versions].sort((a, b) => b.versionNumber - a.versionNumber),
    [versions],
  );

  const [leftId, setLeftId] = useState<string>("");
  const [rightId, setRightId] = useState<string>("");
  const [wipePercent, setWipePercent] = useState<number>(50);
  const [dragging, setDragging] = useState(false);
  const wipeContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (sorted.length === 0) {
      setLeftId("");
      setRightId("");
      return;
    }
    setRightId((prev) =>
      prev && sorted.some((v) => v.id === prev) ? prev : sorted[0].id,
    );
    setLeftId((prev) => {
      if (prev && sorted.some((v) => v.id === prev)) return prev;
      return sorted[1]?.id ?? sorted[0].id;
    });
  }, [sorted]);

  const updateWipeFromClientX = (clientX: number) => {
    const el = wipeContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.round(((clientX - rect.left) / rect.width) * 100);
    setWipePercent(Math.max(0, Math.min(100, pct)));
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    updateWipeFromClientX(e.clientX);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updateWipeFromClientX(e.clientX);
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  if (sorted.length === 0) {
    return (
      <EmptyState
        icon={<History className="size-5" strokeWidth={1.5} />}
        title="暂无历史版本"
        description="每次生成首帧、配音或视频都会自动保存版本快照。"
      />
    );
  }

  const versionA = sorted.find((v) => v.id === leftId) ?? sorted[sorted.length - 1];
  const versionB = sorted.find((v) => v.id === rightId) ?? sorted[0];

  const imgA = mediaUrl(versionA?.imagePath ?? versionA?.thumbPath);
  const imgB = mediaUrl(versionB?.imagePath ?? versionB?.thumbPath);

  const promptA = readSnapshotString(versionA.snapshot, "visualPrompt");
  const promptB = readSnapshotString(versionB.snapshot, "visualPrompt");
  const seedA = readSnapshotString(versionA.snapshot, "seed") || "随机";
  const seedB = readSnapshotString(versionB.snapshot, "seed") || "随机";

  return (
    <div className="flex flex-col gap-4">
      {/* Version Selectors */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted">A 版本（底层）</span>
          <Select value={versionA.id} onValueChange={setLeftId}>
            <SelectTrigger size="sm" className="font-mono tabular-nums">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sorted.map((v) => (
                <SelectItem key={v.id} value={v.id} className="font-mono text-xs tabular-nums">
                  v{v.versionNumber}
                  {v.label ? ` · ${v.label}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted">B 版本（顶层）</span>
          <Select value={versionB.id} onValueChange={setRightId}>
            <SelectTrigger size="sm" className="font-mono tabular-nums">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sorted.map((v) => (
                <SelectItem key={v.id} value={v.id} className="font-mono text-xs tabular-nums">
                  v{v.versionNumber}
                  {v.label ? ` · ${v.label}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Interactive A/B Comparison Tabs */}
      <Tabs defaultValue="wipe">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="wipe">滑动擦除</TabsTrigger>
          <TabsTrigger value="side-by-side">并排对比</TabsTrigger>
        </TabsList>

        <TabsContent value="wipe" className="flex flex-col gap-2.5">
          <div
            ref={wipeContainerRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative w-full rounded-md border border-hairline bg-sunken overflow-hidden select-none cursor-ew-resize touch-none"
            style={{ aspectRatio: aspectRatioCss(aspectRatio) }}
          >
            {imgA ? (
              <img
                src={imgA}
                alt={`v${versionA.versionNumber}`}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-muted">
                A 版本无图像
              </div>
            )}

            {imgB ? (
              <img
                src={imgB}
                alt={`v${versionB.versionNumber}`}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                style={{ clipPath: `inset(0 ${100 - wipePercent}% 0 0)` }}
              />
            ) : null}

            {/* Tactile Amber Drag-Wipe Divider */}
            <div
              className="absolute inset-y-0 w-0.5 bg-amber pointer-events-none"
              style={{ left: `${wipePercent}%` }}
            >
              <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-0.5 rounded-sm bg-amber px-1.5 py-1 text-xs font-mono font-semibold text-amber-ink shadow-popover tabular-nums">
                <GripVertical className="size-3.5" strokeWidth={1.5} />
                <span>A|B</span>
              </div>
            </div>

            <Badge
              variant="neutral"
              className="absolute top-2 left-2 bg-ground/85 font-mono tabular-nums pointer-events-none"
            >
              B · v{versionB.versionNumber}
            </Badge>
            <Badge
              variant="neutral"
              className="absolute top-2 right-2 bg-ground/85 font-mono tabular-nums pointer-events-none"
            >
              A · v{versionA.versionNumber}
            </Badge>
          </div>

          <div className="flex items-center gap-3">
            <Slider
              aria-label="版本对比滑块"
              min={0}
              max={100}
              step={1}
              value={[wipePercent]}
              onValueChange={([val]) => setWipePercent(val ?? 50)}
              className="flex-1"
            />
            <span className="font-mono text-xs text-muted tabular-nums w-10 text-right">
              {wipePercent}%
            </span>
          </div>
        </TabsContent>

        <TabsContent value="side-by-side">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1.5">
              <div
                className="relative w-full rounded-md border border-hairline bg-sunken overflow-hidden"
                style={{ aspectRatio: aspectRatioCss(aspectRatio) }}
              >
                {imgA ? (
                  <img
                    src={imgA}
                    alt={`v${versionA.versionNumber}`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-muted">
                    A 版本无图像
                  </div>
                )}
              </div>
              <Badge variant="neutral" className="w-fit font-mono tabular-nums">
                A · v{versionA.versionNumber}
              </Badge>
            </div>

            <div className="flex flex-col gap-1.5">
              <div
                className="relative w-full rounded-md border border-hairline bg-sunken overflow-hidden"
                style={{ aspectRatio: aspectRatioCss(aspectRatio) }}
              >
                {imgB ? (
                  <img
                    src={imgB}
                    alt={`v${versionB.versionNumber}`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-muted">
                    B 版本无图像
                  </div>
                )}
              </div>
              <Badge variant="amber" className="w-fit font-mono tabular-nums">
                B · v{versionB.versionNumber}
              </Badge>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Prompt & Seed Diff */}
      <div className="rounded-md border border-hairline bg-sunken p-3 flex flex-col gap-2 text-xs">
        <div className="flex items-center justify-between font-mono tabular-nums text-muted">
          <span>
            Seed A: <strong className="text-ink">{seedA}</strong>
          </span>
          <span>
            Seed B: <strong className="text-ink">{seedB}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-1.5">
          <div className="p-2 rounded-md bg-surface border border-hairline">
            <span className="font-mono tabular-nums text-muted">
              A v{versionA.versionNumber}:{" "}
            </span>
            <span className="text-ink">{promptA || "（无提示词记录）"}</span>
          </div>
          <div className="p-2 rounded-md bg-surface border border-hairline">
            <span className="font-mono tabular-nums text-muted">
              B v{versionB.versionNumber}:{" "}
            </span>
            <span className="text-ink">{promptB || "（无提示词记录）"}</span>
          </div>
        </div>
      </div>

      <Separator />

      {/* Version List with 1-Click Restore */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <h4 className="text-xs font-medium text-muted">全部历史版本</h4>
          <Badge variant="neutral" className="font-mono tabular-nums">
            {sorted.length}
          </Badge>
        </div>
        <div className="flex flex-col gap-1.5">
          {sorted.map((v) => (
            <div
              key={v.id}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-hairline bg-sunken"
            >
              <div className="min-w-0 flex flex-col gap-0.5">
                <div className="flex items-center gap-2 text-xs">
                  <Badge variant="amber" className="font-mono tabular-nums">
                    v{v.versionNumber}
                  </Badge>
                  <span className="text-ink truncate">{v.label || "版本快照"}</span>
                </div>
                <div className="text-xs font-mono tabular-nums text-muted">
                  {new Date(v.createdAt).toLocaleString("zh-CN")}
                </div>
              </div>

              <Button
                variant="secondary"
                size="sm"
                disabled={restoring}
                onClick={() => onRestore(v.id)}
                className="shrink-0"
              >
                <RotateCcw className="size-3.5 text-amber" strokeWidth={1.5} />
                <span>恢复</span>
              </Button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
