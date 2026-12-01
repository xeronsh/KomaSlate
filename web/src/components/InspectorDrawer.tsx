import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Crosshair,
  FilmStrip,
  FloppyDisk,
  Image,
  LockSimple,
  LockSimpleOpen,
  Sparkle,
  SpeakerHigh,
  Trash,
  X,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import type { AspectRatio, Character, Shot } from "@komaslate/shared";
import { api } from "../lib/api";
import { formatDuration, formatShotCode, mediaUrl } from "../lib/timecode";
import { useStudioStore } from "../stores/studioStore";
import { VersionCompare } from "./VersionCompare";
import {
  Badge,
  Button,
  EmptyState,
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
  Skeleton,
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

  const { data: versions = [], isLoading: versionsLoading } = useQuery({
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
              <Badge variant="neutral" className="font-mono tabular-nums shrink-0">
                {formatDuration(shot.durationSec)}
              </Badge>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <SimpleTooltip content="删除镜头">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => deleteMutation.mutate()}
                  aria-label="删除镜头"
                  className="text-muted hover:text-error"
                >
                  <Trash className="size-4" />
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
                    <X className="size-4" />
                  </Button>
                </SheetClose>
              </SimpleTooltip>
            </div>
          </div>
          <SheetDescription className="sr-only">
            预览镜头媒体、编辑参数、生成素材或对比历史版本
          </SheetDescription>
        </SheetHeader>

        {/* Top 16:9 Media Preview Stage */}
        <div className="shrink-0 bg-sunken border-b border-hairline">
          <div className="relative w-full aspect-video overflow-hidden bg-sunken">
            {previewMode === "video" && vidSrc ? (
              <video
                src={vidSrc}
                controls
                className="h-full w-full object-contain bg-black"
              />
            ) : imgSrc ? (
              <img
                src={imgSrc}
                alt={shot.title || formatShotCode(shot.shotNumber)}
                className="h-full w-full object-contain"
              />
            ) : (
              <EmptyState
                icon={<Image className="size-5" weight="duotone" />}
                title="尚未生成画面"
                description="点击下方「生成首帧」或「生成视频」创建镜头素材"
                className="h-full w-full rounded-none border-0 bg-transparent py-4"
              />
            )}

            {shot.status === "generating" ? (
              <div className="absolute inset-0 bg-black/55 backdrop-blur-sm flex items-center justify-center">
                <Skeleton className="absolute inset-0 rounded-none bg-sunken/40" />
                <Badge
                  variant="amber"
                  className="relative bg-surface-elevated/95 px-2.5 py-1 gap-1.5 shadow-dock"
                >
                  <Crosshair className="size-3.5 animate-spin" />
                  <span>显影生成中…</span>
                </Badge>
              </div>
            ) : null}

            {vidSrc ? (
              <div className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-md border border-hairline bg-dock-bg p-0.5 shadow-specular backdrop-blur-md">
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
            <div className="border-t border-hairline bg-surface/60 px-5 py-2">
              <audio controls src={audSrc} className="h-8 w-full" />
            </div>
          ) : null}

          {/* Tight 3-Action Strip + Lock Toggle */}
          <div className="flex items-center gap-1.5 border-t border-hairline bg-surface px-5 py-2.5">
            <div className="grid flex-1 grid-cols-3 gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  handleAction(
                    () => api.generateShotKeyframe(shot.id),
                    "已加入首帧生成队列",
                  )
                }
              >
                <Sparkle className="size-3.5 text-amber" weight="duotone" />
                <span>生成首帧</span>
              </Button>

              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  handleAction(
                    () => api.generateShotTts(shot.id),
                    "已加入配音合成队列",
                  )
                }
              >
                <SpeakerHigh className="size-3.5 text-info" />
                <span>合成配音</span>
              </Button>

              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  handleAction(
                    () => api.generateShotVideo(shot.id),
                    "已加入视频生成队列",
                  )
                }
              >
                <FilmStrip className="size-3.5 text-success" />
                <span>生成视频</span>
              </Button>
            </div>

            <SimpleTooltip content={shot.locked ? "解锁镜头 (L)" : "锁镜 (L)"}>
              <Button
                variant={shot.locked ? "outline" : "secondary"}
                size="sm"
                aria-pressed={shot.locked}
                onClick={() =>
                  handleAction(
                    () => api.toggleShotLock(shot.id, !shot.locked),
                    shot.locked ? "已解锁镜头" : "已锁定镜头",
                  )
                }
                className={
                  shot.locked
                    ? "shrink-0 border-amber/50 bg-amber-soft text-amber shadow-specular hover:bg-amber-soft"
                    : "shrink-0"
                }
              >
                {shot.locked ? (
                  <LockSimple className="size-3.5" weight="fill" />
                ) : (
                  <LockSimpleOpen className="size-3.5" />
                )}
                <span>{shot.locked ? "已锁" : "锁镜"}</span>
              </Button>
            </SimpleTooltip>
          </div>
        </div>

        {/* Segmented Tabs: 属性编辑 / 版本对比 */}
        <Tabs
          value={inspectorTab}
          onValueChange={(v) => setInspectorTab(v as "edit" | "versions")}
          className="flex flex-1 min-h-0 flex-col"
        >
          <div className="shrink-0 border-b border-hairline px-5 py-2.5">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="edit">属性编辑</TabsTrigger>
              <TabsTrigger value="versions">版本对比</TabsTrigger>
            </TabsList>
          </div>

          <ScrollArea className="flex-1 min-h-0">
            <div className="p-5">
              <TabsContent value="versions" className="mt-0">
                {versionsLoading ? (
                  <div className="flex flex-col gap-3" aria-label="正在加载历史版本">
                    <div className="grid grid-cols-2 gap-3">
                      <Skeleton className="h-9 w-full" />
                      <Skeleton className="h-9 w-full" />
                    </div>
                    <Skeleton className="aspect-video w-full" />
                    <Skeleton className="h-20 w-full" />
                  </div>
                ) : (
                  <VersionCompare
                    versions={versions}
                    aspectRatio={aspectRatio}
                    onRestore={(vid) => restoreMutation.mutate(vid)}
                    restoring={restoreMutation.isPending}
                  />
                )}
              </TabsContent>

              <TabsContent value="edit" className="mt-0 flex flex-col gap-5">
                {/* Basic & Framing Group */}
                <section className="rounded-md bg-sunken/50 p-4 shadow-specular flex flex-col gap-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-medium text-ink">镜头与画面描述</h3>
                    <span className="font-mono text-xs text-muted tabular-nums">
                      {aspectRatio}
                    </span>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-ink">镜头标题</span>
                    <Input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="例如：雨巷开场"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-ink">剧情画面描述</span>
                    <Textarea
                      rows={2}
                      value={sceneDescription}
                      onChange={(e) => setSceneDescription(e.target.value)}
                      className="resize-y"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-sm font-medium text-ink">景别与运镜</span>
                      <Input
                        value={cameraNote}
                        onChange={(e) => setCameraNote(e.target.value)}
                        placeholder="中景 / 缓慢推镜"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-medium text-ink">时长 (s)</span>
                        <Input
                          type="number"
                          min={0.5}
                          step={0.5}
                          value={durationSec}
                          onChange={(e) => setDurationSec(e.target.value)}
                          className="font-mono tabular-nums"
                        />
                      </label>

                      <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-medium text-ink">Seed</span>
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
                </section>

                {/* Prompts & Audio Group */}
                <section className="rounded-md bg-sunken/50 p-4 shadow-specular flex flex-col gap-3.5">
                  <h3 className="text-sm font-medium text-ink">提示词与对白</h3>

                  <label className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-ink">出画提示词</span>
                      <span className="font-mono text-xs text-muted">Visual Prompt</span>
                    </div>
                    <Textarea
                      rows={3}
                      value={visualPrompt}
                      onChange={(e) => setVisualPrompt(e.target.value)}
                      className="font-mono text-xs resize-y"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-ink">动态视频提示词</span>
                      <span className="font-mono text-xs text-muted">Video Prompt</span>
                    </div>
                    <Textarea
                      rows={2}
                      value={videoPrompt}
                      onChange={(e) => setVideoPrompt(e.target.value)}
                      className="font-mono text-xs resize-y"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-ink">对白 / 旁白</span>
                      <span className="text-xs text-muted">用于配音与字幕</span>
                    </div>
                    <Textarea
                      rows={2}
                      value={dialogue}
                      onChange={(e) => setDialogue(e.target.value)}
                      className="resize-y"
                    />
                  </label>
                </section>

                <Separator />

                {/* Character Bindings */}
                <section className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-ink">出场角色绑定</span>
                    <span className="font-mono text-xs text-muted tabular-nums">
                      已选 {characterIds.length}
                    </span>
                  </div>
                  {characters.length === 0 ? (
                    <p className="text-xs text-muted">
                      暂无角色，请先在「角色圣经」中创建角色。
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {characters.map((char) => {
                        const active = characterIds.includes(char.id);
                        return (
                          <Button
                            key={char.id}
                            variant={active ? "outline" : "secondary"}
                            size="sm"
                            aria-pressed={active}
                            onClick={() => toggleCast(char.id)}
                            className={
                              active
                                ? "rounded-full border-amber/50 bg-amber-soft text-amber hover:bg-amber-soft"
                                : "rounded-full text-muted hover:text-ink"
                            }
                          >
                            {char.name}
                          </Button>
                        );
                      })}
                    </div>
                  )}
                </section>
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
                <FloppyDisk className="size-4" />
                <span>{saveShot.isPending ? "保存中…" : "保存修改"}</span>
              </Button>
            </SheetFooter>
          ) : null}
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
