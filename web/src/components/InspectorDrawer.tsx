import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Film,
  Lock,
  LockOpen,
  Save,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { AspectRatio, Character, Shot } from "@komaslate/shared";
import { api } from "../lib/api";
import { aspectRatioCss, formatShotCode, mediaUrl } from "../lib/timecode";
import { useStudioStore } from "../stores/studioStore";
import { VersionCompare } from "./VersionCompare";

interface InspectorDrawerProps {
  projectId: string;
  aspectRatio: AspectRatio;
  shot: Shot;
  characters: Character[];
}

export function InspectorDrawer({
  projectId,
  aspectRatio,
  shot,
  characters,
}: InspectorDrawerProps) {
  const queryClient = useQueryClient();
  const closeDrawer = useStudioStore((s) => s.closeDrawer);
  const inspectorTab = useStudioStore((s) => s.inspectorTab);
  const setInspectorTab = useStudioStore((s) => s.setInspectorTab);
  const upsertJob = useStudioStore((s) => s.upsertJob);

  const [title, setTitle] = useState(shot.title);
  const [sceneDescription, setSceneDescription] = useState(shot.sceneDescription);
  const [visualPrompt, setVisualPrompt] = useState(shot.visualPrompt);
  const [cameraNote, setCameraNote] = useState(shot.cameraNote);
  const [videoPrompt, setVideoPrompt] = useState(shot.videoPrompt);
  const [dialogue, setDialogue] = useState(shot.dialogue);
  const [durationSec, setDurationSec] = useState(String(shot.durationSec));
  const [seed, setSeed] = useState(shot.seed != null ? String(shot.seed) : "");
  const [characterIds, setCharacterIds] = useState<string[]>(shot.characterIds);
  const [previewMode, setPreviewMode] = useState<"image" | "video">(
    shot.videoPath ? "video" : "image",
  );

  useEffect(() => {
    setTitle(shot.title);
    setSceneDescription(shot.sceneDescription);
    setVisualPrompt(shot.visualPrompt);
    setCameraNote(shot.cameraNote);
    setVideoPrompt(shot.videoPrompt);
    setDialogue(shot.dialogue);
    setDurationSec(String(shot.durationSec));
    setSeed(shot.seed != null ? String(shot.seed) : "");
    setCharacterIds(shot.characterIds);
    setPreviewMode(shot.videoPath ? "video" : "image");
  }, [shot]);

  const { data: versions = [] } = useQuery({
    queryKey: ["versions", projectId, "shot", shot.id],
    queryFn: () =>
      api.listVersions(projectId, { entityType: "shot", entityId: shot.id }),
    enabled: inspectorTab === "versions",
  });

  const saveShot = useMutation({
    mutationFn: () =>
      api.updateShot(shot.id, {
        title: title.trim(),
        sceneDescription: sceneDescription.trim(),
        visualPrompt: visualPrompt.trim(),
        cameraNote: cameraNote.trim(),
        videoPrompt: videoPrompt.trim(),
        dialogue: dialogue.trim(),
        durationSec: Math.max(0.5, Number(durationSec) || 3),
        seed: seed.trim() ? Number(seed) : null,
        characterIds,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success(`${formatShotCode(shot.shotNumber)} 已保存`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "保存失败"),
  });

  const handleAction = async (
    fn: () => Promise<unknown>,
    label: string,
  ) => {
    try {
      const res = (await fn()) as { job?: { id: string } } | { id?: string };
      if (res && "job" in res && res.job) {
        upsertJob(res.job as never);
      } else if (res && "id" in res && "kind" in res) {
        upsertJob(res as never);
      }
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success(label);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
    }
  };

  const restoreMutation = useMutation({
    mutationFn: (versionId: string) => api.restoreVersion(versionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      queryClient.invalidateQueries({ queryKey: ["versions", projectId, "shot", shot.id] });
      toast.success("已恢复到选定版本");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "恢复失败"),
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.deleteShot(shot.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      closeDrawer();
      toast.success("镜头已删除");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "删除失败"),
  });

  const toggleCast = (charId: string) => {
    setCharacterIds((prev) =>
      prev.includes(charId) ? prev.filter((id) => id !== charId) : [...prev, charId],
    );
  };

  const imgSrc = mediaUrl(shot.imagePath ?? shot.thumbPath);
  const vidSrc = mediaUrl(shot.videoPath);
  const audSrc = mediaUrl(shot.audioPath);

  return (
    <aside
      aria-label="镜头检查器"
      className="fixed inset-y-0 right-0 top-12 w-full max-w-[460px] bg-surface border-l border-hairline z-30 flex flex-col shadow-2xl"
    >
      {/* Header */}
      <div className="h-12 shrink-0 px-4 border-b border-hairline flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono tabular-nums text-xs px-1.5 py-0.5 rounded bg-sunken border border-hairline text-amber font-semibold">
            {formatShotCode(shot.shotNumber)}
          </span>
          <h2 className="text-sm font-medium text-ink truncate">
            {shot.title || "镜头详情"}
          </h2>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              handleAction(
                () => api.toggleShotLock(shot.id, !shot.locked),
                shot.locked ? "已解锁镜头" : "已锁定镜头",
              )
            }
            className={`h-7 px-2 rounded border text-xs inline-flex items-center gap-1 transition-colors ${
              shot.locked
                ? "border-amber bg-amber-soft text-amber"
                : "border-hairline bg-sunken text-muted hover:text-ink"
            }`}
            title="锁镜/解锁 (L)"
          >
            {shot.locked ? (
              <Lock className="w-3.5 h-3.5" strokeWidth={1.5} />
            ) : (
              <LockOpen className="w-3.5 h-3.5" strokeWidth={1.5} />
            )}
            <span>{shot.locked ? "已锁" : "锁镜"}</span>
          </button>

          <button
            type="button"
            onClick={() => deleteMutation.mutate()}
            className="h-7 w-7 rounded border border-hairline bg-sunken text-muted hover:text-error inline-flex items-center justify-center transition-colors"
            title="删除镜头"
            aria-label="删除镜头"
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>

          <button
            type="button"
            onClick={closeDrawer}
            className="h-7 w-7 rounded border border-hairline bg-sunken text-muted hover:text-ink inline-flex items-center justify-center transition-colors"
            title="关闭 (Esc)"
            aria-label="关闭镜头检查器"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="h-9 shrink-0 px-4 border-b border-hairline bg-sunken/50 flex items-center gap-4 text-xs">
        <button
          type="button"
          onClick={() => setInspectorTab("edit")}
          className={`h-full border-b-2 font-medium transition-colors ${
            inspectorTab === "edit"
              ? "border-amber text-ink"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          镜头参数与生成
        </button>
        <button
          type="button"
          onClick={() => setInspectorTab("versions")}
          className={`h-full border-b-2 font-medium transition-colors ${
            inspectorTab === "versions"
              ? "border-amber text-ink"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          版本历史 &amp; A/B 对比
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4">
        {inspectorTab === "versions" ? (
          <VersionCompare
            versions={versions}
            aspectRatio={aspectRatio}
            onRestore={(vid) => restoreMutation.mutate(vid)}
            restoring={restoreMutation.isPending}
          />
        ) : (
          <div className="flex flex-col gap-4">
            {/* Media Preview */}
            <div className="flex flex-col gap-2">
              <div
                className="relative w-full rounded border border-hairline bg-sunken overflow-hidden"
                style={{ aspectRatio: aspectRatioCss(aspectRatio) }}
              >
                {previewMode === "video" && vidSrc ? (
                  <video src={vidSrc} controls className="w-full h-full object-cover" />
                ) : imgSrc ? (
                  <img
                    src={imgSrc}
                    alt={shot.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-muted">
                    尚未生成首帧画面
                  </div>
                )}

                {vidSrc ? (
                  <div className="absolute top-2 right-2 flex items-center gap-1 rounded bg-ground/85 border border-hairline p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setPreviewMode("image")}
                      className={`px-2 py-0.5 rounded ${
                        previewMode === "image" ? "bg-amber text-amber-ink" : "text-muted"
                      }`}
                    >
                      首帧
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode("video")}
                      className={`px-2 py-0.5 rounded ${
                        previewMode === "video" ? "bg-amber text-amber-ink" : "text-muted"
                      }`}
                    >
                      视频
                    </button>
                  </div>
                ) : null}
              </div>

              {audSrc ? (
                <audio controls src={audSrc} className="w-full h-8" />
              ) : null}

              {/* Inline Generate Actions */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleAction(
                      () => api.generateShotKeyframe(shot.id),
                      "已加入首帧生成队列",
                    )
                  }
                  className="h-8 px-2 rounded border border-hairline bg-sunken hover:border-amber text-xs font-medium text-ink inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber" strokeWidth={1.5} />
                  <span>生成首帧</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleAction(
                      () => api.generateShotTts(shot.id),
                      "已加入配音合成队列",
                    )
                  }
                  className="h-8 px-2 rounded border border-hairline bg-sunken hover:border-info text-xs font-medium text-ink inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Volume2 className="w-3.5 h-3.5 text-info" strokeWidth={1.5} />
                  <span>合成配音</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleAction(
                      () => api.generateShotVideo(shot.id),
                      "已加入视频生成队列",
                    )
                  }
                  className="h-8 px-2 rounded border border-hairline bg-sunken hover:border-success text-xs font-medium text-ink inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Film className="w-3.5 h-3.5 text-success" strokeWidth={1.5} />
                  <span>生成视频</span>
                </button>
              </div>
            </div>

            {/* Editable Fields */}
            <div className="flex flex-col gap-3 text-xs">
              <label className="flex flex-col gap-1">
                <span className="text-muted">镜头标题</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="h-8 px-2.5 rounded border border-hairline bg-sunken text-ink focus:outline-none focus:border-amber"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-muted">剧情画面描述</span>
                <textarea
                  rows={2}
                  value={sceneDescription}
                  onChange={(e) => setSceneDescription(e.target.value)}
                  className="p-2.5 rounded border border-hairline bg-sunken text-ink focus:outline-none focus:border-amber resize-y"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-muted">出画提示词 (Visual Prompt)</span>
                <textarea
                  rows={3}
                  value={visualPrompt}
                  onChange={(e) => setVisualPrompt(e.target.value)}
                  className="p-2.5 rounded border border-hairline bg-sunken text-ink font-mono text-[11px] focus:outline-none focus:border-amber resize-y"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-muted">景别与运镜 (Camera)</span>
                  <input
                    type="text"
                    value={cameraNote}
                    onChange={(e) => setCameraNote(e.target.value)}
                    placeholder="中景 / 缓慢推镜"
                    className="h-8 px-2.5 rounded border border-hairline bg-sunken text-ink focus:outline-none focus:border-amber"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-muted">时长 (秒)</span>
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={durationSec}
                      onChange={(e) => setDurationSec(e.target.value)}
                      className="h-8 px-2 rounded border border-hairline bg-sunken text-ink font-mono tabular-nums focus:outline-none focus:border-amber"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-muted">Seed</span>
                    <input
                      type="number"
                      value={seed}
                      onChange={(e) => setSeed(e.target.value)}
                      placeholder="随机"
                      className="h-8 px-2 rounded border border-hairline bg-sunken text-ink font-mono tabular-nums focus:outline-none focus:border-amber"
                    />
                  </label>
                </div>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-muted">动态视频提示词 (Video Prompt)</span>
                <textarea
                  rows={2}
                  value={videoPrompt}
                  onChange={(e) => setVideoPrompt(e.target.value)}
                  className="p-2.5 rounded border border-hairline bg-sunken text-ink font-mono text-[11px] focus:outline-none focus:border-amber resize-y"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-muted">对白 / 旁白 (TTS 文本)</span>
                <textarea
                  rows={2}
                  value={dialogue}
                  onChange={(e) => setDialogue(e.target.value)}
                  className="p-2.5 rounded border border-hairline bg-sunken text-ink focus:outline-none focus:border-amber resize-y"
                />
              </label>

              {/* Character Bindings */}
              <div className="flex flex-col gap-1.5">
                <span className="text-muted">出场角色绑定</span>
                {characters.length === 0 ? (
                  <span className="text-[11px] text-muted">
                    暂无角色，请先在「角色圣经」中创建角色。
                  </span>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {characters.map((char) => {
                      const active = characterIds.includes(char.id);
                      return (
                        <button
                          key={char.id}
                          type="button"
                          onClick={() => toggleCast(char.id)}
                          className={`h-7 px-2.5 rounded-full border text-[11px] transition-colors ${
                            active
                              ? "border-amber bg-amber-soft text-amber font-medium"
                              : "border-hairline bg-sunken text-muted hover:text-ink"
                          }`}
                        >
                          {char.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Save */}
      {inspectorTab === "edit" ? (
        <div className="h-12 shrink-0 px-4 border-t border-hairline bg-surface flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => saveShot.mutate()}
            disabled={saveShot.isPending}
            className="h-8 px-4 rounded bg-amber text-amber-ink hover:opacity-90 disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{saveShot.isPending ? "保存中…" : "保存镜头修改"}</span>
          </button>
        </div>
      ) : null}
    </aside>
  );
}
