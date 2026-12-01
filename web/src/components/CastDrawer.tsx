import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowCounterClockwise,
  Crosshair,
  FloppyDisk,
  Image,
  LockSimple,
  LockSimpleOpen,
  Plus,
  Sparkle,
  Trash,
  User,
  X,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import type { Character, EntityVersion, Project } from "@komaslate/shared";
import { api } from "../lib/api";
import { mediaUrl } from "../lib/timecode";
import { useStudioStore } from "../stores/studioStore";
import {
  Badge,
  Button,
  EmptyState,
  Input,
  ScrollArea,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SimpleTooltip,
  Skeleton,
  Textarea,
} from "./ui";

interface CastDrawerProps {
  project: Project;
  characters: Character[];
}

function CharacterCard({
  projectId,
  character,
  versions,
  versionsLoading,
}: {
  projectId: string;
  character: Character;
  versions: EntityVersion[];
  versionsLoading: boolean;
}) {
  const queryClient = useQueryClient();
  const upsertJob = useStudioStore((s) => s.upsertJob);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(character.name);
  const [description, setDescription] = useState(character.description);
  const [visualPrompt, setVisualPrompt] = useState(character.visualPrompt);
  const [voiceId, setVoiceId] = useState(character.voiceId ?? "");
  const [showVersions, setShowVersions] = useState(false);

  useEffect(() => {
    setName(character.name);
    setDescription(character.description);
    setVisualPrompt(character.visualPrompt);
    setVoiceId(character.voiceId ?? "");
  }, [character]);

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
      toast.success(`正在生成「${character.name}」立绘`);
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
  const isGenerating = character.status === "generating";

  return (
    <div
      className={`rounded-md border bg-sunken p-4 shadow-specular flex flex-col gap-3.5 ${
        character.locked ? "border-amber/60" : "border-hairline"
      }`}
    >
      {/* Avatar Preview + Identity Header */}
      <div className="flex items-start gap-3">
        <div className="relative size-16 rounded-full border border-hairline bg-surface shrink-0 overflow-hidden shadow-specular flex items-center justify-center">
          {portraitUrl ? (
            <img
              src={portraitUrl}
              alt={character.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <User className="size-5 text-muted" weight="duotone" />
          )}
          {isGenerating ? (
            <div className="absolute inset-0 bg-black/45 backdrop-blur-sm flex items-center justify-center">
              <Skeleton className="absolute inset-0 rounded-full bg-sunken/50" />
              <Crosshair className="relative size-4 text-amber animate-spin" />
            </div>
          ) : null}
        </div>

        <div className="flex-1 min-w-0 flex flex-col gap-2">
          <div className="flex items-center gap-1.5">
            <Input
              size="sm"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="flex-1 min-w-0 bg-surface font-medium"
            />
            {isGenerating ? (
              <Badge variant="amber" className="shrink-0">
                <Crosshair className="size-3.5 animate-spin" />
                <span>立绘生成中…</span>
              </Badge>
            ) : null}
            {character.locked ? (
              <Badge variant="amber" className="shrink-0">
                <LockSimple className="size-3.5" weight="fill" />
                <span>已锁定</span>
              </Badge>
            ) : null}

            <SimpleTooltip content={character.locked ? "解锁角色" : "锁定角色"}>
              <Button
                variant={character.locked ? "outline" : "secondary"}
                size="icon-sm"
                onClick={toggleLock}
                aria-label={character.locked ? "解锁角色" : "锁定角色"}
                className={
                  character.locked
                    ? "border-amber/50 bg-amber-soft text-amber hover:bg-amber-soft"
                    : "bg-surface"
                }
              >
                {character.locked ? (
                  <LockSimple className="size-3.5" weight="fill" />
                ) : (
                  <LockSimpleOpen className="size-3.5" />
                )}
              </Button>
            </SimpleTooltip>

            <SimpleTooltip content="删除角色">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={deleteChar}
                aria-label="删除角色"
                className="text-muted hover:text-error"
              >
                <Trash className="size-3.5" />
              </Button>
            </SimpleTooltip>
          </div>

          <Input
            size="sm"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="角色定位与性格简述"
            className="bg-surface"
          />

          <Input
            size="sm"
            value={voiceId}
            onChange={(e) => setVoiceId(e.target.value)}
            placeholder="配音音色 ID（如 zh-CN-XiaoxiaoNeural）"
            className="bg-surface font-mono"
          />
        </div>
      </div>

      <label className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-medium text-ink">外貌特征提示词</span>
          <span className="font-mono text-xs text-muted">Appearance Prompt</span>
        </div>
        <Textarea
          rows={2}
          value={visualPrompt}
          onChange={(e) => setVisualPrompt(e.target.value)}
          className="bg-surface font-mono text-xs resize-y"
        />
      </label>

      {/* Multi-reference image grid */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-ink">参考垫图</span>
          <Badge variant="neutral" className="font-mono tabular-nums">
            {character.refImages.length} 张
          </Badge>
        </div>

        <div className="grid grid-cols-5 gap-2">
          {character.refImages.map((refPath, idx) => {
            const src = mediaUrl(refPath);
            return (
              <div
                key={`${refPath}-${idx}`}
                className="group/ref relative aspect-square rounded-md border border-hairline bg-surface overflow-hidden shadow-specular"
              >
                {src ? (
                  <img
                    src={src}
                    alt={`参考图 ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                ) : null}
                <SimpleTooltip content="移除参考图">
                  <Button
                    variant="glass"
                    size="icon-sm"
                    onClick={async () => {
                      try {
                        await api.deleteCharacterRef(character.id, refPath);
                        queryClient.invalidateQueries({ queryKey: ["project", projectId] });
                        toast.success("已移除参考图");
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "移除失败");
                      }
                    }}
                    aria-label="移除参考图"
                    className="absolute top-1 right-1 h-6 w-6 opacity-0 transition-opacity duration-150 group-hover/ref:opacity-100 focus-visible:opacity-100 hover:text-error"
                  >
                    <X className="size-3.5" />
                  </Button>
                </SimpleTooltip>
              </div>
            );
          })}

          <Input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={uploadRef}
            className="hidden"
          />
          <SimpleTooltip content="上传参考图">
            <Button
              variant="outline"
              size="md"
              onClick={() => fileInputRef.current?.click()}
              aria-label="上传参考图"
              className="aspect-square h-auto w-full border-dashed bg-surface p-0 text-muted hover:border-amber hover:text-amber"
            >
              <Image className="size-4" />
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      {/* Card Actions */}
      <div className="flex items-center justify-between gap-2 pt-3 border-t border-hairline">
        <div className="flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => saveChar.mutate()}
            disabled={saveChar.isPending}
          >
            <FloppyDisk className="size-3.5" />
            <span>{saveChar.isPending ? "保存中…" : "保存"}</span>
          </Button>

          {versionsLoading ? (
            <Skeleton className="h-7 w-20 rounded-md" />
          ) : versions.length > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowVersions((v) => !v)}
              className="font-mono tabular-nums"
            >
              历史 ({versions.length})
            </Button>
          ) : null}
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={retakePortrait}
        >
          <Sparkle className="size-3.5" weight="duotone" />
          <span>生成立绘</span>
        </Button>
      </div>

      {showVersions && versions.length > 0 ? (
        <div className="flex flex-col gap-1.5 pt-1">
          {versions.map((v) => (
            <div
              key={v.id}
              className="flex items-center justify-between rounded-md border border-hairline bg-surface px-2.5 py-1.5 text-xs shadow-specular"
            >
              <span className="font-mono tabular-nums text-muted">
                v{v.versionNumber} · {v.label || "立绘快照"}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => restoreVersion(v.id)}
                className="text-amber hover:text-amber"
              >
                <ArrowCounterClockwise className="size-3.5" />
                <span>恢复</span>
              </Button>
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

  useEffect(() => {
    setStylePrompt(project.stylePrompt);
  }, [project.stylePrompt]);

  const { data: allVersions = [], isLoading: versionsLoading } = useQuery({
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
    <Sheet open onOpenChange={(open) => { if (!open) closeDrawer(); }}>
      <SheetContent size="md" aria-label="角色圣经">
        <SheetHeader>
          <div className="flex items-center gap-2">
            <SheetTitle className="text-md font-semibold">角色圣经 &amp; 全局画风</SheetTitle>
            <Badge variant="neutral" className="font-mono tabular-nums">
              {characters.length}
            </Badge>
          </div>
          <SheetDescription className="text-xs text-muted">
            管理全片统一画风提示词、角色立绘与参考垫图
          </SheetDescription>
        </SheetHeader>

        <ScrollArea className="flex-1 min-h-0">
          <div className="p-5 flex flex-col gap-5">
            {/* Global stylePrompt Card */}
            <section className="rounded-md border border-hairline bg-sunken p-4 shadow-specular flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-medium text-ink">全片统一画风提示词</h3>
                  <p className="text-xs text-muted mt-0.5">
                    自动注入所有分镜首帧与角色立绘生成提示词
                  </p>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => saveStyle.mutate()}
                  disabled={saveStyle.isPending}
                  className="shrink-0"
                >
                  <FloppyDisk className="size-3.5" />
                  <span>保存画风</span>
                </Button>
              </div>
              <Textarea
                rows={2}
                value={stylePrompt}
                onChange={(e) => setStylePrompt(e.target.value)}
                placeholder="例如：35mm anamorphic cinema still, warm tungsten lighting..."
                className="bg-surface font-mono text-xs resize-y"
              />
            </section>

            {/* Add Character */}
            <section className="rounded-md border border-dashed border-hairline bg-surface-elevated/40 p-4 flex flex-col gap-2.5">
              <span className="text-sm font-medium text-ink">新增角色</span>
              <div className="flex gap-2">
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="角色名（如：阿林）"
                  className="w-28 shrink-0"
                />
                <Input
                  value={newPrompt}
                  onChange={(e) => setNewPrompt(e.target.value)}
                  placeholder="外貌特征提示词…"
                  className="flex-1 font-mono text-xs"
                />
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => addCharacter.mutate()}
                  disabled={addCharacter.isPending}
                  className="shrink-0"
                >
                  <Plus className="size-4" />
                  <span>添加</span>
                </Button>
              </div>
            </section>

            <Separator />

            {/* Character Cards */}
            {characters.length === 0 ? (
              <EmptyState
                icon={<User className="size-5" weight="duotone" />}
                title="暂无角色"
                description="在上方添加角色后，可上传参考垫图或生成统一立绘。"
              />
            ) : (
              <div className="flex flex-col gap-4">
                {characters.map((char) => (
                  <CharacterCard
                    key={char.id}
                    projectId={project.id}
                    character={char}
                    versions={allVersions.filter((v) => v.entityId === char.id)}
                    versionsLoading={versionsLoading}
                  />
                ))}
              </div>
            )}
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
