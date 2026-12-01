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
import {
  Badge,
  Button,
  Input,
  ScrollArea,
  Separator,
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SimpleTooltip,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from "./ui";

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
    <Sheet open onOpenChange={(open) => { if (!open) closeDrawer(); }}>
      <SheetContent size="md" showCloseButton={false} aria-label="镜头检查器">
        {/* Header */}
        <SheetHeader className="px-5 py-3 pr-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Badge variant="amber" className="font-mono tabular-nums shrink-0">
                {formatShotCode(shot.shotNumber)}
              </Badge>
              <SheetTitle className="text-md font-semibold truncate">
                {shot.title || "镜头详情"}
              </SheetTitle>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <SimpleTooltip content={shot.locked ? "解锁镜头 (L)" : "锁镜 (L)"}>
                <Button
                  variant={shot.locked ? "outline" : "secondary"}
                  size="sm"
                  onClick={() =>
                    handleAction(
                      () => api.toggleShotLock(shot.id, !shot.locked),
                      shot.locked ? "已解锁镜头" : "已锁定镜头",
                    )
                  }
                  className={
                    shot.locked
                      ? "border-amber/50 bg-amber-soft text-amber hover:bg-amber-soft"
                      : undefined
                  }
                >
                  {shot.locked ? (
                    <Lock className="size-3.5" strokeWidth={1.5} />
                  ) : (
                    <LockOpen className="size-3.5" strokeWidth={1.5} />
                  )}
                  <span>{shot.locked ? "已锁" : "锁镜"}</span>
                </Button>
              </SimpleTooltip>

              <SimpleTooltip content="删除镜头">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => deleteMutation.mutate()}
                  aria-label="删除镜头"
                  className="text-muted hover:text-error"
                >
                  <Trash2 className="size-4" strokeWidth={1.5} />
                </Button>
              </SimpleTooltip>

              <SimpleTooltip content="关闭 (Esc)">
                <SheetClose asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="关闭镜头检查器"
                    className="text-muted hover:text-ink"
                  >
                    <X className="size-4" strokeWidth={1.5} />
                  </Button>
                </SheetClose>
              </SimpleTooltip>
            </div>
          </div>
          <SheetDescription className="sr-only">
            编辑镜头参数、生成媒体或对比历史版本
          </SheetDescription>
        </SheetHeader>

        {/* Tabs */}
        <Tabs
          value={inspectorTab}
          onValueChange={(v) => setInspectorTab(v as "edit" | "versions")}
          className="flex flex-1 min-h-0 flex-col"
        >
          <div className="shrink-0 border-b border-hairline px-5 py-2">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="edit">属性编辑</TabsTrigger>
              <TabsTrigger value="versions">版本历史</TabsTrigger>
            </TabsList>
          </div>

          <ScrollArea className="flex-1 min-h-0">
            <div className="p-5">
              <TabsContent value="versions" className="mt-0">
                <VersionCompare
                  versions={versions}
                  aspectRatio={aspectRatio}
                  onRestore={(vid) => restoreMutation.mutate(vid)}
                  restoring={restoreMutation.isPending}
                />
              </TabsContent>

              <TabsContent value="edit" className="mt-0 flex flex-col gap-4">
                {/* Media Preview */}
                <div className="flex flex-col gap-2.5">
                  <div
                    className="relative w-full rounded-md border border-hairline bg-sunken overflow-hidden"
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
                      <div className="absolute top-2 right-2 flex items-center gap-1 rounded-md bg-ground/85 border border-hairline p-0.5">
                        <Button
                          variant={previewMode === "image" ? "primary" : "ghost"}
                          size="sm"
                          onClick={() => setPreviewMode("image")}
                          className="h-6 px-2 text-xs"
                        >
                          首帧
                        </Button>
                        <Button
                          variant={previewMode === "video" ? "primary" : "ghost"}
                          size="sm"
                          onClick={() => setPreviewMode("video")}
                          className="h-6 px-2 text-xs"
                        >
                          视频
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  {audSrc ? (
                    <audio controls src={audSrc} className="w-full h-8" />
                  ) : null}

                  {/* Inline Generate Actions */}
                  <div className="grid grid-cols-3 gap-2">
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() =>
                        handleAction(
                          () => api.generateShotKeyframe(shot.id),
                          "已加入首帧生成队列",
                        )
                      }
                    >
                      <Sparkles className="size-3.5 text-amber" strokeWidth={1.5} />
                      <span>生成首帧</span>
                    </Button>

                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() =>
                        handleAction(
                          () => api.generateShotTts(shot.id),
                          "已加入配音合成队列",
                        )
                      }
                    >
                      <Volume2 className="size-3.5 text-info" strokeWidth={1.5} />
                      <span>合成配音</span>
                    </Button>

                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() =>
                        handleAction(
                          () => api.generateShotVideo(shot.id),
                          "已加入视频生成队列",
                        )
                      }
                    >
                      <Film className="size-3.5 text-success" strokeWidth={1.5} />
                      <span>生成视频</span>
                    </Button>
                  </div>
                </div>

                <Separator />

                {/* Editable Fields */}
                <div className="flex flex-col gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="text-xs text-muted">镜头标题</span>
                    <Input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-xs text-muted">剧情画面描述</span>
                    <Textarea
                      rows={2}
                      value={sceneDescription}
                      onChange={(e) => setSceneDescription(e.target.value)}
                      className="resize-y"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-xs text-muted">出画提示词 (Visual Prompt)</span>
                    <Textarea
                      rows={3}
                      value={visualPrompt}
                      onChange={(e) => setVisualPrompt(e.target.value)}
                      className="font-mono text-xs resize-y"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-muted">景别与运镜 (Camera)</span>
                      <Input
                        value={cameraNote}
                        onChange={(e) => setCameraNote(e.target.value)}
                        placeholder="中景 / 缓慢推镜"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-xs text-muted">时长 (秒)</span>
                        <Input
                          type="number"
                          min={0.5}
                          step={0.5}
                          value={durationSec}
                          onChange={(e) => setDurationSec(e.target.value)}
                          className="font-mono tabular-nums"
                        />
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="text-xs text-muted">Seed</span>
                        <Input
                          type="number"
                          value={seed}
                          onChange={(e) => setSeed(e.target.value)}
                          placeholder="随机"
                          className="font-mono tabular-nums"
                        />
                      </label>
                    </div>
                  </div>

                  <label className="flex flex-col gap-1">
                    <span className="text-xs text-muted">动态视频提示词 (Video Prompt)</span>
                    <Textarea
                      rows={2}
                      value={videoPrompt}
                      onChange={(e) => setVideoPrompt(e.target.value)}
                      className="font-mono text-xs resize-y"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-xs text-muted">对白 / 旁白 (TTS 文本)</span>
                    <Textarea
                      rows={2}
                      value={dialogue}
                      onChange={(e) => setDialogue(e.target.value)}
                      className="resize-y"
                    />
                  </label>

                  <Separator />

                  {/* Character Bindings */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs text-muted">出场角色绑定</span>
                    {characters.length === 0 ? (
                      <span className="text-xs text-muted">
                        暂无角色，请先在「角色圣经」中创建角色。
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {characters.map((char) => {
                          const active = characterIds.includes(char.id);
                          return (
                            <Button
                              key={char.id}
                              variant="ghost"
                              size="sm"
                              aria-pressed={active}
                              onClick={() => toggleCast(char.id)}
                              className="h-auto p-0 hover:bg-transparent"
                            >
                              <Badge
                                variant={active ? "amber" : "neutral"}
                                className="px-2.5 py-1 transition-colors hover:border-border-strong"
                              >
                                {char.name}
                              </Badge>
                            </Button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </TabsContent>
            </div>
          </ScrollArea>

          {/* Footer Save */}
          {inspectorTab === "edit" ? (
            <SheetFooter>
              <Button
                variant="primary"
                size="md"
                onClick={() => saveShot.mutate()}
                disabled={saveShot.isPending}
              >
                <Save className="size-4" strokeWidth={1.5} />
                <span>{saveShot.isPending ? "保存中…" : "保存镜头修改"}</span>
              </Button>
            </SheetFooter>
          ) : null}
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
