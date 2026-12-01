import { useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { AspectRatio, EntityVersion } from "@komaslate/shared";
import { aspectRatioCss, mediaUrl } from "../lib/timecode";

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

  if (sorted.length === 0) {
    return (
      <div className="p-6 text-center rounded border border-dashed border-hairline text-xs text-muted">
        暂无历史版本。每次生成首帧、配音或视频都会自动保存版本快照。
      </div>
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
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-[11px] text-muted">
          <span>A 版本（底层）</span>
          <select
            value={versionA.id}
            onChange={(e) => setLeftId(e.target.value)}
            className="h-8 px-2 rounded border border-hairline bg-sunken text-xs text-ink font-mono"
          >
            {sorted.map((v) => (
              <option key={v.id} value={v.id}>
                v{v.versionNumber} {v.label ? `· ${v.label}` : ""}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-[11px] text-muted">
          <span>B 版本（顶层滑入）</span>
          <select
            value={versionB.id}
            onChange={(e) => setRightId(e.target.value)}
            className="h-8 px-2 rounded border border-hairline bg-sunken text-xs text-ink font-mono"
          >
            {sorted.map((v) => (
              <option key={v.id} value={v.id}>
                v{v.versionNumber} {v.label ? `· ${v.label}` : ""}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Interactive A/B Wipe Canvas */}
      <div className="flex flex-col gap-2">
        <div
          className="relative w-full rounded border border-hairline bg-sunken overflow-hidden select-none"
          style={{ aspectRatio: aspectRatioCss(aspectRatio) }}
        >
          {imgA ? (
            <img
              src={imgA}
              alt={`v${versionA.versionNumber}`}
              className="absolute inset-0 w-full h-full object-cover"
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
              className="absolute inset-0 w-full h-full object-cover"
              style={{ clipPath: `inset(0 ${100 - wipePercent}% 0 0)` }}
            />
          ) : null}

          {/* Wipe Divider */}
          <div
            className="absolute inset-y-0 w-0.5 bg-amber pointer-events-none"
            style={{ left: `${wipePercent}%` }}
          >
            <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-amber text-amber-ink font-mono text-[10px] font-bold">
              A|B
            </div>
          </div>

          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-ground/85 border border-hairline font-mono text-[10px] text-ink">
            B · v{versionB.versionNumber}
          </span>
          <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-ground/85 border border-hairline font-mono text-[10px] text-ink">
            A · v{versionA.versionNumber}
          </span>
        </div>

        <input
          type="range"
          aria-label="版本对比滑块"
          min={0}
          max={100}
          value={wipePercent}
          onChange={(e) => setWipePercent(Number(e.target.value))}
          className="w-full accent-[var(--ks-amber)] cursor-ew-resize"
        />
      </div>

      {/* Prompt & Seed Diff */}
      <div className="rounded border border-hairline bg-sunken p-3 flex flex-col gap-2 text-xs">
        <div className="flex items-center justify-between font-mono text-[11px] text-muted">
          <span>
            Seed A: <strong className="text-ink">{seedA}</strong>
          </span>
          <span>
            Seed B: <strong className="text-ink">{seedB}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-1.5 text-[11px]">
          <div className="p-2 rounded bg-surface border border-hairline">
            <span className="font-mono text-muted">A v{versionA.versionNumber}: </span>
            <span className="text-ink">{promptA || "（无提示词记录）"}</span>
          </div>
          <div className="p-2 rounded bg-surface border border-hairline">
            <span className="font-mono text-muted">B v{versionB.versionNumber}: </span>
            <span className="text-ink">{promptB || "（无提示词记录）"}</span>
          </div>
        </div>
      </div>

      {/* Version List with 1-Click Restore */}
      <div className="flex flex-col gap-1.5">
        <h4 className="text-xs font-medium text-muted">全部历史版本 ({sorted.length})</h4>
        <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto">
          {sorted.map((v) => (
            <div
              key={v.id}
              className="flex items-center justify-between gap-2 px-2.5 py-2 rounded border border-hairline bg-sunken"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono tabular-nums font-medium text-ink">
                    v{v.versionNumber}
                  </span>
                  <span className="text-muted truncate">{v.label || "版本快照"}</span>
                </div>
                <div className="text-[10px] font-mono text-muted">
                  {new Date(v.createdAt).toLocaleString("zh-CN")}
                </div>
              </div>

              <button
                type="button"
                disabled={restoring}
                onClick={() => onRestore(v.id)}
                className="h-7 px-2.5 rounded border border-hairline bg-surface hover:border-amber text-xs text-ink inline-flex items-center gap-1 shrink-0 transition-colors"
              >
                <RotateCcw className="w-3 h-3 text-amber" strokeWidth={1.5} />
                <span>恢复</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
