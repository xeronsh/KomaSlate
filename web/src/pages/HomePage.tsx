import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, ChevronDown, ChevronUp, Film, Loader2, SlidersHorizontal, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { AspectRatio } from "@komaslate/shared";
import { api, type ProjectListItem } from "../lib/api";
import { isEditableTarget } from "../lib/shortcuts";
import { mediaUrl } from "../lib/timecode";
import { useStudioStore } from "../stores/studioStore";
import { TopBar } from "../components/TopBar";
import { SettingsDrawer } from "../components/SettingsDrawer";
import { CommandPalette, type CommandPaletteAction } from "../components/CommandPalette";
import {
  Button,
  EmptyState,
  Input,
  SimpleTooltip,
  Textarea,
} from "../components/ui";

const ASPECT_OPTIONS: { value: AspectRatio; label: string }[] = [
  { value: "16:9", label: "16:9" },
  { value: "9:16", label: "9:16" },
  { value: "1:1", label: "1:1" },
];

const STORY_STARTERS: { label: string; logline: string }[] = [
  {
    label: "赛博雨夜侦探",
    logline:
      "霓虹雨夜的立体高架下，机械义眼侦探陈默在全息广告牌冷光中捡到一枚仍在运转的旧世纪录音芯片，全城通缉警报随即响起。",
  },
  {
    label: "古刹风雪剑客",
    logline:
      "暴雪封山的千年古刹外，披着破旧蓑衣的女剑客踏雪而来，大殿檐角冰棱坠地碎裂的瞬间，门内三盏长明灯同时熄灭。",
  },
  {
    label: "凌晨便利店微电影",
    logline:
      "凌晨四点的街角便利店，值夜班的大学生林昼为避雨的流浪乐手温了一杯热豆浆，两人在关东煮蒸汽与玻璃雨痕间聊起未完成的歌。",
  },
  {
    label: "未来都市猫咪漫游",
    logline:
      "2099 年悬浮生态城的清晨，一只佩戴微型翻译项圈的橘猫溜出温室阳台，穿过悬浮列车轨道与空中花市，替独居老人找回旧照片。",
  },
];

interface StyleSwatchPreset {
  id: string;
  label: string;
  swatch: string;
  prompt: string;
}

