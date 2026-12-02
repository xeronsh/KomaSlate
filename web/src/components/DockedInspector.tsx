import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowClockwise,
  FilmSlate,
  FilmStrip,
  LockSimple,
  LockSimpleOpen,
  SpeakerHigh,
  Trash,
  X,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import type { AspectRatio, Character, Shot } from "@komaslate/shared";
import { api } from "../lib/api";
import { formatDuration, formatShotCode } from "../lib/timecode";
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
  SheetTitle,
  SimpleTooltip,
  Skeleton,
  Slider,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from "./ui";

type SaveStatus = "saved" | "unsaved" | "saving";

interface ShotDraft {
  title: string;
  sceneDescription: string;
  visualPrompt: string;
  cameraNote: string;
  dialogue: string;
  durationSec: number;
  characterIds: string[];
}

function draftFromShot(shot: Shot): ShotDraft {
  return {
    title: shot.title,
    sceneDescription: shot.sceneDescription,
    visualPrompt: shot.visualPrompt,
    cameraNote: shot.cameraNote,
    dialogue: shot.dialogue,
    durationSec: Math.min(15, Math.max(1, Number(shot.durationSec) || 3)),
    characterIds: [...shot.characterIds],
  };
}

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return true;
    }
    return window.matchMedia("(min-width: 1024px)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mql = window.matchMedia("(min-width: 1024px)");
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return isDesktop;
}

interface DockedInspectorProps {
  projectId: string;
  aspectRatio: AspectRatio;
  shot: Shot | null;
  characters: Character[];
}

interface InspectorBodyProps {
  projectId: string;
  aspectRatio: AspectRatio;
  shot: Shot | null;
  characters: Character[];
  inSheet?: boolean;
}

