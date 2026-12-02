import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CircleNotch,
  DownloadSimple,
  FilmStrip,
  Package,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import type { Project } from "@komaslate/shared";
import { api } from "../lib/api";
import { mediaUrl } from "../lib/timecode";
import { useStudioStore } from "../stores/studioStore";
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  Switch,
} from "./ui";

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
    <Dialog open onOpenChange={(open) => { if (!open) closeDrawer(); }}>
      <DialogContent maxWidth="600px" className="max-h-[90vh]" aria-label="导出成片与剪辑工程">
        <DialogHeader className="py-3">
          <DialogTitle className="text-md font-semibold">导出成片与剪辑包</DialogTitle>
          <DialogDescription className="text-xs text-muted">
            直接合成 MP4 成片，或导出标准 FCPXML 非编剪辑工程包
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="p-4 flex flex-col gap-3">
          {/* Track 1: MP4 Render */}
          <Card asChild variant="surface" size="2">
            <section className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FilmStrip className="size-4 text-muted" />
                  <h3 className="text-sm font-medium text-ink">合成 MP4 成片</h3>
                </div>
                <Badge variant="neutral" className="font-mono tabular-nums">
                  {project.aspectRatio}
                </Badge>
              </div>

              <div className="rounded-lg border border-hairline bg-sunken/70 divide-y divide-hairline">
                <label className="flex items-center justify-between px-3.5 py-2.5 cursor-pointer">
                  <span className="text-sm font-medium text-ink">混入对白配音</span>
                  <Switch checked={includeAudio} onCheckedChange={setIncludeAudio} />
                </label>

                <label className="flex items-center justify-between px-3.5 py-2.5 cursor-pointer">
                  <span className="text-sm font-medium text-ink">烧录字幕</span>
                  <Switch checked={burnSubtitles} onCheckedChange={setBurnSubtitles} />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-ink">背景音乐路径</span>
                  <span className="text-xs text-muted">可选，留空则不叠加 BGM</span>
                </div>
                <Input
                  value={bgmPath}
                  onChange={(e) => setBgmPath(e.target.value)}
                  placeholder="例如：/path/to/bgm.mp3"
                  className="font-mono text-xs"
                />
              </label>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => renderMutation.mutate()}
                  disabled={renderMutation.isPending}
                >
                  {renderMutation.isPending ? (
                    <CircleNotch className="size-4 animate-spin" />
                  ) : (
                    <FilmStrip className="size-4" />
                  )}
                  <span>开始合成 MP4</span>
                </Button>

                {activeMp4Url ? (
                  <Button asChild variant="outline" size="md">
                    <a href={activeMp4Url} download>
                      <DownloadSimple className="size-4" />
                      <span>下载 MP4</span>
                    </a>
                  </Button>
                ) : null}
              </div>

              {activeMp4Url ? (
                <video
                  src={activeMp4Url}
                  controls
                  className="w-full rounded-md border border-hairline bg-[var(--ks-stage)] max-h-56"
                />
              ) : null}
            </section>
          </Card>

          {/* Track 2: Editorial Pack ZIP */}
          <Card asChild variant="surface" size="2">
            <section className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Package className="size-4 text-muted" />
                  <h3 className="text-sm font-medium text-ink">导出非编剪辑包 ZIP</h3>
                </div>
                <Badge variant="neutral" className="font-mono tabular-nums">
                  FCPXML v1.9
                </Badge>
              </div>

              <p className="text-xs text-muted leading-relaxed">
                内置标准时间线 <code className="font-mono text-ink">timeline.fcpxml</code>、字幕{" "}
                <code className="font-mono text-ink">subtitles.srt</code> 与按镜编号素材目录，可直接导入
                DaVinci Resolve / Final Cut Pro / Premiere / 剪映。
              </p>

              <label className="flex items-center justify-between rounded-lg border border-hairline bg-sunken/70 px-3.5 py-2.5 cursor-pointer">
                <div>
                  <div className="text-sm font-medium text-ink">包含媒体文件</div>
                  <div className="text-xs text-muted">打包图片、视频与对白配音素材</div>
                </div>
                <Switch checked={includeMedia} onCheckedChange={setIncludeMedia} />
              </label>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => exportMutation.mutate()}
                  disabled={exportMutation.isPending}
                >
                  {exportMutation.isPending ? (
                    <CircleNotch className="size-4 animate-spin" />
                  ) : (
                    <Package className="size-4" />
                  )}
                  <span>生成非编剪辑包</span>
                </Button>

                {exportZipUrl ? (
                  <Button asChild variant="outline" size="md">
                    <a href={mediaUrl(exportZipUrl)} download>
                      <DownloadSimple className="size-4" />
                      <span>下载 ZIP</span>
                    </a>
                  </Button>
                ) : null}
              </div>
            </section>
          </Card>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
