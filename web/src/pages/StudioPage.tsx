import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { WarningCircle } from "@phosphor-icons/react";
import { toast } from "sonner";
import type { Shot } from "@komaslate/shared";
import { api } from "../lib/api";
import { playClapperSnap } from "../lib/clapperAudio";
import { isEditableTarget } from "../lib/shortcuts";
import { useProjectWebSocket } from "../lib/ws";
import { useStudioStore } from "../stores/studioStore";
import { TopBar, type BatchKind } from "../components/TopBar";
import { MonitorStage } from "../components/MonitorStage";
import { FilmstripTrack } from "../components/FilmstripTrack";
import { DockedInspector } from "../components/DockedInspector";
import { ContactSheet } from "../components/ContactSheet";
import { ContactSheetModal, type ContactSheetTab } from "../components/ContactSheetModal";
import { AnimaticRail } from "../components/AnimaticRail";
import { CastDrawer } from "../components/CastDrawer";
import { CopilotDrawer } from "../components/CopilotDrawer";
import { SettingsDrawer } from "../components/SettingsDrawer";
import { ExportModal } from "../components/ExportModal";
import { ClapperOverlay } from "../components/ClapperOverlay";
import { CommandPalette, type CommandPaletteAction } from "../components/CommandPalette";
import { TheaterPreviewModal } from "../components/TheaterPreviewModal";
import { EmptyState, StudioSkeleton } from "../components/ui";

const KONAMI_SEQUENCE = [
  "ArrowUp",
  "ArrowUp",
  "ArrowDown",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowLeft",
  "ArrowRight",
  "b",
  "a",
] as const;

export interface ShortcutHandlers {
  toggleAnimatic: () => void;
  stepShot: (delta: -1 | 1) => void;
  retakeSelected: () => void;
  toggleLockSelected: () => void;
  toggleCopilot: () => void;
  toggleCommandPalette?: () => void;
  triggerClapper?: () => void;
  toggleDirectorGuides?: () => void;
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

  if (event.shiftKey && event.key.toLowerCase() === "c" && handlers.triggerClapper) {
    event.preventDefault();
    handlers.triggerClapper();
    return;
  }

