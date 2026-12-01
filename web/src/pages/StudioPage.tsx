import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { Shot } from "@komaslate/shared";
import { api } from "../lib/api";
import { isEditableTarget } from "../lib/shortcuts";
import { useProjectWebSocket } from "../lib/ws";
import { useStudioStore } from "../stores/studioStore";
import { TopBar, type BatchKind } from "../components/TopBar";
import { ContactSheet } from "../components/ContactSheet";
import { AnimaticRail } from "../components/AnimaticRail";
import { InspectorDrawer } from "../components/InspectorDrawer";
import { CastDrawer } from "../components/CastDrawer";
import { CopilotDrawer } from "../components/CopilotDrawer";
import { SettingsDrawer } from "../components/SettingsDrawer";
import { ExportModal } from "../components/ExportModal";
import { CommandPalette, type CommandPaletteAction } from "../components/CommandPalette";
import { TheaterPreviewModal } from "../components/TheaterPreviewModal";
import { EmptyState } from "../components/ui";

export interface ShortcutHandlers {
  toggleAnimatic: () => void;
  stepShot: (delta: -1 | 1) => void;
  retakeSelected: () => void;
  toggleLockSelected: () => void;
  toggleCopilot: () => void;
  toggleCommandPalette?: () => void;
  closeDrawer: () => void;
  isOverlayOpen?: boolean;
}

/**
 * Studio keyboard shortcut dispatcher.
 * Strictly ignores all shortcuts when focus is inside input/textarea/select/contenteditable.
 */
export function handleStudioKeyDown(
  event: KeyboardEvent,
  handlers: ShortcutHandlers,
): void {
  if (isEditableTarget(event.target)) {
    return;
  }

  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    if (handlers.toggleCommandPalette) {
      handlers.toggleCommandPalette();
    } else {
      handlers.toggleCopilot();
    }
    return;
  }

  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "j") {
    event.preventDefault();
    handlers.toggleCopilot();
    return;
  }

  if (event.metaKey || event.ctrlKey || event.altKey) {
    return;
  }

  if (handlers.isOverlayOpen) {
    return;
  }

  switch (event.key) {
    case " ": {
      event.preventDefault();
      handlers.toggleAnimatic();
      break;
    }
    case "ArrowLeft": {
      event.preventDefault();
      handlers.stepShot(-1);
      break;
    }
    case "ArrowRight": {
      event.preventDefault();
      handlers.stepShot(1);
      break;
    }
    case "r":
    case "R": {
      event.preventDefault();
      handlers.retakeSelected();
      break;
    }
    case "l":
    case "L": {
      event.preventDefault();
      handlers.toggleLockSelected();
      break;
    }
    case "Escape": {
      event.preventDefault();
      handlers.closeDrawer();
      break;
    }
  }
}

