import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  ArrowCounterClockwise,
  ArrowsLeftRight,
  ClockCounterClockwise,
} from "@phosphor-icons/react";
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

interface DiffToken {
  text: string;
  kind: "same" | "removed" | "added";
}

function readSnapshotString(snapshot: Record<string, unknown>, key: string): string {
  const val = snapshot[key];
  return typeof val === "string" ? val : val != null ? String(val) : "";
}

function diffPromptTokens(textA: string, textB: string): {
  tokensA: DiffToken[];
  tokensB: DiffToken[];
  changed: boolean;
} {
  const wordsA = textA.trim() ? textA.trim().split(/\s+/) : [];
  const wordsB = textB.trim() ? textB.trim().split(/\s+/) : [];
  const setA = new Set(wordsA);
  const setB = new Set(wordsB);

  const tokensA: DiffToken[] = wordsA.map((w) => ({
    text: w,
    kind: setB.has(w) ? "same" : "removed",
  }));
  const tokensB: DiffToken[] = wordsB.map((w) => ({
    text: w,
    kind: setA.has(w) ? "same" : "added",
  }));
  const changed =
    textA.trim() !== textB.trim() ||
    tokensA.some((t) => t.kind !== "same") ||
    tokensB.some((t) => t.kind !== "same");

  return { tokensA, tokensB, changed };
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
        icon={<ClockCounterClockwise className="size-5" weight="duotone" />}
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
  const seedChanged = seedA !== seedB;
  const promptDiff = diffPromptTokens(promptA, promptB);

  return (
    <div className="flex flex-col gap-5">
      {/* Version Selectors */}
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted">A 版本（底层）</span>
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

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted">B 版本（顶层）</span>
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

        <TabsContent value="wipe" className="flex flex-col gap-3">
          <div
            ref={wipeContainerRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative w-full rounded-md border border-hairline overflow-hidden bg-sunken shadow-specular select-none cursor-ew-resize touch-none"
            style={{ aspectRatio: aspectRatioCss(aspectRatio) }}
          >
            {imgA ? (
              <img
                src={imgA}
                alt={`v${versionA.versionNumber}`}
                className="absolute inset-0 h-full w-full object-cover pointer-events-none"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-muted">
                v{versionA.versionNumber} 无图像
              </div>
            )}

            {imgB ? (
              <img
                src={imgB}
                alt={`v${versionB.versionNumber}`}
                className="absolute inset-0 h-full w-full object-cover pointer-events-none"
                style={{ clipPath: `inset(0 ${100 - wipePercent}% 0 0)` }}
              />
            ) : null}

            {/* Tactile Amber Vertical Divider + Wipe Handle */}
            <div
              className="absolute inset-y-0 w-0.5 bg-amber pointer-events-none"
              style={{ left: `${wipePercent}%` }}
            >
              <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-full border border-amber-ink/20 bg-amber text-amber-ink shadow-dock">
                <ArrowsLeftRight className="size-3.5" />
              </div>
            </div>

            <Badge
              variant="amber"
              className="absolute top-2.5 left-2.5 bg-dock-bg backdrop-blur-md font-mono tabular-nums pointer-events-none"
            >
              v{versionB.versionNumber}
            </Badge>
            <Badge
              variant="neutral"
              className="absolute top-2.5 right-2.5 bg-dock-bg backdrop-blur-md font-mono tabular-nums pointer-events-none"
            >
              v{versionA.versionNumber}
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
            <span className="w-10 text-right font-mono text-xs text-muted tabular-nums">
              {wipePercent}%
            </span>
          </div>
        </TabsContent>

        <TabsContent value="side-by-side">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-2">
              <div
                className="relative w-full rounded-md border border-hairline bg-sunken overflow-hidden shadow-specular"
                style={{ aspectRatio: aspectRatioCss(aspectRatio) }}
              >
                {imgA ? (
                  <img
                    src={imgA}
                    alt={`v${versionA.versionNumber}`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs text-muted">
                    v{versionA.versionNumber} 无图像
                  </div>
                )}
              </div>
              <Badge variant="neutral" className="w-fit font-mono tabular-nums">
                v{versionA.versionNumber}
              </Badge>
            </div>

            <div className="flex flex-col gap-2">
              <div
                className="relative w-full rounded-md border border-hairline bg-sunken overflow-hidden shadow-specular"
                style={{ aspectRatio: aspectRatioCss(aspectRatio) }}
              >
                {imgB ? (
                  <img
                    src={imgB}
                    alt={`v${versionB.versionNumber}`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs text-muted">
                    v{versionB.versionNumber} 无图像
                  </div>
                )}
              </div>
              <Badge variant="amber" className="w-fit font-mono tabular-nums">
                v{versionB.versionNumber}
              </Badge>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Highlighted Prompt & Seed Diff Summary */}
      <div className="rounded-md border border-hairline bg-sunken p-3.5 shadow-specular flex flex-col gap-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-ink">参数与提示词差异</span>
          <div className="flex items-center gap-1.5">
            {seedChanged ? (
              <Badge variant="amber" className="font-mono tabular-nums">
                Seed 变更
              </Badge>
            ) : (
              <Badge variant="neutral" className="font-mono tabular-nums">
                Seed 一致
              </Badge>
            )}
            {promptDiff.changed ? (
              <Badge variant="amber">提示词变更</Badge>
            ) : (
              <Badge variant="neutral">提示词一致</Badge>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-md bg-surface px-2.5 py-1.5 font-mono tabular-nums text-muted">
          <span>
            v{versionA.versionNumber} Seed:{" "}
            <strong className={seedChanged ? "text-amber" : "text-ink"}>{seedA}</strong>
          </span>
          <span>
            v{versionB.versionNumber} Seed:{" "}
            <strong className={seedChanged ? "text-amber" : "text-ink"}>{seedB}</strong>
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <div className="rounded-md bg-surface px-2.5 py-2 leading-relaxed">
            <span className="mr-1.5 font-mono tabular-nums text-muted">
              v{versionA.versionNumber}:
            </span>
            {promptDiff.tokensA.length === 0 ? (
              <span className="text-subtle">（无提示词记录）</span>
            ) : (
              <span className="font-mono">
                {promptDiff.tokensA.map((tok, i) => (
                  <span
                    key={`${tok.text}-${i}`}
                    className={
                      tok.kind === "removed"
                        ? "rounded-sm bg-error/15 px-0.5 text-error"
                        : "text-ink"
                    }
                  >
                    {tok.text}{" "}
                  </span>
                ))}
              </span>
            )}
          </div>

          <div className="rounded-md bg-surface px-2.5 py-2 leading-relaxed">
            <span className="mr-1.5 font-mono tabular-nums text-muted">
              v{versionB.versionNumber}:
            </span>
            {promptDiff.tokensB.length === 0 ? (
              <span className="text-subtle">（无提示词记录）</span>
            ) : (
              <span className="font-mono">
                {promptDiff.tokensB.map((tok, i) => (
                  <span
                    key={`${tok.text}-${i}`}
                    className={
                      tok.kind === "added"
                        ? "rounded-sm bg-amber-soft px-0.5 text-amber"
                        : "text-ink"
                    }
                  >
                    {tok.text}{" "}
                  </span>
                ))}
              </span>
            )}
          </div>
        </div>
      </div>

      <Separator />

      {/* Version List with 1-Click Primary Restore */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-medium text-ink">全部历史版本</h4>
            <Badge variant="neutral" className="font-mono tabular-nums">
              {sorted.length}
            </Badge>
          </div>
          <Button
            variant="primary"
            size="sm"
            disabled={restoring}
            onClick={() => onRestore(versionB.id)}
          >
            <ArrowCounterClockwise className="size-3.5" />
            <span className="tabular-nums">恢复 v{versionB.versionNumber}</span>
          </Button>
        </div>

        <div className="flex flex-col gap-2">
          {sorted.map((v) => (
            <div
              key={v.id}
              className="flex items-center justify-between gap-3 rounded-md border border-hairline bg-sunken px-3 py-2.5 shadow-specular"
            >
              <div className="min-w-0 flex flex-col gap-0.5">
                <div className="flex items-center gap-2 text-xs">
                  <Badge variant="amber" className="font-mono tabular-nums">
                    v{v.versionNumber}
                  </Badge>
                  <span className="truncate font-medium text-ink">
                    {v.label || "版本快照"}
                  </span>
                </div>
                <div className="font-mono text-xs tabular-nums text-muted">
                  {new Date(v.createdAt).toLocaleString("zh-CN")}
                </div>
              </div>

              <Button
                variant="primary"
                size="sm"
                disabled={restoring}
                onClick={() => onRestore(v.id)}
                className="shrink-0"
              >
                <ArrowCounterClockwise className="size-3.5" />
                <span>恢复</span>
              </Button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
