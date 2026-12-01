import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, Film, FolderArchive, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import type { Project } from "@komaslate/shared";
import { api } from "../lib/api";
import { mediaUrl } from "../lib/timecode";
import { useStudioStore } from "../stores/studioStore";

interface ExportModalProps {
  project: Project;
}

export function ExportModal({ project }: ExportModalProps) {
  const queryClient = useQueryClient();
  const closeDrawer = useStudioStore((s) => s.closeDrawer);
  const upsertJob = useStudioStore((s) => s.upsertJob);

  const [includeAudio, setIncludeAudio] = useState(true);
  const [burnSubtitles, setBurnSubtitles] = useState(true);
  const [bgmPath, setBgmPath] = useState("");
  const [includeMedia, setIncludeMedia] = useState(true);
  const [renderedPath, setRenderedPath] = useState<string | null>(
    project.roughCutPath ?? null,
  );
  const [exportZipUrl, setExportZipUrl] = useState<string | null>(null);

  const renderMutation = useMutation({
    mutationFn: () =>
      api.renderProject(project.id, {
        includeAudio,
        burnSubtitles,
        bgmPath: bgmPath.trim() || null,
      }),
    onSuccess: (res) => {
      if (res.job) upsertJob(res.job);
      if (res.roughCutPath) setRenderedPath(res.roughCutPath);
      queryClient.invalidateQueries({ queryKey: ["project", project.id] });
      toast.success("已开始合成 MP4 成片");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "合成失败"),
  });

  const exportMutation = useMutation({
    mutationFn: () => api.exportProject(project.id, { includeMedia }),
    onSuccess: (res) => {
      if (res.job) upsertJob(res.job);
      if (res.url) {
        setExportZipUrl(res.url);
      }
      toast.success("非编剪辑包已生成");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "导出失败"),
  });

  const activeMp4Url = mediaUrl(project.roughCutPath ?? renderedPath);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="导出成片与剪辑工程"
      className="fixed inset-0 z-50 bg-ground/75 flex items-center justify-center p-4"
      onClick={closeDrawer}
    >
      <div
        className="w-full max-w-xl rounded-lg border border-hairline bg-surface shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-12 px-4 border-b border-hairline flex items-center justify-between shrink-0">
          <h2 className="text-sm font-medium text-ink">导出成片与剪辑包</h2>
          <button
            type="button"
            onClick={closeDrawer}
            className="h-7 w-7 rounded border border-hairline bg-sunken text-muted hover:text-ink inline-flex items-center justify-center"
            aria-label="关闭导出弹窗"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex flex-col gap-4 text-xs">
          {/* Track 1: MP4 Render */}
          <section className="rounded-md border border-hairline bg-sunken p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Film className="w-4 h-4 text-amber" strokeWidth={1.5} />
                <h3 className="text-sm font-medium text-ink">① 合成 MP4 成片</h3>
              </div>
              <span className="font-mono text-[11px] text-muted">{project.aspectRatio}</span>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAudio}
                  onChange={(e) => setIncludeAudio(e.target.checked)}
                  className="accent-[var(--ks-amber)]"
                />
                <span>混入对白配音</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={burnSubtitles}
                  onChange={(e) => setBurnSubtitles(e.target.checked)}
                  className="accent-[var(--ks-amber)]"
                />
                <span>烧录字幕</span>
              </label>
            </div>

            <input
              type="text"
              value={bgmPath}
              onChange={(e) => setBgmPath(e.target.value)}
              placeholder="可选背景音乐路径（BGM，留空则不叠加）"
              className="h-8 px-2.5 rounded border border-hairline bg-surface font-mono text-[11px] text-ink placeholder:text-muted focus:outline-none focus:border-amber"
            />

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => renderMutation.mutate()}
                disabled={renderMutation.isPending}
                className="h-8 px-3 rounded bg-amber text-amber-ink font-semibold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50"
              >
                {renderMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
                ) : (
                  <Film className="w-3.5 h-3.5" strokeWidth={1.75} />
                )}
                <span>开始合成 MP4</span>
              </button>

              {activeMp4Url ? (
                <a
                  href={activeMp4Url}
                  download
                  className="h-8 px-3 rounded border border-hairline bg-surface hover:border-amber text-ink inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-amber" strokeWidth={1.5} />
                  <span>下载 MP4</span>
                </a>
              ) : null}
            </div>

            {activeMp4Url ? (
              <video
                src={activeMp4Url}
                controls
                className="w-full rounded border border-hairline bg-ground max-h-56"
              />
            ) : null}
          </section>

          {/* Track 2: Editorial Pack ZIP */}
          <section className="rounded-md border border-hairline bg-sunken p-4 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <FolderArchive className="w-4 h-4 text-info" strokeWidth={1.5} />
              <h3 className="text-sm font-medium text-ink">
                ② 导出非编剪辑包 ZIP (FCPXML v1.9 + SRT)
              </h3>
            </div>
            <p className="text-[11px] text-muted leading-relaxed">
              内置标准时间线 <code className="font-mono">timeline.fcpxml</code>、字幕{" "}
              <code className="font-mono">subtitles.srt</code> 与按镜编号素材目录，可直接导入
              DaVinci Resolve / Final Cut Pro / Premiere / 剪映。
            </p>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeMedia}
                onChange={(e) => setIncludeMedia(e.target.checked)}
                className="accent-[var(--ks-amber)]"
              />
              <span>打包按镜编号媒体素材（图片 / 视频 / 配音）</span>
            </label>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => exportMutation.mutate()}
                disabled={exportMutation.isPending}
                className="h-8 px-3 rounded border border-hairline bg-surface hover:border-info text-ink font-medium inline-flex items-center gap-1.5"
              >
                {exportMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-info" strokeWidth={1.5} />
                ) : (
                  <FolderArchive className="w-3.5 h-3.5 text-info" strokeWidth={1.5} />
                )}
                <span>生成非编剪辑包</span>
              </button>

              {exportZipUrl ? (
                <a
                  href={mediaUrl(exportZipUrl)}
                  download
                  className="h-8 px-3 rounded bg-info text-white font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>下载 ZIP</span>
                </a>
              ) : null}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