export function StudioPage() {
  const { id: projectId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const selectedShotId = useStudioStore((s) => s.selectedShotId);
  const selectShot = useStudioStore((s) => s.selectShot);
  const activeDrawer = useStudioStore((s) => s.activeDrawer);
  const openDrawer = useStudioStore((s) => s.openDrawer);
  const closeDrawer = useStudioStore((s) => s.closeDrawer);
  const animatic = useStudioStore((s) => s.animatic);
  const toggleAnimaticPlay = useStudioStore((s) => s.toggleAnimaticPlay);
  const setAnimatic = useStudioStore((s) => s.setAnimatic);
  const activeJobs = useStudioStore((s) => s.activeJobs);
  const upsertJob = useStudioStore((s) => s.upsertJob);
  const toggleTheme = useStudioStore((s) => s.toggleTheme);
  const resetStudioUi = useStudioStore((s) => s.resetStudioUi);

  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [theaterOpen, setTheaterOpen] = useState(false);

  useEffect(() => {
    resetStudioUi();
    setCommandPaletteOpen(false);
    setTheaterOpen(false);
  }, [projectId, resetStudioUi]);

  useProjectWebSocket(projectId);

  const { data, isLoading, error } = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => api.getProject(projectId!),
    enabled: Boolean(projectId),
  });

  const shots = useMemo(
    () => [...(data?.shots ?? [])].sort((a, b) => a.sortOrder - b.sortOrder),
    [data?.shots],
  );
  const characters = data?.characters ?? [];
  const project = data?.project;

  const selectedShot = useMemo(
    () => shots.find((s) => s.id === selectedShotId) ?? null,
    [shots, selectedShotId],
  );

  const runningJob = useMemo(() => {
    const all = [
      ...Object.values(activeJobs),
      ...(data?.jobs ?? []),
    ].filter(
      (j) =>
        j.projectId === projectId &&
        (j.status === "running" || j.status === "queued"),
    );
    return all[0] ?? null;
  }, [activeJobs, data?.jobs, projectId]);

  const handlePlan = async () => {
    if (!projectId) return;
    try {
      const res = (await api.planProject(projectId, { preserveLocked: true })) as {
        job?: { id: string };
      };
      if (res && "job" in res && res.job) upsertJob(res.job as never);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success("正在生成分镜计划");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "生成分镜计划失败");
    }
  };

  const handleBatch = async (kind: BatchKind) => {
    if (!projectId) return;
    try {
      const res = (await api.batchProject(projectId, kind)) as {
        job?: { id: string };
      };
      if (res && "job" in res && res.job) upsertJob(res.job as never);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success("已加入批量生成队列");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "批量生成失败");
    }
  };

  const handleAddShot = async () => {
    if (!projectId) return;
    try {
      const created = await api.createShot(projectId, {
        title: `镜头 ${shots.length + 1}`,
        sceneDescription: "新镜头画面描述",
        durationSec: 3,
      });
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      selectShot(created.id, true);
      openDrawer("inspector", "edit");
      toast.success("已新增镜头");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "新增镜头失败");
    }
  };

  const handleReorderShots = async (shotIds: string[]) => {
    if (!projectId) return;
    try {
      await api.reorderShots(projectId, shotIds);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success("镜头顺序已更新");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "排序失败");
    }
  };

  const handleRetakeKeyframe = async (shot: Shot) => {
    try {
      const res = (await api.generateShotKeyframe(shot.id)) as {
        job?: { id: string };
      };
      if (res && "job" in res && res.job) upsertJob(res.job as never);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success("已加入首帧重绘队列");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "重绘失败");
    }
  };

  const handleGenerateVideo = async (shot: Shot) => {
    try {
      const res = (await api.generateShotVideo(shot.id)) as {
        job?: { id: string };
      };
      if (res && "job" in res && res.job) upsertJob(res.job as never);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success("已加入视频生成队列");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "转视频失败");
    }
  };

  const handleToggleLock = async (shot: Shot) => {
    try {
      await api.toggleShotLock(shot.id, !shot.locked);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success(shot.locked ? "已解锁镜头" : "已锁定镜头");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "锁镜切换失败");
    }
  };

  const openTheaterAtShot = (shot?: Shot | null) => {
    const targetId = shot?.id ?? selectedShotId ?? animatic.currentShotId ?? shots[0]?.id ?? null;
    if (!targetId) {
      toast.info("暂无可供预演的镜头");
      return;
    }
    setAnimatic({ playing: false, currentShotId: targetId, elapsedInShotSec: 0 });
    selectShot(targetId, false);
    setTheaterOpen(true);
  };

  const handleCommandAction = (action: CommandPaletteAction) => {
    switch (action) {
      case "new-shot":
        void handleAddShot();
        break;
      case "batch-keyframes":
        void handleBatch("keyframes");
        break;
      case "batch-tts":
        void handleBatch("tts");
        break;
      case "batch-videos":
        void handleBatch("videos");
        break;
      case "theater":
        openTheaterAtShot(selectedShot);
        break;
      case "export":
        openDrawer("export");
        break;
      case "copilot":
        openDrawer("copilot");
        break;
      case "settings":
        openDrawer("settings");
        break;
      case "theme":
        toggleTheme();
        break;
      case "home":
        navigate("/");
        break;
    }
  };

  // Global keyboard shortcuts with strict input/textarea/select & modal/drawer guards
  useEffect(() => {
    const isOverlayOpen =
      commandPaletteOpen || theaterOpen || activeDrawer !== "none";

    const onKeyDown = (event: KeyboardEvent) => {
      handleStudioKeyDown(event, {
        toggleAnimatic: () => toggleAnimaticPlay(shots[0]?.id ?? null),
        stepShot: (delta) => {
          if (shots.length === 0) return;
          const idx = shots.findIndex((s) => s.id === selectedShotId);
          const nextIdx =
            idx < 0
              ? 0
              : Math.max(0, Math.min(shots.length - 1, idx + delta));
          const target = shots[nextIdx];
          if (target) {
            selectShot(target.id, false);
            setAnimatic({ currentShotId: target.id, elapsedInShotSec: 0 });
          }
        },
        retakeSelected: () => {
          if (selectedShot) void handleRetakeKeyframe(selectedShot);
        },
        toggleLockSelected: () => {
          if (selectedShot) void handleToggleLock(selectedShot);
        },
        toggleCopilot: () => {
          openDrawer(activeDrawer === "copilot" ? "none" : "copilot");
        },
        toggleCommandPalette: () => {
          setCommandPaletteOpen((v) => !v);
        },
        closeDrawer: () => {
          closeDrawer();
        },
        isOverlayOpen,
      });
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    shots,
    selectedShotId,
    selectedShot,
    activeDrawer,
    commandPaletteOpen,
    theaterOpen,
    toggleAnimaticPlay,
    selectShot,
    setAnimatic,
    openDrawer,
    closeDrawer,
  ]);

  if (isLoading) {
    return (
      <div className="h-screen flex flex-col bg-ground text-ink">
        <TopBar mode="studio" />
        <div className="flex-1 flex items-center justify-center p-5">
          <div className="flex items-center gap-2 text-sm text-muted">
            <Loader2 className="size-4 animate-spin text-amber" strokeWidth={1.5} />
            <span>正在打开摄影暗房…</span>
          </div>
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="h-screen flex flex-col bg-ground text-ink">
        <TopBar mode="studio" />
        <div className="flex-1 flex items-center justify-center p-5">
          <EmptyState
            icon={<AlertCircle className="size-5 text-error" strokeWidth={1.5} />}
            title="无法加载该项目"
            description={error instanceof Error ? error.message : "项目不存在或服务未启动"}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-ground text-ink overflow-hidden">
      <TopBar
        mode="studio"
        project={project}
        characterCount={characters.length}
        activeJob={runningJob}
        onPlan={handlePlan}
        onBatch={handleBatch}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
      />

      <ContactSheet
        aspectRatio={project.aspectRatio}
        shots={shots}
        characters={characters}
        onAddShot={handleAddShot}
        onReorderShots={handleReorderShots}
        onRetakeKeyframe={handleRetakeKeyframe}
        onGenerateVideo={handleGenerateVideo}
        onToggleLock={handleToggleLock}
        onOpenTheater={openTheaterAtShot}
      />

      <AnimaticRail
        shots={shots}
        theaterOpen={theaterOpen}
        onOpenTheater={() => openTheaterAtShot()}
      />

      <CommandPalette
        open={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
        shots={shots}
        characters={characters}
        onSelectShot={(shotId) => {
          selectShot(shotId, true);
          openDrawer("inspector", "edit");
        }}
        onOpenCast={() => openDrawer("cast")}
        onAction={handleCommandAction}
      />

      <TheaterPreviewModal
        open={theaterOpen}
        onOpenChange={setTheaterOpen}
        shots={shots}
        characters={characters}
        aspectRatio={project.aspectRatio}
        initialShotId={selectedShotId ?? animatic.currentShotId ?? shots[0]?.id ?? null}
        onSelectShot={(id) => selectShot(id, false)}
        onRetakeKeyframe={handleRetakeKeyframe}
        onToggleLock={handleToggleLock}
      />

      {activeDrawer === "inspector" && selectedShot ? (
        <InspectorDrawer
          projectId={project.id}
          aspectRatio={project.aspectRatio}
          shot={selectedShot}
          characters={characters}
        />
      ) : null}

      {activeDrawer === "cast" ? (
        <CastDrawer project={project} characters={characters} />
      ) : null}

      {activeDrawer === "copilot" ? <CopilotDrawer projectId={project.id} /> : null}

      {activeDrawer === "settings" ? <SettingsDrawer /> : null}

      {activeDrawer === "export" ? <ExportModal project={project} /> : null}
    </div>
  );
}