  if (event.shiftKey && event.key.toLowerCase() === "g" && handlers.toggleDirectorGuides) {
    event.preventDefault();
    handlers.toggleDirectorGuides();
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
  const studioView = useStudioStore((s) => s.studioView);
  const activeDrawer = useStudioStore((s) => s.activeDrawer);
  const openDrawer = useStudioStore((s) => s.openDrawer);
  const closeDrawer = useStudioStore((s) => s.closeDrawer);
  const animatic = useStudioStore((s) => s.animatic);
  const toggleAnimaticPlay = useStudioStore((s) => s.toggleAnimaticPlay);
  const setAnimatic = useStudioStore((s) => s.setAnimatic);
  const activeJobs = useStudioStore((s) => s.activeJobs);
  const upsertJob = useStudioStore((s) => s.upsertJob);
  const setTheme = useStudioStore((s) => s.setTheme);
  const toggleTheme = useStudioStore((s) => s.toggleTheme);
  const triggerClapper = useStudioStore((s) => s.triggerClapper);
  const toggleDirectorGuides = useStudioStore((s) => s.toggleDirectorGuides);
  const toggleFilmStockMode = useStudioStore((s) => s.toggleFilmStockMode);
  const resetStudioUi = useStudioStore((s) => s.resetStudioUi);

  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [theaterOpen, setTheaterOpen] = useState(false);
  const [contactSheetModal, setContactSheetModal] = useState<{
    open: boolean;
    tab: ContactSheetTab;
  }>({ open: false, tab: "sheet" });
  const konamiBufferRef = useRef<string[]>([]);

  useEffect(() => {
    resetStudioUi();
    setCommandPaletteOpen(false);
    setTheaterOpen(false);
    setContactSheetModal({ open: false, tab: "sheet" });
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

  const activeShot = useMemo(
    () => selectedShot ?? shots.find((s) => s.id === animatic.currentShotId) ?? shots[0] ?? null,
    [selectedShot, shots, animatic.currentShotId],
  );

  const mergedJobs = useMemo(() => {
    const byId = new Map<string, (typeof activeJobs)[string]>();
    for (const j of data?.jobs ?? []) {
      if (j.projectId === projectId) byId.set(j.id, j);
    }
    for (const j of Object.values(activeJobs)) {
      if (j.projectId === projectId) byId.set(j.id, j);
    }
    return [...byId.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [activeJobs, data?.jobs, projectId]);

  const runningJob = useMemo(
    () => mergedJobs.find((j) => j.status === "running" || j.status === "queued") ?? null,
    [mergedJobs],
  );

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
      const isDesktop =
        typeof window !== "undefined" && typeof window.matchMedia === "function"
          ? window.matchMedia("(min-width: 1024px)").matches
          : true;
      const openSheet = !isDesktop || !useStudioStore.getState().inspectorDocked;
      selectShot(created.id, openSheet);
      setAnimatic({ currentShotId: created.id, elapsedInShotSec: 0 });
      if (openSheet) {
        openDrawer("inspector", "edit");
      }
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

  const handleGenerateTts = async (shot: Shot) => {
    try {
      const res = (await api.generateShotTts(shot.id)) as {
        job?: { id: string };
      };
      if (res && "job" in res && res.job) upsertJob(res.job as never);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success("已加入配音合成队列");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "配音合成失败");
    }
  };

  const handleToggleLock = async (shot: Shot) => {
    const willBeAllLocked =
      !shot.locked &&
      shots.length > 0 &&
      shots.every((s) => (s.id === shot.id ? !shot.locked : s.locked));

    try {
      await api.toggleShotLock(shot.id, !shot.locked);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      if (willBeAllLocked) {
        toast.success("全片锁镜杀青 · 可随时导出 FCPXML 剪辑包");
      } else {
        toast.success(shot.locked ? "已解锁镜头" : "已锁定镜头");
      }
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
      case "contact-sheet":
        setContactSheetModal({ open: true, tab: "sheet" });
        break;
      case "multi-shot-video":
        setContactSheetModal({ open: true, tab: "multishot" });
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
      case "theme:obsidian":
        setTheme("obsidian");
        break;
      case "theme:velvet":
        setTheme("velvet");
        break;
      case "theme:archival":
        setTheme("archival");
        break;
      case "theme:industrial":
        setTheme("industrial");
        break;
      case "clapper":
        triggerClapper(project?.title || "KomaSlate Studio");
        playClapperSnap();
        break;
      case "director-guides": {
        const next = !useStudioStore.getState().directorGuides;
        toggleDirectorGuides();
        toast.success(next ? "已开启导演安全框与 2.39:1 构图线" : "已关闭导演构图线");
        break;
      }
      case "film-stock": {
        const next = !useStudioStore.getState().filmStockMode;
        toggleFilmStockMode();
        toast.success(next ? "已装入 35mm 银盐底片模式" : "已退出 35mm 银盐模式");
        break;
      }
      case "home":
        navigate("/");
        break;
    }
  };

  // Global keyboard shortcuts with strict input/textarea/select & modal/drawer guards
  useEffect(() => {
    const isOverlayOpen =
      commandPaletteOpen || theaterOpen || contactSheetModal.open || activeDrawer !== "none";

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isEditableTarget(event.target) && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const normalizedKey = event.key.length === 1 ? event.key.toLowerCase() : event.key;
        const nextBuffer = [...konamiBufferRef.current, normalizedKey].slice(-KONAMI_SEQUENCE.length);
        konamiBufferRef.current = nextBuffer;
        if (
          nextBuffer.length === KONAMI_SEQUENCE.length &&
          KONAMI_SEQUENCE.every((k, i) => nextBuffer[i] === k)
        ) {
          konamiBufferRef.current = [];
          const next = !useStudioStore.getState().filmStockMode;
          toggleFilmStockMode();
          toast.success(next ? "已装入 35mm 银盐底片模式" : "已退出 35mm 银盐模式");
        }
      }

      handleStudioKeyDown(event, {
        toggleAnimatic: () => toggleAnimaticPlay(shots[0]?.id ?? null),
        stepShot: (delta) => {
          if (shots.length === 0) return;
          const currentId = selectedShotId ?? animatic.currentShotId ?? shots[0]?.id ?? null;
          const idx = shots.findIndex((s) => s.id === currentId);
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
          if (activeShot) void handleRetakeKeyframe(activeShot);
        },
        toggleLockSelected: () => {
          if (activeShot) void handleToggleLock(activeShot);
        },
        toggleCopilot: () => {
          openDrawer(activeDrawer === "copilot" ? "none" : "copilot");
        },
        toggleCommandPalette: () => {
          setCommandPaletteOpen((v) => !v);
        },
        triggerClapper: () => {
          triggerClapper(project?.title || "KomaSlate Studio");
          playClapperSnap();
        },
        toggleDirectorGuides: () => {
          const next = !useStudioStore.getState().directorGuides;
          toggleDirectorGuides();
          toast.success(next ? "已开启导演安全框与 2.39:1 构图线" : "已关闭导演构图线");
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
    project?.title,
    shots,
    selectedShotId,
    selectedShot,
    activeShot,
    animatic.currentShotId,
    activeDrawer,
    commandPaletteOpen,
    theaterOpen,
    contactSheetModal.open,
    toggleAnimaticPlay,
    selectShot,
    setAnimatic,
    openDrawer,
    closeDrawer,
    triggerClapper,
    toggleDirectorGuides,
    toggleFilmStockMode,
  ]);

  if (isLoading) {
    return <StudioSkeleton />;
  }

  if (error || !project) {
    return (
      <div className="h-dvh flex flex-col bg-ground text-ink">
        <TopBar mode="studio" />
        <div className="flex-1 flex items-center justify-center p-5">
          <EmptyState
            icon={<WarningCircle className="size-5 text-error" />}
            title="无法加载该项目"
            description={error instanceof Error ? error.message : "项目不存在或服务未启动"}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="h-dvh flex flex-col bg-ground text-ink overflow-hidden">
      <TopBar
        mode="studio"
        project={project}
        characterCount={characters.length}
        activeJob={runningJob}
        onPlan={handlePlan}
        onBatch={handleBatch}
        onOpenContactSheet={(tab) => setContactSheetModal({ open: true, tab })}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
      />

      {/* Main Director Workstation */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          {studioView === "monitor" ? (
            <>
              <MonitorStage
                aspectRatio={project.aspectRatio}
                shots={shots}
                theaterOpen={theaterOpen}
                onAddShot={handleAddShot}
                onRetakeKeyframe={handleRetakeKeyframe}
                onGenerateTts={handleGenerateTts}
                onGenerateVideo={handleGenerateVideo}
                onToggleLock={handleToggleLock}
                onOpenTheater={openTheaterAtShot}
              />
              <FilmstripTrack
                shots={shots}
                onAddShot={handleAddShot}
                onReorderShots={handleReorderShots}
              />
            </>
          ) : (
            <>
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
            </>
          )}
        </div>

        <DockedInspector
          projectId={project.id}
          aspectRatio={project.aspectRatio}
          shot={activeShot}
          characters={characters}
        />
      </div>

      <CommandPalette
        open={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
        shots={shots}
        characters={characters}
        onSelectShot={(shotId) => {
          const isDesktop =
            typeof window !== "undefined" && typeof window.matchMedia === "function"
              ? window.matchMedia("(min-width: 1024px)").matches
              : true;
          const openSheet = !isDesktop || !useStudioStore.getState().inspectorDocked;
          selectShot(shotId, openSheet);
          setAnimatic({ currentShotId: shotId, elapsedInShotSec: 0 });
          if (openSheet) openDrawer("inspector", "edit");
        }}
        onOpenCast={() => openDrawer("cast")}
        onAction={handleCommandAction}
      />

      <ClapperOverlay />

      <TheaterPreviewModal
        open={theaterOpen}
        onOpenChange={setTheaterOpen}
        shots={shots}
        characters={characters}
        aspectRatio={project.aspectRatio}
        initialShotId={activeShot?.id ?? null}
        onSelectShot={(id) => selectShot(id, false)}
        onRetakeKeyframe={handleRetakeKeyframe}
        onToggleLock={handleToggleLock}
      />

      {activeDrawer === "cast" ? (
        <CastDrawer project={project} characters={characters} />
      ) : null}

      {activeDrawer === "copilot" ? <CopilotDrawer projectId={project.id} /> : null}

      {activeDrawer === "settings" ? <SettingsDrawer /> : null}

      {activeDrawer === "export" ? <ExportModal project={project} /> : null}

      <ContactSheetModal
        open={contactSheetModal.open}
        initialTab={contactSheetModal.tab}
        projectId={project.id}
        aspectRatio={project.aspectRatio}
        shots={shots}
        jobs={mergedJobs}
        onClose={() => setContactSheetModal((prev) => ({ ...prev, open: false }))}
        onJobStarted={(job) => upsertJob(job as never)}
      />
    </div>
  );
}
