import { useEffect, useMemo } from "react";
import { useParams } from "react-router-dom";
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
import { EmptyState } from "../components/ui";

export interface ShortcutHandlers {
  toggleAnimatic: () => void;
  stepShot: (delta: -1 | 1) => void;
  retakeSelected: () => void;
  toggleLockSelected: () => void;
  toggleCopilot: () => void;
  closeDrawer: () => void;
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
    handlers.toggleCopilot();
    return;
  }

  if (event.metaKey || event.ctrlKey || event.altKey) {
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
  const queryClient = useQueryClient();

  const selectedShotId = useStudioStore((s) => s.selectedShotId);
  const selectShot = useStudioStore((s) => s.selectShot);
  const activeDrawer = useStudioStore((s) => s.activeDrawer);
  const openDrawer = useStudioStore((s) => s.openDrawer);
  const closeDrawer = useStudioStore((s) => s.closeDrawer);
  const toggleAnimaticPlay = useStudioStore((s) => s.toggleAnimaticPlay);
  const setAnimatic = useStudioStore((s) => s.setAnimatic);
  const activeJobs = useStudioStore((s) => s.activeJobs);
  const upsertJob = useStudioStore((s) => s.upsertJob);
  const resetStudioUi = useStudioStore((s) => s.resetStudioUi);

  useEffect(() => {
    resetStudioUi();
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

  // Global keyboard shortcuts with strict input/textarea/select guard
  useEffect(() => {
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
        closeDrawer: () => {
          closeDrawer();
        },
      });
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    shots,
    selectedShotId,
    selectedShot,
    activeDrawer,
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
      />

      <AnimaticRail shots={shots} />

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
