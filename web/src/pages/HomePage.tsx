import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CaretUpDown,
  Check,
  FilmSlate,
  GearSix,
  MagnifyingGlass,
  Plus,
  SquaresFour,
  Trash,
  X,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { api, type ProjectListItem } from "../lib/api";
import { playClapperSnap } from "../lib/clapperAudio";
import { cn } from "../lib/cn";
import { isEditableTarget } from "../lib/shortcuts";
import { mediaUrl } from "../lib/timecode";
import { STUDIO_THEMES, useStudioStore } from "../stores/studioStore";
import { BrandLogo } from "../components/BrandLogo";
import { ClapperOverlay } from "../components/ClapperOverlay";
import { CommandPalette, type CommandPaletteAction } from "../components/CommandPalette";
import { CreateProjectDialog } from "../components/CreateProjectDialog";
import { SettingsDrawer } from "../components/SettingsDrawer";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  EmptyState,
  Input,
  InputSlot,
  Kbd,
  ProjectCardSkeleton,
  SimpleTooltip,
} from "../components/ui";

const BRAND_EASTER_CLICKS_REQUIRED = 5;
const BRAND_EASTER_WINDOW_MS = 2000;
let recentBrandClickTimestamps: number[] = [];

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "刚刚";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "刚刚";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} 小时前`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay} 天前`;
  return new Date(ts).toLocaleDateString("zh-CN");
}