function InspectorBody({
  projectId,
  aspectRatio,
  shot,
  characters,
  inSheet = false,
}: InspectorBodyProps) {
  const queryClient = useQueryClient();
  const closeDrawer = useStudioStore((s) => s.closeDrawer);
  const selectShot = useStudioStore((s) => s.selectShot);
  const inspectorTab = useStudioStore((s) => s.inspectorTab);
  const setInspectorTab = useStudioStore((s) => s.setInspectorTab);
  const upsertJob = useStudioStore((s) => s.upsertJob);

  const [draft, setDraft] = useState<ShotDraft>(() =>
    shot
      ? draftFromShot(shot)
      : {
          title: "",
          sceneDescription: "",
          visualPrompt: "",
          cameraNote: "",
          dialogue: "",
          durationSec: 3,
          characterIds: [],
        },
  );
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");

  const activeShotIdRef = useRef<string | null>(shot?.id ?? null);
  const dirtyRef = useRef(false);
  const editSeqRef = useRef(0);
  const debounceTimerRef = useRef<number | null>(null);
  const pendingPayloadRef = useRef<{ shotId: string; draft: ShotDraft } | null>(null);

  const flushPendingSave = async (target: { shotId: string; draft: ShotDraft }) => {
    const seqAtDispatch = editSeqRef.current;
    setSaveStatus("saving");
    try {
      await api.updateShot(target.shotId, {
        title: target.draft.title.trim(),
        sceneDescription: target.draft.sceneDescription.trim(),
        visualPrompt: target.draft.visualPrompt.trim(),
        cameraNote: target.draft.cameraNote.trim(),
        dialogue: target.draft.dialogue.trim(),
        durationSec: Math.min(15, Math.max(1, target.draft.durationSec)),
        characterIds: target.draft.characterIds,
      });
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      if (activeShotIdRef.current === target.shotId && editSeqRef.current === seqAtDispatch) {
        dirtyRef.current = false;
        pendingPayloadRef.current = null;
        setSaveStatus("saved");
      }
    } catch (err) {
      if (activeShotIdRef.current === target.shotId) {
        setSaveStatus("unsaved");
      }
      toast.error(err instanceof Error ? err.message : "自动保存失败");
    }
  };

  // Sync local draft when switching shots or receiving clean server updates
  useEffect(() => {
    const prevShotId = activeShotIdRef.current;
    const nextShotId = shot?.id ?? null;

    if (prevShotId !== nextShotId) {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (pendingPayloadRef.current && dirtyRef.current) {
        const toFlush = pendingPayloadRef.current;
        pendingPayloadRef.current = null;
        dirtyRef.current = false;
        void flushPendingSave(toFlush);
      }

      activeShotIdRef.current = nextShotId;
      dirtyRef.current = false;
      setSaveStatus("saved");
      if (shot) {
        setDraft(draftFromShot(shot));
      }
      return;
    }

    if (shot && !dirtyRef.current) {
      setDraft(draftFromShot(shot));
    }
  }, [shot]);

  // Flush any pending unsaved changes on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      if (pendingPayloadRef.current && dirtyRef.current) {
        void api.updateShot(pendingPayloadRef.current.shotId, {
          title: pendingPayloadRef.current.draft.title.trim(),
          sceneDescription: pendingPayloadRef.current.draft.sceneDescription.trim(),
          visualPrompt: pendingPayloadRef.current.draft.visualPrompt.trim(),
          cameraNote: pendingPayloadRef.current.draft.cameraNote.trim(),
          dialogue: pendingPayloadRef.current.draft.dialogue.trim(),
          durationSec: Math.min(15, Math.max(1, pendingPayloadRef.current.draft.durationSec)),
          characterIds: pendingPayloadRef.current.draft.characterIds,
        });
      }
    };
  }, []);

  const updateDraft = (updater: (prev: ShotDraft) => ShotDraft) => {
    if (!shot) return;
    const targetShotId = shot.id;
    setDraft((prev) => {
      const next = updater(prev);
      editSeqRef.current += 1;
      dirtyRef.current = true;
      pendingPayloadRef.current = { shotId: targetShotId, draft: next };
      setSaveStatus("unsaved");

      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        if (pendingPayloadRef.current) {
          void flushPendingSave(pendingPayloadRef.current);
        }
      }, 600);

      return next;
    });
  };

  const { data: versions = [], isLoading: versionsLoading } = useQuery({
    queryKey: ["versions", projectId, "shot", shot?.id ?? "none"],
    queryFn: () =>
      api.listVersions(projectId, { entityType: "shot", entityId: shot!.id }),
    enabled: Boolean(shot?.id),
  });

  const handleAction = async (fn: () => Promise<unknown>, label: string) => {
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
      dirtyRef.current = false;
      pendingPayloadRef.current = null;
      setSaveStatus("saved");
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      if (shot) {
        queryClient.invalidateQueries({
          queryKey: ["versions", projectId, "shot", shot.id],
        });
      }
      toast.success("已恢复到选定版本");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "恢复失败"),
  });

  const deleteMutation = useMutation({
    mutationFn: (shotId: string) => api.deleteShot(shotId),
    onSuccess: () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      dirtyRef.current = false;
      pendingPayloadRef.current = null;
      selectShot(null, false);
      if (inSheet) closeDrawer();
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success("镜头已删除");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "删除失败"),
  });

  const saveStatusText = useMemo(() => {
    switch (saveStatus) {
      case "saving":
        return "保存中…";
      case "unsaved":
        return "未保存";
      case "saved":
      default:
        return "已自动保存";
    }
  }, [saveStatus]);

  if (!shot) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <EmptyState
          icon={<FilmSlate className="size-5" weight="duotone" />}
          title="未选择镜头"
          description="点击胶片轨或灯箱中的镜头，即可在此调整参数与对比历史版本。"
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Inspector Header */}
      <div className="shrink-0 h-12 px-4 border-b border-hairline flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Badge variant="neutral" className="font-mono tabular-nums shrink-0">
            {formatShotCode(shot.shotNumber)}
          </Badge>

          <SimpleTooltip content={shot.locked ? "解锁镜头 (L)" : "锁镜 (L)"}>
            <Button
              variant={shot.locked ? "outline" : "ghost"}
              size="icon-sm"
              aria-pressed={shot.locked}
              aria-label={shot.locked ? "解锁镜头" : "锁镜"}
              onClick={() =>
                handleAction(
                  () => api.toggleShotLock(shot.id, !shot.locked),
                  shot.locked ? "已解锁镜头" : "已锁定镜头",
                )
              }
              className={
                shot.locked
                  ? "border-[var(--ks-amber)] bg-amber-soft text-amber hover:bg-amber-soft"
                  : "text-muted hover:text-ink"
              }
            >
              {shot.locked ? (
                <LockSimple className="size-3.5" weight="fill" />
              ) : (
                <LockSimpleOpen className="size-3.5" />
              )}
            </Button>
          </SimpleTooltip>

          <span
            className={`text-xs truncate ${
              saveStatus === "unsaved"
                ? "text-amber"
                : saveStatus === "saving"
                  ? "text-ink"
                  : "text-muted"
            }`}
          >
            {saveStatusText}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <SimpleTooltip content="删除镜头">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => deleteMutation.mutate(shot.id)}
              disabled={deleteMutation.isPending}
              aria-label="删除镜头"
              className="text-muted hover:text-error"
            >
              <Trash className="size-4" />
            </Button>
          </SimpleTooltip>

          {inSheet ? (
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
          ) : null}
        </div>
      </div>

      {/* Top 3-Button Studio Generation Bar */}
      <div className="shrink-0 px-4 py-2.5 border-b border-hairline bg-ground/40 grid grid-cols-3 gap-1.5">
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            handleAction(() => api.generateShotKeyframe(shot.id), "已加入首帧生成队列")
          }
          className="px-2"
        >
          <ArrowClockwise className="size-3.5 text-muted" />
          <span>重绘首帧</span>
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            handleAction(() => api.generateShotTts(shot.id), "已加入配音合成队列")
          }
          className="px-2"
        >
          <SpeakerHigh className="size-3.5 text-muted" />
          <span>合成配音</span>
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            handleAction(() => api.generateShotVideo(shot.id), "已加入视频生成队列")
          }
          className="px-2"
        >
          <FilmStrip className="size-3.5 text-muted" />
          <span>生成视频</span>
        </Button>
      </div>

      {/* Radix Tabs: 镜头参数 | 版本对比 (N) */}
      <Tabs
        value={inspectorTab}
        onValueChange={(v) => setInspectorTab(v as "edit" | "versions")}
        className="flex flex-1 min-h-0 flex-col"
      >
        <div className="shrink-0 px-4">
          <TabsList className="w-full">
            <TabsTrigger value="edit">镜头参数</TabsTrigger>
            <TabsTrigger value="versions" className="tabular-nums">
              版本对比 ({versions.length})
            </TabsTrigger>
          </TabsList>
        </div>

        <ScrollArea className="flex-1 min-h-0">
          <div className="p-4">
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

            <TabsContent value="edit" className="mt-0 flex flex-col gap-4">
              <div className="flex items-center justify-between text-xs font-medium text-subtle">
                <span>镜头与画面</span>
                <span className="font-mono">VISUAL</span>
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted">镜头标题</span>
                <Input
                  size="sm"
                  value={draft.title}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, title: e.target.value }))
                  }
                  placeholder="例如：雨巷开场"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted">剧情画面描述</span>
                <Textarea
                  rows={3}
                  value={draft.sceneDescription}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      sceneDescription: e.target.value,
                    }))
                  }
                  className="text-xs resize-y"
                  placeholder="描述画面中的主体、动作与氛围"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-muted">出画提示词</span>
                  <span className="font-mono text-xs text-subtle">Visual Prompt</span>
                </div>
                <Textarea
                  rows={3}
                  value={draft.visualPrompt}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, visualPrompt: e.target.value }))
                  }
                  className="font-mono text-xs resize-y"
                  placeholder="English or Chinese image prompt"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted">景别与运镜</span>
                <Input
                  size="sm"
                  value={draft.cameraNote}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, cameraNote: e.target.value }))
                  }
                  placeholder="中景 / 缓慢推镜"
                />
              </label>

              <div className="border-t border-hairline pt-4 flex items-center justify-between text-xs font-medium text-subtle">
                <span>对白与节奏</span>
                <span className="font-mono">AUDIO &amp; PACING</span>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted">对白 / 旁白</span>
                <Textarea
                  rows={2}
                  value={draft.dialogue}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, dialogue: e.target.value }))
                  }
                  className="text-xs resize-y"
                  placeholder="用于配音合成与字幕"
                />
              </label>

              {/* Duration Slider (1s - 15s) */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted">镜头时长</span>
                  <span className="font-mono text-xs font-medium text-ink tabular-nums">
                    {formatDuration(draft.durationSec)}
                  </span>
                </div>
                <Slider
                  aria-label="镜头时长"
                  min={1}
                  max={15}
                  step={0.5}
                  value={[draft.durationSec]}
                  onValueChange={([val]) => {
                    if (val !== undefined) {
                      updateDraft((prev) => ({ ...prev, durationSec: val }));
                    }
                  }}
                />
              </div>

              <Separator />

              {/* Toggleable Character Binding Pills */}
              <section className="border-t border-hairline pt-4 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-subtle">出场角色</span>
                  <span className="font-mono text-xs text-subtle tabular-nums">
                    已选 {draft.characterIds.length}
                  </span>
                </div>

                {characters.length === 0 ? (
                  <p className="text-xs text-muted">
                    暂无角色，请先在「角色」抽屉中创建角色。
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {characters.map((char) => {
                      const active = draft.characterIds.includes(char.id);
                      return (
                        <Button
                          key={char.id}
                          variant={active ? "primary" : "secondary"}
                          size="sm"
                          aria-pressed={active}
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              characterIds: prev.characterIds.includes(char.id)
                                ? prev.characterIds.filter((id) => id !== char.id)
                                : [...prev.characterIds, char.id],
                            }))
                          }
                          className={
                            active
                              ? "rounded-full"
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
      </Tabs>
    </div>
  );
}

export function DockedInspector({
  projectId,
  aspectRatio,
  shot,
  characters,
}: DockedInspectorProps) {
  const inspectorDocked = useStudioStore((s) => s.inspectorDocked);
  const activeDrawer = useStudioStore((s) => s.activeDrawer);
  const closeDrawer = useStudioStore((s) => s.closeDrawer);
  const isDesktop = useIsDesktop();

  if (isDesktop) {
    if (inspectorDocked) {
      return (
        <aside
          aria-label="镜头检查器"
          className="hidden lg:flex w-[348px] shrink-0 border-l border-hairline bg-surface flex-col h-full overflow-hidden"
        >
          <InspectorBody
            projectId={projectId}
            aspectRatio={aspectRatio}
            shot={shot}
            characters={characters}
          />
        </aside>
      );
    }

    return (
      <Sheet
        open={activeDrawer === "inspector" && Boolean(shot)}
        onOpenChange={(open) => {
          if (!open) closeDrawer();
        }}
      >
        <SheetContent size="md" showCloseButton={false} aria-label="镜头检查器">
          <SheetTitle className="sr-only">镜头检查器</SheetTitle>
          <SheetDescription className="sr-only">
            编辑镜头参数、生成素材或对比历史版本
          </SheetDescription>
          <InspectorBody
            projectId={projectId}
            aspectRatio={aspectRatio}
            shot={shot}
            characters={characters}
            inSheet
          />
        </SheetContent>
      </Sheet>
    );
  }

  // <lg viewports: fallback to Radix Sheet when user triggers inspector drawer
  return (
    <Sheet
      open={activeDrawer === "inspector" && Boolean(shot)}
      onOpenChange={(open) => {
        if (!open) closeDrawer();
      }}
    >
      <SheetContent size="md" showCloseButton={false} aria-label="镜头检查器">
        <SheetTitle className="sr-only">镜头检查器</SheetTitle>
        <SheetDescription className="sr-only">
          编辑镜头参数、生成素材或对比历史版本
        </SheetDescription>
        <InspectorBody
          projectId={projectId}
          aspectRatio={aspectRatio}
          shot={shot}
          characters={characters}
          inSheet
        />
      </SheetContent>
    </Sheet>
  );
}
