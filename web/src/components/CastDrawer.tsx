import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Camera,
  CircleNotch,
  ClockCounterClockwise,
  FloppyDisk,
  Lock,
  LockOpen,
  Palette,
  Plus,
  Trash,
  UploadSimple,
  User,
  UserPlus,
  X,
} from "@phosphor-icons/react";
import type { Character, EntityVersion, Project } from "@komaslate/shared";
import { api } from "../lib/api";
import { cn } from "../lib/cn";
import { mediaUrl } from "../lib/timecode";
import { useStudioStore } from "../stores/studioStore";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  ScrollArea,
  Separator,
  SimpleTooltip,
  Textarea,
} from "./ui";

interface CastDrawerProps {
  project: Project;
  characters: Character[];
}

type BibleSelection = { kind: "style" } | { kind: "create" } | { kind: "character"; id: string };

const STYLE_CHIPS = [
  "35mm anamorphic cinema still, warm tungsten lighting, subtle film grain",
  "Makoto Shinkai anime cel shading, golden hour sky, crisp silhouettes",
  "Neo-noir neon rain reflection, high contrast cyan and amber key light",
  "Archival documentary 16mm look, natural daylight, muted earthy palette",
];

function CharacterStudioPane({
  projectId,
  character,
  versions,
  versionsLoading,
  onDeleted,
}: {
  projectId: string;
  character: Character;
  versions: EntityVersion[];
  versionsLoading: boolean;
  onDeleted: () => void;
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
    setShowVersions(false);
  }, [character.id, character.name, character.description, character.visualPrompt, character.voiceId]);

  const saveChar = useMutation({
    mutationFn: () =>
      api.updateCharacter(character.id, {
        name: name.trim() || character.name,
        description: description.trim(),
        visualPrompt: visualPrompt.trim(),
        voiceId: voiceId.trim() || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success(`已保存「${name.trim() || character.name}」设定`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "保存角色失败"),
  });

  const uploadRef = async (file: File) => {
    try {
      await api.uploadCharacterRef(character.id, file);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success("已上传参考垫图");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "上传失败");
    }
  };

  const retakePortrait = async () => {
    try {
      const res = (await api.generateCharacterPortrait(character.id)) as {
        job?: Parameters<typeof upsertJob>[0];
      };
      if (res?.job) upsertJob(res.job);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      queryClient.invalidateQueries({ queryKey: ["versions", projectId] });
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
      toast.success(`已删除「${character.name}」`);
      onDeleted();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除失败");
    }
  };

  const restoreVersion = async (versionId: string) => {
    try {
      await api.restoreVersion(versionId);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      queryClient.invalidateQueries({ queryKey: ["versions", projectId] });
      toast.success("已回溯到历史立绘版本");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "回溯失败");
    }
  };

  const portraitUrl = mediaUrl(character.thumbPath ?? character.imagePath);
  const isGenerating = character.status === "generating";

  return (
    <div className="flex flex-1 min-h-0 flex-col bg-surface">
      {/* Selected Character Header */}
      <div className="shrink-0 px-6 py-3 border-b border-hairline flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-sm font-semibold text-ink truncate">{character.name}</span>
          {character.locked ? (
            <Badge variant="amber">
              <Lock className="size-3" />
              <span>已锁定定妆</span>
            </Badge>
          ) : (
            <Badge variant="neutral">可编辑</Badge>
          )}
          {isGenerating ? (
            <Badge variant="neutral">
              <CircleNotch className="size-3 animate-spin" />
              <span>生成中</span>
            </Badge>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant={character.locked ? "outline" : "secondary"}
            size="sm"
            onClick={toggleLock}
            aria-label={character.locked ? "解锁角色" : "锁定角色"}
          >
            {character.locked ? <LockOpen className="size-3.5" /> : <Lock className="size-3.5" />}
            <span>{character.locked ? "解锁" : "锁定定妆"}</span>
          </Button>
          <SimpleTooltip content="删除该角色">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={deleteChar}
              aria-label={`删除 ${character.name}`}
              className="text-muted hover:text-error"
            >
              <Trash className="size-4" />
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      {/* Main Editable Body */}
      <ScrollArea className="flex-1 min-h-0">
        <div className="p-6 flex flex-col gap-6">
          {/* Portrait Showcase */}
          <div className="flex flex-col sm:flex-row items-start gap-5">
            <div
              className={cn(
                "relative size-36 shrink-0 rounded-xl border bg-sunken overflow-hidden shadow-sm flex items-center justify-center",
                character.locked ? "border-amber" : "border-hairline",
              )}
            >
              {portraitUrl ? (
                <img
                  src={portraitUrl}
                  alt={character.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-1.5 text-subtle">
                  <User className="size-8" weight="duotone" />
                  <span className="text-xs">未生成立绘</span>
                </div>
              )}
              {isGenerating ? (
                <div className="absolute inset-0 bg-ground/70 backdrop-blur-xs flex items-center justify-center">
                  <CircleNotch className="size-6 animate-spin text-amber" />
                </div>
              ) : null}
            </div>

            <div className="flex-1 min-w-0 flex flex-col gap-3">
              <div>
                <div className="text-sm font-medium text-ink">角色定妆立绘</div>
                <p className="text-xs text-muted mt-0.5 leading-relaxed">
                  生成分镜首帧与多镜图像时，将自动结合下方外貌提示词与参考垫图保持角色一致性。
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={retakePortrait}
                  disabled={character.locked || isGenerating}
                >
                  {isGenerating ? (
                    <CircleNotch className="size-3.5 animate-spin" />
                  ) : (
                    <Camera className="size-3.5" />
                  )}
                  <span>{portraitUrl ? "重拍立绘" : "生成立绘"}</span>
                </Button>

                {versionsLoading ? (
                  <span className="text-xs text-subtle">加载历史版本…</span>
                ) : versions.length > 0 ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowVersions((v) => !v)}
                  >
                    <ClockCounterClockwise className="size-3.5" />
                    <span>历史版本 ({versions.length})</span>
                  </Button>
                ) : null}
              </div>

              {showVersions && versions.length > 0 ? (
                <div className="rounded-lg border border-hairline bg-sunken/70 p-2.5 flex flex-col gap-1.5">
                  {versions.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between gap-2 text-xs text-muted px-1"
                    >
                      <span className="truncate font-mono">
                        v{v.versionNumber} · {v.label || "立绘快照"}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => restoreVersion(v.id)}
                        className="h-6 px-2 text-xs text-amber"
                      >
                        恢复
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <Separator />

          {/* Identity & Voice */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-ink">角色名称</span>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={character.locked}
                placeholder="角色名称"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-medium text-ink">角色声线 (Voice ID)</span>
                <span className="font-mono text-xs text-muted">TTS 覆盖</span>
              </div>
              <Input
                value={voiceId}
                onChange={(e) => setVoiceId(e.target.value)}
                disabled={character.locked}
                placeholder="留空则跟随全局默认音色"
                className="font-mono text-xs"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink">角色定位与性格简介</span>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={character.locked}
              placeholder="例如：冷静克制的夜班摄影师，习惯随身带一台旧胶片机"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-ink">外貌特征提示词 (Visual Prompt)</span>
              <span className="text-xs text-subtle">建议英文描述发型、服饰与年龄</span>
            </div>
            <Textarea
              rows={4}
              value={visualPrompt}
              onChange={(e) => setVisualPrompt(e.target.value)}
              disabled={character.locked}
              placeholder="例如：East Asian man in his late 20s, tousled black hair, dark olive field jacket..."
              className="font-mono text-xs resize-y"
            />
          </label>

          {/* Reference Images */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-ink">参考垫图</span>
                <Badge variant="neutral" className="font-mono tabular-nums">
                  {character.refImages.length} 张
                </Badge>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={character.locked}
              >
                <UploadSimple className="size-3.5" />
                <span>上传参考图</span>
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void uploadRef(file);
                  e.target.value = "";
                }}
              />
            </div>

            {character.refImages.length === 0 ? (
              <div className="rounded-lg border border-dashed border-hairline bg-sunken/40 py-5 text-center text-xs text-subtle">
                暂未上传参考图，可点击右上角上传人物定妆照或参考造型图。
              </div>
            ) : (
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5">
                {character.refImages.map((refPath, idx) => (
                  <div
                    key={refPath}
                    className="group relative aspect-square rounded-lg overflow-hidden border border-hairline bg-sunken"
                  >
                    <img
                      src={mediaUrl(refPath) ?? ""}
                      alt={`参考图 ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    {!character.locked ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`移除参考图 ${idx + 1}`}
                        onClick={async () => {
                          try {
                            await api.deleteCharacterRef(character.id, refPath);
                            queryClient.invalidateQueries({ queryKey: ["project", projectId] });
                            toast.success("已移除参考垫图");
                          } catch (err) {
                            toast.error(err instanceof Error ? err.message : "移除失败");
                          }
                        }}
                        className="absolute right-1 top-1 h-6 w-6 rounded-full bg-ground/80 text-ink opacity-0 group-hover:opacity-100 transition-opacity hover:bg-ground"
                      >
                        <X className="size-3.5" />
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </ScrollArea>

      {/* Character Sticky Save Footer */}
      <div className="shrink-0 border-t border-hairline bg-surface px-6 py-3 flex items-center justify-between gap-3">
        <span className="text-xs text-subtle">
          {character.locked ? "角色已锁定，请先解锁再编辑文字信息" : "编辑设定后请点击保存"}
        </span>
        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={() => saveChar.mutate()}
          disabled={character.locked || saveChar.isPending}
        >
          <FloppyDisk className="size-4" />
          <span>{saveChar.isPending ? "保存中…" : "保存角色档案"}</span>
        </Button>
      </div>
    </div>
  );
}

/** Two-column modal workspace for global visual style & character bible. */
export function CastDrawer({ project, characters }: CastDrawerProps) {
  const queryClient = useQueryClient();
  const closeDrawer = useStudioStore((s) => s.closeDrawer);

  const [selection, setSelection] = useState<BibleSelection>(() =>
    characters.length > 0 ? { kind: "character", id: characters[0]!.id } : { kind: "style" },
  );
  const [stylePrompt, setStylePrompt] = useState(project.stylePrompt);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newPrompt, setNewPrompt] = useState("");
  const [newVoice, setNewVoice] = useState("");

  useEffect(() => {
    setStylePrompt(project.stylePrompt);
  }, [project.id, project.stylePrompt]);

  // Fallback selection if active character is deleted
  useEffect(() => {
    if (
      selection.kind === "character" &&
      !characters.some((c) => c.id === selection.id)
    ) {
      setSelection(
        characters.length > 0 ? { kind: "character", id: characters[0]!.id } : { kind: "style" },
      );
    }
  }, [characters, selection]);

  const { data: allVersions = [], isLoading: versionsLoading } = useQuery({
    queryKey: ["versions", project.id, "character"],
    queryFn: () => api.listVersions(project.id, { entityType: "character" }),
  });

  const saveStyle = useMutation({
    mutationFn: () => api.updateProject(project.id, { stylePrompt: stylePrompt.trim() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", project.id] });
      toast.success("已更新全片统一画风提示词");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "保存画风失败"),
  });

  const addCharacter = useMutation({
    mutationFn: () => {
      if (!newName.trim()) throw new Error("请输入角色名称");
      return api.createCharacter(project.id, {
        name: newName.trim(),
        description: newDesc.trim(),
        visualPrompt: newPrompt.trim(),
        voiceId: newVoice.trim() || undefined,
      });
    },
    onSuccess: (created) => {
      setNewName("");
      setNewDesc("");
      setNewPrompt("");
      setNewVoice("");
      queryClient.invalidateQueries({ queryKey: ["project", project.id] });
      setSelection({ kind: "character", id: created.id });
      toast.success(`已添加角色「${created.name}」`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "添加失败"),
  });

  const selectedChar =
    selection.kind === "character"
      ? characters.find((c) => c.id === selection.id) ?? null
      : null;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) closeDrawer(); }}>
      <DialogContent
        maxWidth="900px"
        className="h-[min(86vh,760px)]"
        aria-label="角色圣经"
      >
        <DialogHeader className="bg-surface">
          <div className="flex items-center gap-2.5">
            <DialogTitle>角色圣经 &amp; 全局画风</DialogTitle>
            <Badge variant="neutral" className="font-mono tabular-nums">
              {characters.length} 位角色
            </Badge>
          </div>
          <DialogDescription>
            管理全片统一视觉画风、角色立绘定妆、声线配置与参考垫图库
          </DialogDescription>
        </DialogHeader>

        {/* Two-column Split Workspace */}
        <div className="flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden">
          {/* Left Roster Rail */}
          <aside className="w-full md:w-[252px] shrink-0 border-b md:border-b-0 md:border-r border-hairline bg-ground/70 flex flex-col min-h-0">
            <div className="p-3 flex flex-col gap-1.5 border-b border-hairline">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelection({ kind: "style" })}
                aria-pressed={selection.kind === "style"}
                className={cn(
                  "h-auto py-2 px-2.5 justify-between rounded-lg border text-left",
                  selection.kind === "style"
                    ? "border-amber/60 bg-surface-elevated text-ink shadow-sm"
                    : "border-transparent text-muted hover:text-ink hover:bg-surface-hover",
                )}
              >
                <span className="flex items-center gap-2 text-sm font-medium min-w-0">
                  <Palette
                    className={cn(
                      "size-4 shrink-0",
                      selection.kind === "style" ? "text-amber" : "text-muted",
                    )}
                  />
                  <span className="truncate">全局美术画风</span>
                </span>
                {project.stylePrompt.trim() ? (
                  <Badge variant="success" className="px-1.5 py-0 shrink-0">
                    已设
                  </Badge>
                ) : (
                  <Badge variant="neutral" className="px-1.5 py-0 shrink-0">
                    空
                  </Badge>
                )}
              </Button>
            </div>

            <div className="px-4 pt-3 pb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-subtle">角色名单</span>
              <Button
                type="button"
                variant={selection.kind === "create" ? "primary" : "ghost"}
                size="sm"
                onClick={() => setSelection({ kind: "create" })}
                className="h-6 px-2 text-xs"
              >
                <Plus className="size-3.5" />
                <span>新建</span>
              </Button>
            </div>

            <ScrollArea className="flex-1 min-h-0 px-3 pb-3">
              {characters.length === 0 ? (
                <div className="px-2 py-6 text-center text-xs text-subtle">
                  暂无角色，点击右上角「新建」添加第一位角色。
                </div>
              ) : (
                <div className="flex flex-col gap-1">
                  {characters.map((char) => {
                    const thumb = mediaUrl(char.thumbPath ?? char.imagePath);
                    const active = selection.kind === "character" && selection.id === char.id;
                    return (
                      <Button
                        key={char.id}
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelection({ kind: "character", id: char.id })}
                        aria-pressed={active}
                        className={cn(
                          "h-auto py-2 px-2 justify-start gap-2.5 rounded-lg border text-left",
                          active
                            ? "border-amber/60 bg-surface-elevated text-ink shadow-sm"
                            : "border-transparent text-muted hover:text-ink hover:bg-surface-hover",
                        )}
                      >
                        <div className="size-9 rounded-md border border-hairline bg-sunken overflow-hidden shrink-0 flex items-center justify-center">
                          {thumb ? (
                            <img src={thumb} alt={char.name} className="size-full object-cover" />
                          ) : (
                            <User className="size-4 text-subtle" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-ink truncate">{char.name}</div>
                          <div className="text-xs text-subtle truncate font-mono">
                            {char.voiceId || "默认声线"}
                          </div>
                        </div>
                        {char.status === "generating" ? (
                          <CircleNotch className="size-3.5 animate-spin text-amber shrink-0" />
                        ) : char.locked ? (
                          <Lock className="size-3.5 text-amber shrink-0" />
                        ) : null}
                      </Button>
                    );
                  })}
                </div>
              )}
            </ScrollArea>
          </aside>

          {/* Right Workspace */}
          {selection.kind === "style" ? (
            <div className="flex flex-1 min-h-0 flex-col bg-surface">
              <div className="shrink-0 px-6 py-3 border-b border-hairline flex items-center gap-2.5">
                <span className="inline-flex size-8 items-center justify-center rounded-lg border border-hairline bg-sunken text-amber">
                  <Palette className="size-4" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-ink">全片统一美术画风</div>
                  <div className="text-xs text-subtle">
                    自动注入所有角色立绘、关键帧与连续多镜的视觉上下文
                  </div>
                </div>
              </div>

              <ScrollArea className="flex-1 min-h-0">
                <div className="p-6 flex flex-col gap-5">
                  <label className="flex flex-col gap-2">
                    <span className="text-sm font-medium text-ink">画风描述提示词</span>
                    <Textarea
                      rows={5}
                      value={stylePrompt}
                      onChange={(e) => setStylePrompt(e.target.value)}
                      placeholder="例如：35mm anamorphic cinema still, warm tungsten lighting, natural grain..."
                      className="font-mono text-xs resize-y"
                    />
                  </label>

                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-medium text-subtle">常用电影质感模板（点击填入）</span>
                    <div className="flex flex-wrap gap-2">
                      {STYLE_CHIPS.map((preset) => (
                        <Button
                          key={preset}
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setStylePrompt(preset)}
                          className="h-auto py-1.5 px-2.5 text-xs font-mono text-left"
                        >
                          {preset}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              </ScrollArea>

              <DialogFooter className="bg-surface">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => saveStyle.mutate()}
                  disabled={saveStyle.isPending}
                >
                  <FloppyDisk className="size-4" />
                  <span>{saveStyle.isPending ? "保存中…" : "保存全局画风"}</span>
                </Button>
              </DialogFooter>
            </div>
          ) : selection.kind === "create" ? (
            <div className="flex flex-1 min-h-0 flex-col bg-surface">
              <div className="shrink-0 px-6 py-3 border-b border-hairline flex items-center gap-2.5">
                <span className="inline-flex size-8 items-center justify-center rounded-lg border border-hairline bg-sunken text-amber">
                  <UserPlus className="size-4" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-ink">新建角色档案</div>
                  <div className="text-xs text-subtle">创建后可上传参考垫图并生成角色定妆立绘</div>
                </div>
              </div>

              <ScrollArea className="flex-1 min-h-0">
                <div className="p-6 flex flex-col gap-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-sm font-medium text-ink">角色名称 *</span>
                      <Input
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="如：林深"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-sm font-medium text-ink">声线 Voice ID（可选）</span>
                      <Input
                        value={newVoice}
                        onChange={(e) => setNewVoice(e.target.value)}
                        placeholder="留空则使用全局默认音色"
                        className="font-mono text-xs"
                      />
                    </label>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-ink">角色简介（可选）</span>
                    <Input
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                      placeholder="如：在暴雨夜等待末班电车的胶片摄影师"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-ink">外貌特征提示词</span>
                    <Textarea
                      rows={4}
                      value={newPrompt}
                      onChange={(e) => setNewPrompt(e.target.value)}
                      placeholder="例如：East Asian woman in her mid-20s, wet shoulder-length bob hair, trench coat..."
                      className="font-mono text-xs resize-y"
                    />
                  </label>
                </div>
              </ScrollArea>

              <DialogFooter className="bg-surface">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() =>
                    setSelection(
                      characters.length > 0
                        ? { kind: "character", id: characters[0]!.id }
                        : { kind: "style" },
                    )
                  }
                >
                  取消
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => addCharacter.mutate()}
                  disabled={addCharacter.isPending}
                >
                  <Plus className="size-4" />
                  <span>{addCharacter.isPending ? "创建中…" : "创建角色"}</span>
                </Button>
              </DialogFooter>
            </div>
          ) : selectedChar ? (
            <CharacterStudioPane
              projectId={project.id}
              character={selectedChar}
              versions={allVersions.filter((v) => v.entityId === selectedChar.id)}
              versionsLoading={versionsLoading}
              onDeleted={() => setSelection({ kind: "style" })}
            />
          ) : (
            <div className="flex-1 flex items-center justify-center p-6">
              <EmptyState
                icon={<User className="size-6" weight="duotone" />}
                title="选择或新建一位角色"
                description="从左侧选择角色查看定妆立绘，或切换至「全局美术画风」。"
              />
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
