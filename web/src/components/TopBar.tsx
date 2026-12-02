import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowLeft,
  CaretDown,
  ChatCircleText,
  Check,
  CircleNotch,
  Crosshair,
  DotsThree,
  DownloadSimple,
  FilmSlate,
  FilmStrip,
  GearSix,
  Image,
  MagicWand,
  MagnifyingGlass,
  MonitorPlay,
  Palette,
  SidebarSimple,
  SpeakerHigh,
  SquaresFour,
  UsersThree,
  X,
} from "@phosphor-icons/react";
import type { Job, Project } from "@komaslate/shared";
import { api } from "../lib/api";
import { playClapperSnap } from "../lib/clapperAudio";
import { cn } from "../lib/cn";
import { STUDIO_THEMES, useStudioStore, type StudioView } from "../stores/studioStore";
import { BrandLogo } from "./BrandLogo";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  Kbd,
  SegmentedControl,
  SegmentedControlItem,
  Separator,
  SimpleTooltip,
} from "./ui";

const BRAND_EASTER_CLICKS_REQUIRED = 5;
const BRAND_EASTER_WINDOW_MS = 2000;
let recentBrandClickTimestamps: number[] = [];

export type BatchKind = "portraits" | "keyframes" | "videos" | "tts";

interface TopBarProps {
  mode?: "studio";
  project?: Project;
  characterCount?: number;
  activeJob?: Job | null;
  onBatch?: (kind: BatchKind) => void;
  onPlan?: () => void;
  onOpenContactSheet?: (tab: "sheet" | "multishot") => void;
  onOpenCommandPalette?: () => void;
}

