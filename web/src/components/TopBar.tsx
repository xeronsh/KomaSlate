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
  Badge,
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
}

export function TopBar({
  mode,
  project,
  characterCount = 0,
  activeJob,
  onBatch,
  onPlan,
}: TopBarProps) {
  const theme = useStudioStore((s) => s.theme);
  const toggleTheme = useStudioStore((s) => s.toggleTheme);
  const openDrawer = useStudioStore((s) => s.openDrawer);
  const activeDrawer = useStudioStore((s) => s.activeDrawer);

  return (
    <header className="sticky top-0 z-topbar h-12 shrink-0 border-b border-hairline bg-surface px-4 flex items-center justify-between gap-3 select-none">
      {/* Left: Brand & Project Title */}
      <div className="flex items-center gap-3 min-w-0">
        {mode === "studio" ? (
          <>
            <SimpleTooltip content="返回项目库">
              <Button variant="ghost" size="sm" asChild>
                <Link to="/" aria-label="返回项目库">
                  <ArrowLeft className="size-4" strokeWidth={1.5} />
                  <span className="hidden sm:inline">项目库</span>
                </Link>
              </Button>
            </SimpleTooltip>
            <Separator orientation="vertical" className="h-4" />
          </>
        ) : null}

        <Link
          to="/"
          className="flex items-center gap-2 shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/70 focus-visible:ring-offset-1 focus-visible:ring-offset-ground"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-amber text-amber-ink">
            <Clapperboard className="size-[18px]" strokeWidth={1.5} />
          </span>
          <span className="font-semibold tracking-tight text-sm text-ink">KomaSlate</span>
        </Link>

        {mode === "home" ? (
          <Badge variant="neutral" className="hidden sm:inline-flex font-mono">
            DARKROOM
          </Badge>
        ) : project ? (
          <>
            <Separator orientation="vertical" className="h-4" />
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-sm font-medium text-ink truncate max-w-[180px] sm:max-w-[280px]">
                {project.title || "未命名项目"}
              </h1>
              <Badge variant="neutral" className="shrink-0 font-mono tabular-nums">
                {project.aspectRatio}
              </Badge>
            </div>
          </>
        ) : null}

        {activeJob && (activeJob.status === "running" || activeJob.status === "queued") ? (
          <SimpleTooltip content={activeJob.message ?? "后台任务执行中"}>
            <Badge variant="info" className="hidden md:inline-flex gap-1.5 rounded-full px-2.5">
              <Loader2 className="size-3.5 animate-spin shrink-0" strokeWidth={1.5} />
              <span className="truncate max-w-[180px]">
                {activeJob.message || "正在生成…"}
              </span>
              <span className="font-mono tabular-nums text-xs">
                {Math.round(activeJob.progress * 100)}%
              </span>
            </Badge>
          </SimpleTooltip>
        ) : null}
      </div>

      {/* Right: Studio Actions & Chrome */}
      <div className="flex items-center gap-2 shrink-0">
        {mode === "studio" ? (
          <>
            <Button
              variant="secondary"
              size="md"
              onClick={() => openDrawer(activeDrawer === "cast" ? "none" : "cast")}
              className={
                activeDrawer === "cast"
                  ? "border-amber bg-amber-soft text-amber hover:bg-amber-soft hover:border-amber"
                  : undefined
              }
            >
              <Users className="size-4" strokeWidth={1.5} />
              <span>角色圣经</span>
              <span className="font-mono tabular-nums text-xs text-muted">
                ({characterCount})
              </span>
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary" size="md">
                  <Wand2 className="size-4 text-amber" strokeWidth={1.5} />
                  <span>批量生成</span>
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
                variant="secondary"
                size="md"
                onClick={() => openDrawer(activeDrawer === "export" ? "none" : "export")}
                aria-label="导出成片"
              >
                <Download className="size-4" strokeWidth={1.5} />
                <span className="hidden sm:inline">导出成片</span>
              </Button>
            </SimpleTooltip>

            <SimpleTooltip content="打开项目助手 (⌘K)">
              <Button
                variant="secondary"
                size="md"
                onClick={() => openDrawer(activeDrawer === "copilot" ? "none" : "copilot")}
                className={
                  activeDrawer === "copilot"
                    ? "border-amber bg-amber-soft text-amber hover:bg-amber-soft hover:border-amber"
                    : undefined
                }
                aria-label="打开项目助手"
              >
                <Sparkles className="size-4 text-amber" strokeWidth={1.5} />
                <span className="hidden md:inline">助手</span>
                <Kbd className="hidden lg:inline-flex">⌘K</Kbd>
              </Button>
            </SimpleTooltip>
          </>
        ) : null}

        <SimpleTooltip content="模型与引擎设置">
          <Button
            variant="secondary"
            size="md"
            onClick={() => openDrawer(activeDrawer === "settings" ? "none" : "settings")}
            className={
              activeDrawer === "settings"
                ? "border-amber bg-amber-soft text-amber hover:bg-amber-soft hover:border-amber"
                : undefined
            }
            aria-label="设置"
          >
            <Settings className="size-4" strokeWidth={1.5} />
            <span className="hidden sm:inline">设置</span>
          </Button>
        </SimpleTooltip>

        <SimpleTooltip content={theme === "dark" ? "切换浅色模式" : "切换暗房模式"}>
          <Button
            variant="secondary"
            size="icon"
            onClick={toggleTheme}
            aria-label="明/暗切换"
          >
            {theme === "dark" ? (
              <Sun className="size-[18px]" strokeWidth={1.5} />
            ) : (
              <Moon className="size-[18px]" strokeWidth={1.5} />
            )}
          </Button>
        </SimpleTooltip>
      </div>
    </header>
  );
}
