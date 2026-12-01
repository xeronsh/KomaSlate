import { useState, type ChangeEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ImagePlus,
  Lock,
  LockOpen,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { Character, EntityVersion, Project } from "@komaslate/shared";
import { api } from "../lib/api";
import { mediaUrl } from "../lib/timecode";
import { useStudioStore } from "../stores/studioStore";

interface CastDrawerProps {
  project: Project;
  characters: Character[];
}

function CharacterCard({
  projectId,
  character,
  versions,
}: {
  projectId: string;
  character: Character;
  versions: EntityVersion[];
}) {
  const queryClient = useQueryClient();
  const upsertJob = useStudioStore((s) => s.upsertJob);

  const [name, setName] = useState(character.name);
  const [description, setDescription] = useState(character.description);
  const [visualPrompt, setVisualPrompt] = useState(character.visualPrompt);
  const [voiceId, setVoiceId] = useState(character.voiceId ?? "");
  const [showVersions, setShowVersions] = useState(false);

  const saveChar = useMutation({
    mutationFn: () =>
      api.updateCharacter(character.id, {
        name: name.trim(),
        description: description.trim(),
        visualPrompt: visualPrompt.trim(),
        voiceId: voiceId.trim() || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success(`已保存角色「${name}」`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "保存失败"),
  });

  const uploadRef = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await api.uploadCharacterRef(character.id, file);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success("参考图已上传");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "上传失败");
    } finally {
      e.target.value = "";
    }
  };

  const retakePortrait = async () => {
    try {
      const res = (await api.generateCharacterPortrait(character.id)) as {
        job?: { id: string };
      };
      if (res && "job" in res && res.job) {
        upsertJob(res.job as never);
      }
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success(`正在生成「${character.name}」定妆照`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "生成失败");
    }
  };

  const toggleLock = async () => {
    try {
      await api.toggleCharacterLock(character.id, !character.locked);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success(character.locked ? "已解锁角色" : "已锁定角色");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
    }
  };

  const deleteChar = async () => {
    try {
      await api.deleteCharacter(character.id);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success("角色已删除");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除失败");
    }
  };

  const restoreVersion = async (versionId: string) => {
    try {
      await api.restoreVersion(versionId);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      queryClient.invalidateQueries({ queryKey: ["versions", projectId] });
      toast.success("已恢复角色版本");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "恢复失败");
    }
  };

  const portraitUrl = mediaUrl(character.thumbPath ?? character.imagePath);

  return (
    <div
      className={`rounded-md border bg-sunken p-3 flex flex-col gap-3 ${
        character.locked ? "border-amber" : "border-hairline"
      }`}
    >
      <div className="flex items-start gap-3">
        {/* Portrait Thumbnail */}
        <div className="w-20 h-24 rounded border border-hairline bg-surface shrink-0 overflow-hidden flex items-center justify-center">
          {portraitUrl ? (
            <img
              src={portraitUrl}
              alt={character.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <User className="w-6 h-6 text-muted opacity-50" strokeWidth={1.5} />
          )}
        </div>

        <div className="flex-1 min-w-0 flex flex-col gap-2">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="flex-1 min-w-0 h-7 px-2 rounded border border-hairline bg-surface text-xs font-medium text-ink focus:outline-none focus:border-amber"
            />
            <button
              type="button"
              onClick={toggleLock}
              className={`h-7 px-2 rounded border text-[11px] inline-flex items-center gap-1 ${
                character.locked
                  ? "border-amber bg-amber-soft text-amber"
                  : "border-hairline bg-surface text-muted hover:text-ink"
              }`}
              title={character.locked ? "解锁角色" : "锁定角色"}
            >
              {character.locked ? (
                <Lock className="w-3 h-3" strokeWidth={1.5} />
              ) : (
                <LockOpen className="w-3 h-3" strokeWidth={1.5} />
              )}
            </button>
            <button
              type="button"
              onClick={deleteChar}
              className="h-7 w-7 rounded border border-hairline bg-surface text-muted hover:text-error inline-flex items-center justify-center"
              title="删除角色"
            >
              <Trash2 className="w-3 h-3" strokeWidth={1.5} />
            </button>
          </div>

          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="角色定位与性格简述"
            className="h-7 px-2 rounded border border-hairline bg-surface text-[11px] text-ink focus:outline-none focus:border-amber"
          />

          <input
            type="text"
            value={voiceId}
            onChange={(e) => setVoiceId(e.target.value)}
            placeholder="配音音色 ID（如 zh-CN-XiaoxiaoNeural）"
            className="h-7 px-2 rounded border border-hairline bg-surface text-[11px] font-mono text-ink focus:outline-none focus:border-amber"
          />
        </div>
      </div>

      <label className="flex flex-col gap-1 text-[11px]">
        <span className="text-muted">外貌特征提示词 (Appearance Prompt)</span>
        <textarea
          rows={2}
          value={visualPrompt}
          onChange={(e) => setVisualPrompt(e.target.value)}
          className="p-2 rounded border border-hairline bg-surface text-ink font-mono text-[11px] focus:outline-none focus:border-amber resize-y"
        />
      </label>

      {/* Multi-reference image upload slots */}
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] text-muted">
          参考图垫图 ({character.refImages.length})
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {character.refImages.map((refPath, idx) => {
            const src = mediaUrl(refPath);
            return (
              <div
                key={`${refPath}-${idx}`}
                className="group/ref relative w-12 h-12 rounded border border-hairline bg-surface overflow-hidden"
              >
                {src ? (
                  <img src={src} alt={`参考图 ${idx + 1}`} className="w-full h-full object-cover" />
                ) : null}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await api.deleteCharacterRef(character.id, refPath);
                      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
                      toast.success("已移除参考图");
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "移除失败");
                    }
                  }}
                  className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-ground/85 text-ink hover:text-error opacity-0 group-hover/ref:opacity-100 flex items-center justify-center text-[10px]"
                  title="移除参考图"
                  aria-label="移除参考图"
                >
                  ×
                </button>
              </div>
            );
          })}

          <label className="w-12 h-12 rounded border border-dashed border-hairline hover:border-amber bg-surface flex flex-col items-center justify-center text-muted hover:text-amber cursor-pointer transition-colors">
            <ImagePlus className="w-4 h-4" strokeWidth={1.5} />
            <input type="file" accept="image/*" onChange={uploadRef} className="hidden" />
          </label>
        </div>
      </div>

      {/* Card Actions */}
      <div className="flex items-center justify-between gap-2 pt-1 border-t border-hairline">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={retakePortrait}
            className="h-7 px-2.5 rounded border border-hairline bg-surface hover:border-amber text-[11px] font-medium text-ink inline-flex items-center gap-1"
          >
            <Sparkles className="w-3 h-3 text-amber" strokeWidth={1.5} />
            <span>重绘定妆照</span>
          </button>

          {versions.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowVersions((v) => !v)}
              className="h-7 px-2 rounded border border-hairline bg-surface text-[11px] text-muted hover:text-ink font-mono"
            >
              历史 ({versions.length})
            </button>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => saveChar.mutate()}
          disabled={saveChar.isPending}
          className="h-7 px-2.5 rounded bg-amber text-amber-ink text-[11px] font-semibold inline-flex items-center gap-1"
        >
          <Save className="w-3 h-3" strokeWidth={1.75} />
          <span>保存</span>
        </button>
      </div>

      {showVersions && versions.length > 0 ? (
        <div className="flex flex-col gap-1 pt-1">
          {versions.map((v) => (
            <div
              key={v.id}
              className="flex items-center justify-between px-2 py-1 rounded bg-surface border border-hairline text-[11px]"
            >
              <span className="font-mono text-muted">
                v{v.versionNumber} · {v.label || "定妆照"}
              </span>
              <button
                type="button"
                onClick={() => restoreVersion(v.id)}
                className="text-amber hover:underline inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" strokeWidth={1.5} />
                <span>恢复</span>
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function CastDrawer({ project, characters }: CastDrawerProps) {
  const queryClient = useQueryClient();
  const closeDrawer = useStudioStore((s) => s.closeDrawer);

  const [stylePrompt, setStylePrompt] = useState(project.stylePrompt);
  const [newName, setNewName] = useState("");
  const [newPrompt, setNewPrompt] = useState("");

  const { data: allVersions = [] } = useQuery({
    queryKey: ["versions", project.id, "character"],
    queryFn: () => api.listVersions(project.id, { entityType: "character" }),
  });

  const saveStyle = useMutation({
    mutationFn: () => api.updateProject(project.id, { stylePrompt: stylePrompt.trim() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", project.id] });
      toast.success("全局画风已更新");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "保存失败"),
  });

  const addCharacter = useMutation({
    mutationFn: () => {
      if (!newName.trim()) throw new Error("请输入角色名称");
      return api.createCharacter(project.id, {
        name: newName.trim(),
        visualPrompt: newPrompt.trim(),
      });
    },
    onSuccess: () => {
      setNewName("");
      setNewPrompt("");
      queryClient.invalidateQueries({ queryKey: ["project", project.id] });
      toast.success("已添加角色");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "添加失败"),
  });

  return (
    <aside
      aria-label="角色圣经"
      className="fixed inset-y-0 right-0 top-12 w-full max-w-[480px] bg-surface border-l border-hairline z-30 flex flex-col shadow-2xl"
    >
      <div className="h-12 shrink-0 px-4 border-b border-hairline flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-medium text-ink">角色圣经 &amp; 全局画风</h2>
          <span className="font-mono tabular-nums text-[11px] text-muted">
            ({characters.length})
          </span>
        </div>
        <button
          type="button"
          onClick={closeDrawer}
          className="h-7 w-7 rounded border border-hairline bg-sunken text-muted hover:text-ink inline-flex items-center justify-center"
          aria-label="关闭角色圣经"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-5">
        {/* Global stylePrompt */}
        <section className="rounded-md border border-hairline bg-sunken p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink">全片统一画风提示词</span>
            <button
              type="button"
              onClick={() => saveStyle.mutate()}
              disabled={saveStyle.isPending}
              className="h-7 px-2.5 rounded bg-amber text-amber-ink text-[11px] font-semibold inline-flex items-center gap-1"
            >
              <Save className="w-3 h-3" strokeWidth={1.75} />
              <span>保存画风</span>
            </button>
          </div>
          <textarea
            rows={2}
            value={stylePrompt}
            onChange={(e) => setStylePrompt(e.target.value)}
            placeholder="例如：35mm anamorphic cinema still, warm tungsten lighting..."
            className="p-2 rounded border border-hairline bg-surface text-xs font-mono text-ink focus:outline-none focus:border-amber resize-y"
          />
        </section>

        {/* Add Character */}
        <section className="rounded-md border border-dashed border-hairline p-3 flex flex-col gap-2">
          <span className="text-xs font-medium text-muted">新增角色</span>
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="角色名（如：阿林）"
              className="w-32 h-8 px-2.5 rounded border border-hairline bg-sunken text-xs text-ink focus:outline-none focus:border-amber"
            />
            <input
              type="text"
              value={newPrompt}
              onChange={(e) => setNewPrompt(e.target.value)}
              placeholder="外貌特征提示词…"
              className="flex-1 h-8 px-2.5 rounded border border-hairline bg-sunken text-xs font-mono text-ink focus:outline-none focus:border-amber"
            />
            <button
              type="button"
              onClick={() => addCharacter.mutate()}
              disabled={addCharacter.isPending}
              className="h-8 px-3 rounded bg-amber text-amber-ink text-xs font-semibold inline-flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>添加</span>
            </button>
          </div>
        </section>

        {/* Character Cards */}
        <div className="flex flex-col gap-3">
          {characters.map((char) => (
            <CharacterCard
              key={char.id}
              projectId={project.id}
              character={char}
              versions={allVersions.filter((v) => v.entityId === char.id)}
            />
          ))}
        </div>
      </div>
    </aside>
  );
}