export function TopBar({
  project,
  characterCount = 0,
  activeJob,
  onBatch,
  onPlan,
  onOpenContactSheet,
  onOpenCommandPalette,
}: TopBarProps) {
  const theme = useStudioStore((s) => s.theme);
  const setTheme = useStudioStore((s) => s.setTheme);
  const studioView = useStudioStore((s) => s.studioView);
  const setStudioView = useStudioStore((s) => s.setStudioView);
  const inspectorDocked = useStudioStore((s) => s.inspectorDocked);
  const toggleInspectorDocked = useStudioStore((s) => s.toggleInspectorDocked);
  const directorGuides = useStudioStore((s) => s.directorGuides);
  const toggleDirectorGuides = useStudioStore((s) => s.toggleDirectorGuides);
  const filmStockMode = useStudioStore((s) => s.filmStockMode);
  const toggleFilmStockMode = useStudioStore((s) => s.toggleFilmStockMode);
  const triggerClapper = useStudioStore((s) => s.triggerClapper);
  const openDrawer = useStudioStore((s) => s.openDrawer);
  const activeDrawer = useStudioStore((s) => s.activeDrawer);
  const upsertJob = useStudioStore((s) => s.upsertJob);
  const [cancellingJob, setCancellingJob] = useState(false);

  const handleCancelJob = async () => {
    if (!activeJob || cancellingJob) return;
    setCancellingJob(true);
    try {
      const res = await api.cancelJob(activeJob.id);
      if (res?.job) upsertJob(res.job);
      toast.success("已取消当前后台任务");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "取消任务失败");
    } finally {
      setCancellingJob(false);
    }
  };

  const handleBrandClick = () => {
    const now = Date.now();
    const recent = recentBrandClickTimestamps.filter(
      (ts) => now - ts <= BRAND_EASTER_WINDOW_MS,
    );
    recent.push(now);
    if (recent.length >= BRAND_EASTER_CLICKS_REQUIRED) {
      recentBrandClickTimestamps = [];
      triggerClapper(project?.title || "KomaSlate Studio");
      playClapperSnap();
    } else {
      recentBrandClickTimestamps = recent;
    }
  };

  const isJobActive =
    Boolean(activeJob) && (activeJob?.status === "running" || activeJob?.status === "queued");

  return (
    <header className="sticky top-0 z-topbar h-12 shrink-0 border-b border-[var(--gray-a4)] bg-[var(--color-panel-translucent)] backdrop-blur-xl px-4 flex items-center justify-between gap-3 select-none">
      {/* Cluster 1: Back + BrandLogo + Project Title & Aspect Ratio */}
      <div className="flex items-center gap-2 min-w-0">
        <SimpleTooltip content="返回项目库">
          <Button variant="ghost" size="icon-sm" asChild>
            <Link to="/" aria-label="返回项目库">
              <ArrowLeft className="size-4" />
            </Link>
          </Button>
        </SimpleTooltip>

        <Link
          to="/"
          onClick={handleBrandClick}
          aria-label="KomaSlate 首页"
          className="flex items-center shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-a8)] focus-visible:ring-offset-1 focus-visible:ring-offset-ground"
        >
          <BrandLogo size="sm" showWordmark={false} />
        </Link>

        <Separator orientation="vertical" className="h-4" />

        {project ? (
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-sm font-medium text-ink truncate max-w-[160px] sm:max-w-[260px]">
              {project.title || "未命名项目"}
            </h1>
            <span className="hidden sm:inline font-mono text-xs text-subtle tabular-nums shrink-0">
              {project.aspectRatio}
            </span>
          </div>
        ) : null}
      </div>

      {/* Cluster 2: 2-Segment Mode Switcher + Live Job Pill (only when active) */}
      <div className="flex items-center gap-2.5 shrink-0">
        <SegmentedControl
          size="1"
          value={studioView}
          onValueChange={(v) => setStudioView(v as StudioView)}
          aria-label="工作区视图模式"
        >
          <SegmentedControlItem value="monitor">
            <span className="inline-flex items-center gap-1.5">
              <MonitorPlay className="size-3.5" />
              <span className="hidden sm:inline">监视器</span>
            </span>
          </SegmentedControlItem>
          <SegmentedControlItem value="grid">
            <span className="inline-flex items-center gap-1.5">
              <SquaresFour className="size-3.5" />
              <span className="hidden sm:inline">全景灯箱</span>
            </span>
          </SegmentedControlItem>
        </SegmentedControl>

        {isJobActive && activeJob ? (
          <div className="hidden lg:inline-flex items-center h-7 rounded-full border border-hairline bg-surface-elevated text-ink pl-1 pr-1 gap-0.5 max-w-[232px]">
            <SimpleTooltip content={activeJob.message ?? "后台任务执行中"}>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onOpenCommandPalette}
                className="h-6 rounded-full px-1.5 gap-1.5 min-w-0 hover:bg-surface-hover"
              >
                <CircleNotch className="size-3.5 animate-spin shrink-0 text-amber" />
                <span className="truncate text-xs">{activeJob.message || "生成中…"}</span>
                <span className="font-mono text-xs tabular-nums shrink-0">
                  {Math.round(activeJob.progress * 100)}%
                </span>
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="取消后台任务">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="取消任务"
                disabled={cancellingJob}
                onClick={() => void handleCancelJob()}
                className="h-5 w-5 rounded-full text-muted hover:text-error shrink-0"
              >
                <X className="size-3" />
              </Button>
            </SimpleTooltip>
          </div>
        ) : null}
      </div>

      {/* Clusters 3-5: Cast + Batch + Primary Export + Overflow Menu + Inspector Toggle */}
      <div className="flex items-center gap-1.5 shrink-0">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => openDrawer(activeDrawer === "cast" ? "none" : "cast")}
          className={
            activeDrawer === "cast"
              ? "bg-[var(--gray-a3)] text-ink"
              : undefined
          }
        >
          <UsersThree className="size-4" />
          <span className="hidden lg:inline">角色</span>
          <span className="font-mono text-xs tabular-nums">{characterCount}</span>
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger>
            <Button variant="outline" size="sm">
              <MagicWand className="size-3.5 text-muted" />
              <span className="hidden sm:inline">批量生成</span>
              <CaretDown className="size-3.5 text-muted" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onSelect={() => onPlan?.()}>
              <FilmSlate className="size-4 text-muted" />
              <span>生成分镜计划</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onOpenContactSheet?.("sheet")}>
              <SquaresFour className="size-4 text-muted" />
              <span>一图生分镜网格 (2×2 / 3×3)</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onOpenContactSheet?.("multishot")}>
              <FilmStrip className="size-4 text-muted" />
              <span>多镜合批直出视频</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onBatch?.("portraits")}>
              <UsersThree className="size-4 text-muted" />
              <span>补齐角色定妆照</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onBatch?.("keyframes")}>
              <Image className="size-4 text-muted" />
              <span>补齐首帧画面</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onBatch?.("tts")}>
              <SpeakerHigh className="size-4 text-muted" />
              <span>补齐对白配音</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onBatch?.("videos")}>
              <FilmStrip className="size-4 text-muted" />
              <span>补齐动态视频</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <SimpleTooltip content="导出成片与剪辑包">
          <Button
            variant="primary"
            size="sm"
            onClick={() => openDrawer(activeDrawer === "export" ? "none" : "export")}
            aria-label="导出"
          >
            <DownloadSimple className="size-3.5" />
            <span>导出</span>
          </Button>
        </SimpleTooltip>

        <DropdownMenu>
          <SimpleTooltip content="更多工具与主题">
            <DropdownMenuTrigger>
              <Button variant="ghost" size="icon-sm" aria-label="工作室菜单">
                <DotsThree className="size-[18px]" />
              </Button>
            </DropdownMenuTrigger>
          </SimpleTooltip>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuItem
              onSelect={() => onOpenCommandPalette?.()}
              className="justify-between"
            >
              <span className="flex items-center gap-2">
                <MagnifyingGlass className="size-4 text-muted" />
                <span>命令面板</span>
              </span>
              <Kbd>⌘K</Kbd>
            </DropdownMenuItem>

            <DropdownMenuItem
              onSelect={() => openDrawer(activeDrawer === "copilot" ? "none" : "copilot")}
              className="justify-between"
            >
              <span className="flex items-center gap-2">
                <ChatCircleText className="size-4 text-muted" />
                <span>导演助手</span>
              </span>
              <Kbd>⌘J</Kbd>
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            <DropdownMenuItem
              onSelect={() => toggleDirectorGuides()}
              className="justify-between"
            >
              <span className="flex items-center gap-2">
                <Crosshair className="size-4 text-muted" />
                <span>导演构图线 (Shift+G)</span>
              </span>
              {directorGuides ? <Check className="size-4 text-amber" /> : null}
            </DropdownMenuItem>

            <DropdownMenuItem
              onSelect={() => toggleFilmStockMode()}
              className="justify-between"
            >
              <span className="flex items-center gap-2">
                <FilmStrip className="size-4 text-muted" />
                <span>35mm 银盐底片</span>
              </span>
              {filmStockMode ? <Check className="size-4 text-amber" /> : null}
            </DropdownMenuItem>

            <DropdownMenuItem
              onSelect={() => {
                triggerClapper(project?.title || "KomaSlate Studio");
                playClapperSnap();
              }}
              className="justify-between"
            >
              <span className="flex items-center gap-2">
                <FilmSlate className="size-4 text-muted" />
                <span>打板开拍 (Shift+C)</span>
              </span>
            </DropdownMenuItem>

            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <span className="flex items-center gap-2 min-w-0">
                  <Palette className="size-4 text-muted shrink-0" />
                  <span>配色主题</span>
                </span>
                <span className="text-xs text-muted truncate ml-auto mr-1">
                  {STUDIO_THEMES.find((t) => t.id === theme)?.label}
                </span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-52">
                {STUDIO_THEMES.map((t) => {
                  const active = theme === t.id;
                  return (
                    <DropdownMenuItem
                      key={t.id}
                      onSelect={() => setTheme(t.id)}
                      className="justify-between gap-2"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          aria-hidden="true"
                          className="inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-border-strong"
                          style={{ backgroundColor: t.swatchGround }}
                        >
                          <span
                            className="size-2 rounded-full border border-black/15"
                            style={{ backgroundColor: t.swatchAccent }}
                          />
                        </span>
                        <span className="truncate">{t.label}</span>
                      </span>
                      {active ? <Check className="size-4 text-amber shrink-0" /> : null}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuSubContent>
            </DropdownMenuSub>

            <DropdownMenuSeparator />

            <DropdownMenuItem
              onSelect={() => openDrawer(activeDrawer === "settings" ? "none" : "settings")}
            >
              <GearSix className="size-4 text-muted" />
              <span>模型设置</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <SimpleTooltip content={inspectorDocked ? "收起右侧检查器" : "展开右侧检查器"}>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={toggleInspectorDocked}
            aria-label={inspectorDocked ? "收起检查器" : "展开检查器"}
            aria-pressed={inspectorDocked}
            className={cn(
              inspectorDocked
                ? "bg-surface-hover text-ink"
                : "text-muted hover:text-ink",
            )}
          >
            <SidebarSimple className="size-[18px]" />
          </Button>
        </SimpleTooltip>
      </div>
    </header>
  );
}
