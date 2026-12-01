import { Link } from "react-router-dom";
import {
  ArrowLeft,
  CaretDown,
  Check,
  CircleNotch,
  DownloadSimple,
  FilmStrip,
  GearSix,
  Image,
  MagicWand,
  MagnifyingGlass,
  Palette,
  Sparkle,
  SpeakerHigh,
  UsersThree,
} from "@phosphor-icons/react";
import type { Job, Project } from "@komaslate/shared";
import { playClapperSnap } from "../lib/clapperAudio";
import { STUDIO_THEMES, useStudioStore } from "../stores/studioStore";
import { BrandLogo } from "./BrandLogo";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Kbd,
  Separator,
  SimpleTooltip,
} from "./ui";

const BRAND_EASTER_CLICKS_REQUIRED = 5;
const BRAND_EASTER_WINDOW_MS = 2000;
let recentBrandClickTimestamps: number[] = [];

function ThemePaletteMenu() {
  const theme = useStudioStore((s) => s.theme);
  const setTheme = useStudioStore((s) => s.setTheme);

  return (
    <DropdownMenu>
      <SimpleTooltip content="切换配色主题">
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="切换配色主题"
          >
            <Palette className="size-4" />
          </Button>
        </DropdownMenuTrigger>
      </SimpleTooltip>

      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>摄影暗房主题</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {STUDIO_THEMES.map((t) => {
          const active = theme === t.id;
          return (
            <DropdownMenuItem
              key={t.id}
              onSelect={() => setTheme(t.id)}
              className="flex items-center justify-between gap-2.5 py-2"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-border-strong shadow-specular"
                  style={{ backgroundColor: t.swatchGround }}
                >
                  <span
                    className="size-2.5 rounded-full border border-black/15"
                    style={{ backgroundColor: t.swatchAccent }}
                  />
                </span>
                <span className="flex flex-col min-w-0">
                  <span className="text-sm font-medium text-ink leading-tight truncate">
                    {t.label}
                  </span>
                  <span className="text-xs text-muted leading-tight truncate">
                    {t.description}
                  </span>
                </span>
              </span>
              {active ? <Check className="size-4 text-amber shrink-0" /> : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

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
  const triggerClapper = useStudioStore((s) => s.triggerClapper);
  const openDrawer = useStudioStore((s) => s.openDrawer);
  const activeDrawer = useStudioStore((s) => s.activeDrawer);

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

  if (mode === "home") {
    return (
      <header className="sticky top-0 z-topbar h-12 shrink-0 px-4 sm:px-6 flex items-center justify-between gap-3 select-none">
        <Link
          to="/"
          onClick={handleBrandClick}
          className="flex items-center gap-2 shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/70 focus-visible:ring-offset-1 focus-visible:ring-offset-ground"
        >
          <BrandLogo size="md" />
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
              <MagnifyingGlass className="size-3.5" />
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
            <GearSix className="size-4" />
            <span className="hidden sm:inline">设置</span>
          </Button>

          <ThemePaletteMenu />
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-topbar h-12 shrink-0 border-b border-hairline bg-ground/90 backdrop-blur-md px-4 flex items-center justify-between gap-3 select-none">
      {/* Left: Back Link + Brand Logo + Project Title + Aspect Ratio */}
      <div className="flex items-center gap-2 min-w-0">
        <SimpleTooltip content="返回项目库">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/" aria-label="返回项目库">
              <ArrowLeft className="size-4" />
              <span className="hidden sm:inline">项目库</span>
            </Link>
          </Button>
        </SimpleTooltip>

        <Separator orientation="vertical" className="h-4" />

        <Link
          to="/"
          onClick={handleBrandClick}
          aria-label="KomaSlate 首页"
          className="flex items-center shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/70 focus-visible:ring-offset-1 focus-visible:ring-offset-ground"
        >
          <BrandLogo size="sm" />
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
              <CircleNotch className="size-3.5 animate-spin shrink-0" />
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
              <MagnifyingGlass className="size-3.5 shrink-0" />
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
          <UsersThree className="size-4" />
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
            <Sparkle className="size-4" />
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
            <GearSix className="size-4" />
            <span className="hidden xl:inline">设置</span>
          </Button>
        </SimpleTooltip>

        <ThemePaletteMenu />

        <Separator orientation="vertical" className="h-4 mx-0.5" />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm">
              <MagicWand className="size-3.5 text-muted" />
              <span className="hidden sm:inline">批量生成</span>
              <CaretDown className="size-3.5 text-muted" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onSelect={() => onPlan?.()}>
              <Sparkle className="size-4 text-amber" weight="duotone" />
              <span>生成分镜计划</span>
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
      </div>
    </header>
  );
}