export function HomePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const theme = useStudioStore((s) => s.theme);
  const activeDrawer = useStudioStore((s) => s.activeDrawer);
  const openDrawer = useStudioStore((s) => s.openDrawer);
  const setTheme = useStudioStore((s) => s.setTheme);
  const toggleTheme = useStudioStore((s) => s.toggleTheme);
  const triggerClapper = useStudioStore((s) => s.triggerClapper);
  const toggleDirectorGuides = useStudioStore((s) => s.toggleDirectorGuides);
  const toggleFilmStockMode = useStudioStore((s) => s.toggleFilmStockMode);

  const [createOpen, setCreateOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: api.listProjects,
  });

  const deleteProject = useMutation({
    mutationFn: (id: string) => api.deleteProject(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast.success("已删除项目");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "删除失败");
    },
  });

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((proj) => {
      const titleMatch = proj.title.toLowerCase().includes(q);
      const loglineMatch = (proj.logline ?? "").toLowerCase().includes(q);
      return titleMatch || loglineMatch;
    });
  }, [projects, searchQuery]);

  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        if (isEditableTarget(e.target) && document.activeElement?.tagName === "TEXTAREA") {
          return;
        }
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleBrandClick = () => {
    const now = Date.now();
    const recent = recentBrandClickTimestamps.filter(
      (ts) => now - ts <= BRAND_EASTER_WINDOW_MS,
    );
    recent.push(now);
    if (recent.length >= BRAND_EASTER_CLICKS_REQUIRED) {
      recentBrandClickTimestamps = [];
      triggerClapper("KomaSlate Studio");
      playClapperSnap();
    } else {
      recentBrandClickTimestamps = recent;
    }
  };

  const handleCardKeyDown = (projectId: string) => (e: KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      navigate(`/projects/${projectId}`);
    }
  };

  const handlePaletteAction = (action: CommandPaletteAction) => {
    switch (action) {
      case "new-shot":
        setCreateOpen(true);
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
        triggerClapper("KomaSlate Studio");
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
      default:
        toast.info("请先创建或打开一个分镜项目");
        break;
    }
  };

  return (
    <div className="relative h-dvh flex overflow-hidden bg-ground text-ink">
      <div aria-hidden="true" className="fixed inset-0 ks-grain" />

      {/* Left Slim Studio Rail */}
      <aside
        aria-label="工作室侧栏"
        className="w-[228px] shrink-0 border-r border-[var(--gray-a4)] bg-[var(--color-panel-translucent)] backdrop-blur-xl hidden md:flex flex-col justify-between p-4 select-none"
      >
        <div className="flex flex-col gap-5">
          <Link
            to="/"
            onClick={handleBrandClick}
            className="inline-flex items-center px-1 py-0.5 rounded-md w-fit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-a8)] focus-visible:ring-offset-1 focus-visible:ring-offset-ground"
          >
            <BrandLogo size="md" />
          </Link>

          <Button
            variant="primary"
            size="lg"
            onClick={() => setCreateOpen(true)}
            className="w-full justify-center"
          >
            <Plus className="size-4" />
            <span>新建分镜</span>
          </Button>

          <nav aria-label="控制台导航" className="flex flex-col gap-1">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setSearchQuery("")}
              className="w-full justify-between px-2.5 bg-surface-hover/80 text-ink border-hairline"
            >
              <span className="flex items-center gap-2">
                <SquaresFour className="size-4 text-ink" />
                <span>全部项目</span>
              </span>
              <span className="font-mono text-xs text-muted tabular-nums">
                {projects.length}
              </span>
            </Button>

            <Button
              variant="ghost"
              size="md"
              onClick={() => setPaletteOpen(true)}
              className="w-full justify-between px-2.5 text-muted hover:text-ink"
            >
              <span className="flex items-center gap-2">
                <MagnifyingGlass className="size-4" />
                <span>命令面板</span>
              </span>
              <Kbd>⌘K</Kbd>
            </Button>

            <Button
              variant="ghost"
              size="md"
              onClick={() => openDrawer(activeDrawer === "settings" ? "none" : "settings")}
              className={cn(
                "w-full justify-start px-2.5 gap-2",
                activeDrawer === "settings"
                  ? "bg-surface-hover text-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              <GearSix className="size-4" />
              <span>模型设置</span>
            </Button>
          </nav>
        </div>

        {/* Bottom Collapsed Theme Selector */}
        <div className="pt-3 border-t border-hairline">
          <DropdownMenu>
            <DropdownMenuTrigger>
              <Button
                type="button"
                variant="ghost"
                size="md"
                aria-label="暗房主题"
                className="w-full justify-between px-2.5 text-muted hover:text-ink"
              >
                <span className="flex items-center gap-2 min-w-0">
                  {(() => {
                    const activeThemeMeta =
                      STUDIO_THEMES.find((t) => t.id === theme) ?? STUDIO_THEMES[0];
                    return (
                      <>
                        <span
                          aria-hidden="true"
                          className="inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-border-strong"
                          style={{ backgroundColor: activeThemeMeta.swatchGround }}
                        >
                          <span
                            className="size-2 rounded-full border border-black/20"
                            style={{ backgroundColor: activeThemeMeta.swatchAccent }}
                          />
                        </span>
                        <span className="truncate text-sm text-ink">{activeThemeMeta.label}</span>
                      </>
                    );
                  })()}
                </span>
                <CaretUpDown className="size-3.5 shrink-0 text-subtle" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="w-56">
              <DropdownMenuLabel>摄影暗房主题</DropdownMenuLabel>
              {STUDIO_THEMES.map((t) => {
                const active = theme === t.id;
                return (
                  <DropdownMenuItem
                    key={t.id}
                    onSelect={() => setTheme(t.id)}
                    className="justify-between gap-2"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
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
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink">
                          {t.label}
                        </span>
                        <span className="block truncate text-xs text-muted">
                          {t.description}
                        </span>
                      </span>
                    </span>
                    {active ? <Check className="size-4 shrink-0 text-amber" /> : null}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      {/* Right Portfolio Gallery Column */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Mobile Compact Header */}
        <header className="md:hidden sticky top-0 z-topbar h-12 shrink-0 border-b border-hairline bg-ground/90 backdrop-blur-md px-4 flex items-center justify-between gap-2 select-none">
          <Link
            to="/"
            onClick={handleBrandClick}
            className="flex items-center shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-a8)] focus-visible:ring-offset-1 focus-visible:ring-offset-ground"
          >
            <BrandLogo size="sm" />
          </Link>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => openDrawer(activeDrawer === "settings" ? "none" : "settings")}
              aria-label="模型设置"
            >
              <GearSix className="size-4" />
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-3.5" />
              <span>新建分镜</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 min-w-0 overflow-y-auto px-6 sm:px-10 py-8">
          <div className="max-w-6xl mx-auto flex flex-col gap-7">
            {/* Calm Gallery Header */}
            <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-ink">项目片场</h1>
                <p className="mt-1 text-sm text-muted">管理你的分镜工程与成片交付</p>
              </div>

              <div className="w-full sm:w-64 shrink-0">
                <Input
                  type="text"
                  size="md"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索项目片名或故事…"
                  aria-label="搜索项目"
                >
                  <InputSlot side="left">
                    <MagnifyingGlass className="size-4 text-muted" />
                  </InputSlot>
                  {searchQuery ? (
                    <InputSlot side="right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setSearchQuery("")}
                        aria-label="清空搜索"
                        className="h-6 w-6 text-muted hover:text-ink"
                      >
                        <X className="size-3.5" />
                      </Button>
                    </InputSlot>
                  ) : null}
                </Input>
              </div>
            </header>

            {/* Gallery Content */}
            {isLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                <ProjectCardSkeleton />
                <ProjectCardSkeleton />
                <ProjectCardSkeleton />
              </div>
            ) : projects.length === 0 ? (
              <EmptyState
                icon={<FilmSlate className="size-5" weight="duotone" />}
                title="暂无分镜项目"
                description="从一句故事灵感开始，拆解角色圣经、生成关键帧画面并导出动态预演。"
                action={
                  <Button
                    variant="accent"
                    size="lg"
                    onClick={() => setCreateOpen(true)}
                  >
                    <Plus className="size-4" />
                    <span>创建第一个分镜项目</span>
                  </Button>
                }
              />
            ) : filteredProjects.length === 0 ? (
              <EmptyState
                icon={<MagnifyingGlass className="size-5" weight="duotone" />}
                title="未找到匹配项目"
                description="尝试更换关键词或清空搜索条件。"
                action={
                  <Button
                    variant="outline"
                    size="md"
                    onClick={() => setSearchQuery("")}
                  >
                    清除搜索
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {filteredProjects.map((proj: ProjectListItem) => {
                  const cover = mediaUrl(proj.coverPath);
                  const shotCount = typeof proj.shotCount === "number" ? proj.shotCount : 0;
                  return (
                    <article
                      key={proj.id}
                      role="link"
                      tabIndex={0}
                      onClick={() => navigate(`/projects/${proj.id}`)}
                      onKeyDown={handleCardKeyDown(proj.id)}
                      className="group relative rounded-lg border border-[var(--gray-a4)] bg-[var(--color-panel-solid)] shadow-[var(--shadow-2)] hover:border-[var(--accent-a7)] hover:shadow-[var(--shadow-4)] overflow-hidden cursor-pointer transition-all duration-150 ease-craft flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-a8)] focus-visible:ring-offset-1 focus-visible:ring-offset-ground"
                    >
                      <div className="aspect-video w-full bg-sunken relative overflow-hidden">
                        {cover ? (
                          <img
                            src={cover}
                            alt={proj.title}
                            className="w-full h-full object-cover select-none transition-transform duration-300 ease-craft group-hover:scale-[1.02]"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-surface-elevated via-sunken to-ground transition-transform duration-300 ease-craft group-hover:scale-[1.02]">
                            <FilmSlate className="size-6 text-muted/40" weight="duotone" />
                          </div>
                        )}

                        <span className="absolute bottom-2.5 left-2.5 rounded-sm border border-white/15 bg-black/70 backdrop-blur-md px-2 py-0.5 font-mono text-xs text-white tabular-nums">
                          {proj.aspectRatio} · {shotCount} 镜
                        </span>

                        <SimpleTooltip content="删除项目">
                          <Button
                            variant="glass"
                            size="icon-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteProject.mutate(proj.id);
                            }}
                            className="absolute top-2.5 right-2.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-error transition-opacity duration-150 ease-craft"
                            aria-label={`删除项目 ${proj.title}`}
                          >
                            <Trash className="size-3.5" />
                          </Button>
                        </SimpleTooltip>
                      </div>

                      <div className="px-4 py-3 flex items-center justify-between gap-3">
                        <h2 className="text-sm font-medium text-ink truncate">{proj.title}</h2>
                        <span className="text-xs text-muted tabular-nums shrink-0">
                          {formatRelativeTime(proj.updatedAt)}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      </div>

      <CreateProjectDialog open={createOpen} onOpenChange={setCreateOpen} />

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onAction={handlePaletteAction}
      />

      <ClapperOverlay />

      {activeDrawer === "settings" ? <SettingsDrawer /> : null}
    </div>
  );
}