const STYLE_PRESETS: StyleSwatchPreset[] = [
  {
    id: "cinematic",
    label: "电影写实",
    swatch: "linear-gradient(135deg, #1E293B 0%, #D97706 100%)",
    prompt:
      "35mm anamorphic cinema still, natural film grain, moody key lighting, shallow depth of field",
  },
  {
    id: "shinkai",
    label: "新海诚动画",
    swatch: "linear-gradient(135deg, #2563EB 0%, #F472B6 55%, #FBBF24 100%)",
    prompt:
      "Makoto Shinkai theatrical anime frame, luminous volumetric clouds, crisp reflections, emotional twilight sky",
  },
  {
    id: "cyber",
    label: "赛博霓虹",
    swatch: "linear-gradient(135deg, #06B6D4 0%, #4F46E5 55%, #EC4899 100%)",
    prompt:
      "rain-slicked night street, tungsten and cyan neon reflections, cinematic cyberpunk realism",
  },
  {
    id: "inkwash",
    label: "水墨国漫",
    swatch: "linear-gradient(135deg, #18181B 0%, #71717A 55%, #E4E4E7 100%)",
    prompt:
      "Chinese ink-wash animation aesthetic, expressive brushwork, misty negative space, subtle mineral pigment accents",
  },
  {
    id: "noir",
    label: "胶片悬疑",
    swatch: "linear-gradient(135deg, #09090B 0%, #52525B 65%, #F59E0B 100%)",
    prompt:
      "high-contrast 35mm film noir suspense, dramatic chiaroscuro venetian shadows, subtle silver halide grain",
  },
];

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
  const activeDrawer = useStudioStore((s) => s.activeDrawer);
  const openDrawer = useStudioStore((s) => s.openDrawer);
  const toggleTheme = useStudioStore((s) => s.toggleTheme);

  const [logline, setLogline] = useState("");
  const [title, setTitle] = useState("");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("16:9");
  const [stylePresetId, setStylePresetId] = useState<string>("cinematic");
  const [stylePrompt, setStylePrompt] = useState<string>(STYLE_PRESETS[0].prompt);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: api.listProjects,
  });

  const createAndPlan = useMutation({
    mutationFn: async () => {
      const cleanLogline = logline.trim();
      if (!cleanLogline) {
        throw new Error("请先输入你的故事创意");
      }
      const derivedTitle =
        title.trim() || cleanLogline.slice(0, 22) + (cleanLogline.length > 22 ? "…" : "");

      const created = await api.createProject({
        title: derivedTitle,
        logline: cleanLogline,
        aspectRatio,
        stylePrompt: stylePrompt.trim(),
      });

      await api.planProject(created.id, { prompt: cleanLogline, preserveLocked: true });
      return created;
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast.success("项目已创建，正在生成分镜计划");
      navigate(`/projects/${created.id}`);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "创建项目失败");
    },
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

  const handlePresetChange = (preset: StyleSwatchPreset) => {
    setStylePresetId(preset.id);
    setStylePrompt(preset.prompt);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createAndPlan.mutate();
  };

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      if (!createAndPlan.isPending) {
        createAndPlan.mutate();
      }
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
      case "settings":
        openDrawer("settings");
        break;
      case "theme":
        toggleTheme();
        break;
      case "home":
        navigate("/");
        break;
      default:
        toast.info("请先创建或打开一个分镜项目");
        break;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-ground text-ink ks-spotlight">
      <TopBar mode="home" onOpenCommandPalette={() => setPaletteOpen(true)} />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-8 pb-16 flex flex-col gap-12">
        {/* Sculptural Darkroom Hero + Composer Island */}
        <section aria-label="新建分镜项目" className="w-full max-w-3xl mx-auto flex flex-col gap-6">
          <div className="text-center">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">
              从一句灵感，拍出电影分镜
            </h1>
            <p className="mt-2 text-sm text-muted">
              输入故事画面与美术基调，一键拆解角色圣经、关键帧与动态预演。
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-hairline bg-surface shadow-specular p-4 flex flex-col gap-3.5 transition-colors duration-150 ease-craft focus-within:border-border-strong"
          >
            <Textarea
              rows={3}
              value={logline}
              onChange={(e) => setLogline(e.target.value)}
              onKeyDown={handleTextareaKeyDown}
              placeholder="输入你的故事创意，描述你的故事画面或情节… 按 ⌘Enter 开拍"
              className="border-0 bg-transparent shadow-none px-1 py-1 text-base leading-6 resize-none focus-visible:ring-0 focus-visible:ring-offset-0"
            />

            {/* 4 Clickable 1-Click Story Starter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {STORY_STARTERS.map((starter) => (
                <Button
                  key={starter.label}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setLogline(starter.logline)}
                  className="rounded-full text-muted hover:text-ink"
                >
                  <Sparkles className="size-3.5 text-amber" strokeWidth={1.5} />
                  <span>{starter.label}</span>
                </Button>
              ))}
            </div>

            {/* 5 Visual Style Swatch Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5" role="group" aria-label="视觉画风">
              {STYLE_PRESETS.map((preset) => {
                const active = stylePresetId === preset.id;
                return (
                  <Button
                    key={preset.id}
                    type="button"
                    variant={active ? "secondary" : "outline"}
                    size="sm"
                    aria-pressed={active}
                    onClick={() => handlePresetChange(preset)}
                    className={
                      active
                        ? "border-amber/60 bg-amber-soft text-ink hover:bg-amber-soft"
                        : "text-muted hover:text-ink"
                    }
                  >
                    <span
                      className="size-3.5 rounded-sm border border-white/15 shrink-0"
                      style={{ backgroundImage: preset.swatch }}
                    />
                    <span>{preset.label}</span>
                  </Button>
                );
              })}
            </div>

            {/* Discreet Optional Title & Style Prompt Override */}
            {showAdvanced ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-hairline">
                <Input
                  type="text"
                  size="md"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="项目片名（可选，默认自动截取）"
                />
                <Input
                  type="text"
                  size="md"
                  value={stylePrompt}
                  onChange={(e) => {
                    setStylePresetId("custom");
                    setStylePrompt(e.target.value);
                  }}
                  placeholder="自定义画面风格提示词"
                  className="font-mono text-xs"
                />
              </div>
            ) : null}

            {/* Bottom Control Bar: Segmented Aspect Ratio + Toggle + Accent CTA */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-hairline">
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="inline-flex items-center rounded-md border border-hairline bg-sunken p-0.5"
                  role="group"
                  aria-label="画幅比例"
                >
                  {ASPECT_OPTIONS.map((opt) => {
                    const active = aspectRatio === opt.value;
                    return (
                      <Button
                        key={opt.value}
                        type="button"
                        variant={active ? "secondary" : "ghost"}
                        size="sm"
                        aria-pressed={active}
                        onClick={() => setAspectRatio(opt.value)}
                        className={
                          active
                            ? "font-mono tabular-nums text-ink"
                            : "font-mono tabular-nums text-muted hover:text-ink"
                        }
                      >
                        {opt.label}
                      </Button>
                    );
                  })}
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="text-muted hover:text-ink"
                >
                  <SlidersHorizontal className="size-3.5" strokeWidth={1.5} />
                  <span>微调片名与画风参数</span>
                  {showAdvanced ? (
                    <ChevronUp className="size-3.5" strokeWidth={1.5} />
                  ) : (
                    <ChevronDown className="size-3.5" strokeWidth={1.5} />
                  )}
                </Button>
              </div>

              <Button
                type="submit"
                variant="accent"
                size="lg"
                disabled={createAndPlan.isPending}
                aria-label="创建并生成分镜"
                className="font-semibold"
              >
                {createAndPlan.isPending ? (
                  <Loader2 className="size-4 animate-spin" strokeWidth={1.5} />
                ) : (
                  <Sparkles className="size-4" strokeWidth={1.5} />
                )}
                <span>开始创作</span>
                <ArrowRight className="size-4" strokeWidth={1.5} />
              </Button>
            </div>
          </form>
        </section>

        {/* Project Library Grid */}
        <section aria-label="项目库" className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-md font-medium text-ink">最近项目</h2>
              <span className="font-mono text-xs text-muted tabular-nums">
                {projects.length}
              </span>
            </div>
          </div>

          {isLoading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-muted">
              <Loader2 className="size-4 animate-spin text-amber" strokeWidth={1.5} />
              <span>正在加载项目库…</span>
            </div>
          ) : projects.length === 0 ? (
            <EmptyState
              icon={<Film className="size-5" strokeWidth={1.5} />}
              title="暂无项目"
              description="在上方输入创意即可开启第一部作品。"
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {projects.map((proj: ProjectListItem) => {
                const cover = mediaUrl(proj.coverPath);
                const shotCount = typeof proj.shotCount === "number" ? proj.shotCount : 0;
                return (
                  <article
                    key={proj.id}
                    role="link"
                    tabIndex={0}
                    onClick={() => navigate(`/projects/${proj.id}`)}
                    onKeyDown={handleCardKeyDown(proj.id)}
                    className="group relative rounded-lg border border-hairline bg-surface shadow-specular hover:border-border-strong overflow-hidden cursor-pointer transition-colors duration-150 ease-craft flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/70 focus-visible:ring-offset-1 focus-visible:ring-offset-ground"
                  >
                    <div className="aspect-video w-full bg-sunken relative overflow-hidden">
                      {cover ? (
                        <img
                          src={cover}
                          alt={proj.title}
                          className="w-full h-full object-cover select-none"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-muted">
                          <Film className="size-5 opacity-35" strokeWidth={1.5} />
                        </div>
                      )}

                      <SimpleTooltip content="删除项目">
                        <Button
                          variant="glass"
                          size="icon-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteProject.mutate(proj.id);
                          }}
                          className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-error transition-opacity duration-150 ease-craft"
                          aria-label={`删除项目 ${proj.title}`}
                        >
                          <Trash2 className="size-3.5" strokeWidth={1.5} />
                        </Button>
                      </SimpleTooltip>
                    </div>

                    <div className="p-3.5 flex flex-col gap-1">
                      <h3 className="text-sm font-medium text-ink truncate">{proj.title}</h3>
                      <div className="flex items-center gap-2 text-xs text-muted tabular-nums">
                        <span>{formatRelativeTime(proj.updatedAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{shotCount} 镜</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{proj.aspectRatio}</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onAction={handlePaletteAction}
      />

      {activeDrawer === "settings" ? <SettingsDrawer /> : null}
    </div>
  );
}
