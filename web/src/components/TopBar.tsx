import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ChevronDown,
  Clapperboard,
  Download,
  Loader2,
  Moon,
  Settings,
  Sparkles,
  Sun,
  Users,
  Wand2,
} from "lucide-react";
import type { Job, Project } from "@komaslate/shared";
import { useStudioStore } from "../stores/studioStore";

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
  const [batchOpen, setBatchOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!batchOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setBatchOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [batchOpen]);

  return (
    <header className="h-12 shrink-0 border-b border-hairline bg-surface px-4 flex items-center justify-between gap-3 select-none">
      {/* Left: Brand & Project Title */}
      <div className="flex items-center gap-3 min-w-0">
        {mode === "studio" ? (
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-muted hover:text-ink transition-colors text-xs font-medium pr-2 border-r border-hairline"
            title="返回项目库"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
            <span className="hidden sm:inline">项目库</span>
          </Link>
        ) : null}

        <Link to="/" className="flex items-center gap-2 shrink-0 group">
          <span className="w-6 h-6 rounded bg-amber text-amber-ink flex items-center justify-center">
            <Clapperboard className="w-3.5 h-3.5" strokeWidth={1.75} />
          </span>
          <span className="font-semibold tracking-tight text-sm text-ink">KomaSlate</span>
        </Link>

        {mode === "home" ? (
          <span className="hidden sm:inline-block text-[11px] font-mono text-muted border border-hairline rounded px-1.5 py-0.5">
            DARKROOM
          </span>
        ) : project ? (
          <div className="flex items-center gap-2 min-w-0 pl-2 border-l border-hairline">
            <h1 className="text-sm font-medium text-ink truncate max-w-[180px] sm:max-w-[280px]">
              {project.title || "未命名项目"}
            </h1>
            <span className="shrink-0 font-mono tabular-nums text-[11px] text-muted bg-sunken border border-hairline rounded px-1.5 py-0.5">
              {project.aspectRatio}
            </span>
          </div>
        ) : null}

        {activeJob && (activeJob.status === "running" || activeJob.status === "queued") ? (
          <div
            className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sunken border border-hairline text-xs text-info"
            title={activeJob.message ?? "后台任务执行中"}
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" strokeWidth={1.5} />
            <span className="truncate max-w-[180px]">
              {activeJob.message || "正在生成…"}
            </span>
            <span className="font-mono tabular-nums text-[11px] text-muted">
              {Math.round(activeJob.progress * 100)}%
            </span>
          </div>
        ) : null}
      </div>

      {/* Right: Studio Actions & Chrome */}
      <div className="flex items-center gap-1.5 shrink-0">
        {mode === "studio" ? (
          <>
            <button
              type="button"
              onClick={() => openDrawer(activeDrawer === "cast" ? "none" : "cast")}
              className={`h-8 px-2.5 rounded border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                activeDrawer === "cast"
                  ? "border-amber bg-amber-soft text-amber"
                  : "border-hairline bg-sunken text-ink hover:border-muted"
              }`}
            >
              <Users className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>角色圣经</span>
              <span className="font-mono tabular-nums text-[11px] text-muted">
                ({characterCount})
              </span>
            </button>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setBatchOpen((v) => !v)}
                className="h-8 px-2.5 rounded border border-hairline bg-sunken text-ink hover:border-muted text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <Wand2 className="w-3.5 h-3.5 text-amber" strokeWidth={1.5} />
                <span>批量生成</span>
                <ChevronDown className="w-3.5 h-3.5 text-muted" strokeWidth={1.5} />
              </button>

              {batchOpen ? (
                <div className="absolute right-0 mt-1.5 w-44 rounded-md border border-hairline bg-surface shadow-lg py-1 z-40">
                  <button
                    type="button"
                    onClick={() => {
                      setBatchOpen(false);
                      onPlan?.();
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-ink hover:bg-sunken transition-colors"
                  >
                    生成分镜计划
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBatchOpen(false);
                      onBatch?.("portraits");
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-ink hover:bg-sunken transition-colors"
                  >
                    补齐角色定妆照
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBatchOpen(false);
                      onBatch?.("keyframes");
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-ink hover:bg-sunken transition-colors"
                  >
                    补齐首帧画面
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBatchOpen(false);
                      onBatch?.("tts");
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-ink hover:bg-sunken transition-colors"
                  >
                    补齐对白配音
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBatchOpen(false);
                      onBatch?.("videos");
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-ink hover:bg-sunken transition-colors"
                  >
                    补齐动态视频
                  </button>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => openDrawer(activeDrawer === "export" ? "none" : "export")}
              className="h-8 px-2.5 rounded border border-hairline bg-sunken text-ink hover:border-muted text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">导出成片</span>
            </button>

            <button
              type="button"
              onClick={() => openDrawer(activeDrawer === "copilot" ? "none" : "copilot")}
              className={`h-8 px-2.5 rounded border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                activeDrawer === "copilot"
                  ? "border-amber bg-amber-soft text-amber"
                  : "border-hairline bg-sunken text-ink hover:border-muted"
              }`}
              title="打开项目助手 (⌘K)"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber" strokeWidth={1.5} />
              <span className="hidden md:inline">助手</span>
              <kbd className="hidden lg:inline font-mono text-[10px] text-muted border border-hairline rounded px-1">
                ⌘K
              </kbd>
            </button>
          </>
        ) : null}

        <button
          type="button"
          onClick={() => openDrawer(activeDrawer === "settings" ? "none" : "settings")}
          className={`h-8 px-2.5 rounded border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
            activeDrawer === "settings"
              ? "border-amber bg-amber-soft text-amber"
              : "border-hairline bg-sunken text-ink hover:border-muted"
          }`}
          title="模型与引擎设置"
          aria-label="设置"
        >
          <Settings className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span className="hidden sm:inline">设置</span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          className="h-8 w-8 rounded border border-hairline bg-sunken text-muted hover:text-ink hover:border-muted inline-flex items-center justify-center transition-colors"
          title={theme === "dark" ? "切换浅色模式" : "切换暗房模式"}
          aria-label="明/暗切换"
        >
          {theme === "dark" ? (
            <Sun className="w-3.5 h-3.5" strokeWidth={1.5} />
          ) : (
            <Moon className="w-3.5 h-3.5" strokeWidth={1.5} />
          )}
        </button>
      </div>
    </header>
  );
}
