import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ChevronDown,
  Clapperboard,
  Download,
  Film,
  ImagePlus,
  Loader2,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sun,
  Users,
  Volume2,
  Wand2,
} from "lucide-react";
import type { Job, Project } from "@komaslate/shared";
import { useStudioStore } from "../stores/studioStore";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Kbd,
  Separator,
  SimpleTooltip,
} from "./ui";

export type BatchKind = "portraits" | "keyframes" | "videos" | "tts";

interface TopBarProps {
  mode: "home" | "studio";
  project?: Project;
  characterCount?: number;
  activeJob?: Job | null;
  onBatch?: (kind: BatchKind) => void;
  onPlan?: () => void;
  onOpenCommandPalette?: () => void;
}

export function TopBar({
  mode,
  project,
  characterCount = 0,
  activeJob,
  onBatch,
  onPlan,
  onOpenCommandPalette,
}: TopBarProps) {
  const theme = useStudioStore((s) => s.theme);
  const toggleTheme = useStudioStore((s) => s.toggleTheme);
  const openDrawer = useStudioStore((s) => s.openDrawer);
  const activeDrawer = useStudioStore((s) => s.activeDrawer);

  const isJobActive =
    Boolean(activeJob) && (activeJob?.status === "running" || activeJob?.status === "queued");

  if (mode === "home") {
    return (
      <header className="sticky top-0 z-topbar h-12 shrink-0 px-4 sm:px-6 flex items-center justify-between gap-3 select-none">
        <Link
          to="/"
          className="flex items-center gap-2 shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/70 focus-visible:ring-offset-1 focus-visible:ring-offset-ground"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-amber text-amber-ink shadow-specular">
            <Clapperboard className="size-4" strokeWidth={1.5} />
          </span>
          <span className="font-semibold tracking-tight text-sm text-ink">KomaSlate</span>
        </Link>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenCommandPalette ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={onOpenCommandPalette}
              className="gap-2 text-muted hover:text-ink"
              aria-label="打开命令面板"
            >
              <Search className="size-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">搜索</span>
              <Kbd>⌘K</Kbd>
            </Button>
          ) : null}

          <Button
            variant="ghost"
            size="sm"
            onClick={() => openDrawer(activeDrawer === "settings" ? "none" : "settings")}
            className={activeDrawer === "settings" ? "bg-surface-hover text-ink" : undefined}
            aria-label="设置"
          >
            <Settings className="size-4" strokeWidth={1.5} />
            <span className="hidden sm:inline">设置</span>
          </Button>

          <SimpleTooltip content={theme === "dark" ? "切换浅色模式" : "切换暗房模式"}>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={toggleTheme}
              aria-label="明/暗切换"
            >
              {theme === "dark" ? (
                <Sun className="size-4" strokeWidth={1.5} />
              ) : (
                <Moon className="size-4" strokeWidth={1.5} />
              )}
            </Button>
          </SimpleTooltip>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-topbar h-12 shrink-0 border-b border-hairline bg-ground/90 backdrop-blur-md px-4 flex items-center justify-between gap-3 select-none">
      {/* Left: Back Link + Brand Icon + Project Title + Aspect Ratio */}
      <div className="flex items-center gap-2 min-w-0">
        <SimpleTooltip content="返回项目库">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/" aria-label="返回项目库">
              <ArrowLeft className="size-4" strokeWidth={1.5} />
              <span className="hidden sm:inline">项目库</span>
            </Link>
          </Button>
        </SimpleTooltip>

        <Separator orientation="vertical" className="h-4" />

        <Link
          to="/"
          aria-label="KomaSlate 首页"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-amber text-amber-ink shadow-specular focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/70 focus-visible:ring-offset-1 focus-visible:ring-offset-ground"
        >
          <Clapperboard className="size-3.5" strokeWidth={1.5} />
        </Link>

        {project ? (
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-sm font-medium text-ink truncate max-w-[140px] sm:max-w-[240px]">
              {project.title || "未命名项目"}
            </h1>
            <span className="hidden sm:inline font-mono text-xs text-muted tabular-nums shrink-0">
              {project.aspectRatio}
            </span>
          </div>
        ) : null}
      </div>

      {/* Center: Command Palette Pill OR Live Progress Pill */}
      <div className="hidden md:flex flex-1 justify-center max-w-sm">
        {isJobActive && activeJob ? (
          <SimpleTooltip content={activeJob.message ?? "后台任务执行中，点击打开命令面板"}>
            <Button
              variant="outline"
              size="sm"
              onClick={onOpenCommandPalette}
              className="h-7 rounded-full border-info/30 bg-info/10 text-info hover:bg-info/15 hover:border-info/40 px-3 gap-2 max-w-full"
            >
              <Loader2 className="size-3.5 animate-spin shrink-0" strokeWidth={1.5} />
              <span className="truncate text-xs">{activeJob.message || "正在生成…"}</span>
              <span className="font-mono text-xs tabular-nums shrink-0">
                {Math.round(activeJob.progress * 100)}%
              </span>
            </Button>
          </SimpleTooltip>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={onOpenCommandPalette}
            className="h-7 w-full max-w-[280px] justify-between rounded-full border-hairline bg-surface/80 px-3 text-xs text-muted hover:text-ink hover:border-border-strong shadow-specular"
            aria-label="搜索镜头或命令"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="size-3.5 shrink-0" strokeWidth={1.5} />
              <span className="truncate">搜索镜头或命令…</span>
            </span>
            <Kbd>⌘K</Kbd>
          </Button>
        )}
      </div>

      {/* Right: Quiet Ghost Controls + Separator + Batch Dropdown + Single Primary Export CTA */}
      <div className="flex items-center gap-1.5 shrink-0">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => openDrawer(activeDrawer === "cast" ? "none" : "cast")}
          className={
            activeDrawer === "cast"
              ? "bg-amber-soft text-amber hover:bg-amber-soft hover:text-amber"
              : undefined
          }
        >
          <Users className="size-4" strokeWidth={1.5} />
          <span className="hidden lg:inline">角色</span>
          <span className="font-mono text-xs tabular-nums">{characterCount}</span>
        </Button>

        <SimpleTooltip content="AI 导演助手 (⌘J)">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openDrawer(activeDrawer === "copilot" ? "none" : "copilot")}
            className={
              activeDrawer === "copilot"
                ? "bg-amber-soft text-amber hover:bg-amber-soft hover:text-amber"
                : undefined
            }
            aria-label="打开项目助手"
          >
            <Sparkles className="size-4" strokeWidth={1.5} />
            <span className="hidden lg:inline">助手</span>
          </Button>
        </SimpleTooltip>

        <SimpleTooltip content="模型与引擎设置">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openDrawer(activeDrawer === "settings" ? "none" : "settings")}
            className={
              activeDrawer === "settings"
                ? "bg-amber-soft text-amber hover:bg-amber-soft hover:text-amber"
                : undefined
            }
            aria-label="设置"
          >
            <Settings className="size-4" strokeWidth={1.5} />
            <span className="hidden xl:inline">设置</span>
          </Button>
        </SimpleTooltip>

        <SimpleTooltip content={theme === "dark" ? "切换浅色模式" : "切换暗房模式"}>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={toggleTheme}
            aria-label="明/暗切换"
          >
            {theme === "dark" ? (
              <Sun className="size-4" strokeWidth={1.5} />
            ) : (
              <Moon className="size-4" strokeWidth={1.5} />
            )}
          </Button>
        </SimpleTooltip>

        <Separator orientation="vertical" className="h-4 mx-0.5" />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm">
              <Wand2 className="size-3.5 text-muted" strokeWidth={1.5} />
              <span className="hidden sm:inline">批量生成</span>
              <ChevronDown className="size-3.5 text-muted" strokeWidth={1.5} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onSelect={() => onPlan?.()}>
              <Sparkles className="size-4 text-amber" strokeWidth={1.5} />
              <span>生成分镜计划</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onBatch?.("portraits")}>
              <Users className="size-4 text-muted" strokeWidth={1.5} />
              <span>补齐角色定妆照</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onBatch?.("keyframes")}>
              <ImagePlus className="size-4 text-muted" strokeWidth={1.5} />
              <span>补齐首帧画面</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onBatch?.("tts")}>
              <Volume2 className="size-4 text-muted" strokeWidth={1.5} />
              <span>补齐对白配音</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onBatch?.("videos")}>
              <Film className="size-4 text-muted" strokeWidth={1.5} />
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
            <Download className="size-3.5" strokeWidth={1.5} />
            <span>导出</span>
          </Button>
        </SimpleTooltip>
      </div>
    </header>
  );
}
