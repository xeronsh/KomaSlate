import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CaretDown,
  CaretUp,
  CircleNotch,
  DiceFive,
  FilmSlate,
  SlidersHorizontal,
  Sparkle,
  Trash,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import type { AspectRatio } from "@komaslate/shared";
import { api, type ProjectListItem } from "../lib/api";
import { playClapperSnap } from "../lib/clapperAudio";
import { isEditableTarget } from "../lib/shortcuts";
import { mediaUrl } from "../lib/timecode";
import { useStudioStore } from "../stores/studioStore";
import { TopBar } from "../components/TopBar";
import { SettingsDrawer } from "../components/SettingsDrawer";
import { ClapperOverlay } from "../components/ClapperOverlay";
import { CommandPalette, type CommandPaletteAction } from "../components/CommandPalette";
import {
  Button,
  EmptyState,
  Input,
  ProjectCardSkeleton,
  SimpleTooltip,
  Textarea,
} from "../components/ui";

const ASPECT_OPTIONS: { value: AspectRatio; label: string; frameClass: string }[] = [
  { value: "16:9", label: "16:9", frameClass: "w-4 h-2.5" },
  { value: "9:16", label: "9:16", frameClass: "w-2.5 h-4" },
  { value: "1:1", label: "1:1", frameClass: "w-3 h-3" },
];

const RANDOM_INSPIRATIONS: { genre: string; title: string; logline: string }[] = [
  {
    genre: "科幻",
    title: "深空修钟人",
    logline:
      "近地轨道废弃气象站里，失聪机械师林野每天准时校正一台停止走动的铜摆钟，直到窗外地球同步轨道上出现第二颗缓慢闪烁的蓝月。",
  },
  {
    genre: "科幻",
    title: "记忆当铺",
    logline:
      "地下地铁末班车停运后的街角，记忆当铺老板将客人典当的初雪气味封入玻璃安瓿瓶，却在瓶底看见自己十年前被删去的航站楼画面。",
  },
  {
    genre: "武侠",
    title: "芦苇渡残剑",
    logline:
      "秋水涨漫的渡口暮色中，断臂老船夫用竹篙接下黑衣杀手三招快剑，竹篙劈裂处露出一柄封尘二十年的青铜细刃。",
  },
  {
    genre: "武侠",
    title: "客栈听雨录",
    logline:
      "江南梅雨连下七夜，荒山客栈大堂四张八仙桌各自坐着互不相识的镖师、盲琴师与道童，窗外一道惊雷劈落，桌上茶盏同时震碎。",
  },
  {
    genre: "黑色悬疑",
    title: "暗房显影液",
    logline:
      "老城拆迁前的最后一夜，法医摄影师在地下室暗房冲洗一卷匿名胶卷，红灯下显影液里的陌生公寓窗台，赫然站着此刻正在敲门的人。",
  },
  {
    genre: "黑色悬疑",
    title: "雨夜红伞",
    logline:
      "台风登陆前的跨海大桥收费站，夜班警员从监控回放中发现，一辆黑色轿车连续四次通过同一条ETC通道，副驾红伞却每次换了不同的人。",
  },
  {
    genre: "都市日常",
    title: "天台晾衣绳",
    logline:
      "老式筒子楼顶层天台，互不往来的剪辑师与夜间面包师共用一根晾衣绳，被风吹乱的衬衫口袋里掉出一张写满配方的电影票根。",
  },
  {
    genre: "都市日常",
    title: "末班有轨电车",
    logline:
      "深秋零点的有轨电车穿过梧桐大道，车厢里只剩加班回家的女孩与抱着大提琴盒的老人，电车临时改道停在一座尚未开灯的海滨栈桥边。",
  },
  {
    genre: "超现实",
    title: "楼梯尽头的海",
    logline:
      "老旧居民楼三楼半的防盗门后没有四楼，推开门是一片没有潮汐的镜面浅海，漂浮着住户们遗失多年的钥匙、旧信封与发条玩具。",
  },
  {
    genre: "超现实",
    title: "时钟倒流街区",
    logline:
      "午后两点整，整条梧桐街的落叶同时悬停并飞回枝头，咖啡馆里打翻的拿铁重新聚拢回陶瓷杯，唯有橱窗外的小黑狗继续向前奔跑。",
  },
  {
    genre: "动画短片",
    title: "纸鹤信使",
    logline:
      "山谷邮局退休那天，最后一只由旧信纸折成的白鹤乘着季风飞越灯塔与云海，把一封迟到四十年的夏令营回信衔到海边画室窗台。",
  },
  {
    genre: "动画短片",
    title: "路灯修理工",
    logline:
      "住在城市高架桥缝隙里的小小灯匠背着黄铜梯子和星尘玻璃罐，每逢雾夜爬上熄灭的路灯罩，用微弱荧光点亮夜归人的斑马线。",
  },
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
  const setTheme = useStudioStore((s) => s.setTheme);
  const toggleTheme = useStudioStore((s) => s.toggleTheme);
  const triggerClapper = useStudioStore((s) => s.triggerClapper);
  const toggleDirectorGuides = useStudioStore((s) => s.toggleDirectorGuides);
  const toggleFilmStockMode = useStudioStore((s) => s.toggleFilmStockMode);

  const [logline, setLogline] = useState("");
  const [title, setTitle] = useState("");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("16:9");
  const [stylePresetId, setStylePresetId] = useState<string>("cinematic");
  const [stylePrompt, setStylePrompt] = useState<string>(STYLE_PRESETS[0].prompt);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [inspirationIdx, setInspirationIdx] = useState(-1);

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

  const handleRandomInspiration = () => {
    const nextIdx = (inspirationIdx + 1) % RANDOM_INSPIRATIONS.length;
    const picked = RANDOM_INSPIRATIONS[nextIdx];
    setInspirationIdx(nextIdx);
    setLogline(picked.logline);
    toast.success(`已填入灵感：${picked.genre} · ${picked.title}`);
  };

  const handlePaletteAction = (action: CommandPaletteAction) => {
    switch (action) {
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
    <div className="relative min-h-screen flex flex-col bg-ground text-ink ks-spotlight">
      <div aria-hidden="true" className="fixed inset-0 ks-grain" />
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

            {/* 4 Clickable 1-Click Story Starter Pills + Random Inspiration */}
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
                  <Sparkle className="size-3.5 text-amber" />
                  <span>{starter.label}</span>
                </Button>
              ))}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleRandomInspiration}
                className="rounded-full text-amber hover:text-amber hover:bg-amber-soft"
              >
                <DiceFive className="size-3.5" weight="duotone" />
                <span>随机灵感</span>
              </Button>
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
                            ? "font-mono tabular-nums text-ink gap-1.5"
                            : "font-mono tabular-nums text-muted hover:text-ink gap-1.5"
                        }
                      >
                        <span
                          aria-hidden="true"
                          className={`inline-block rounded-sm border border-current opacity-80 shrink-0 ${opt.frameClass}`}
                        />
                        <span>{opt.label}</span>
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
                  <SlidersHorizontal className="size-3.5" />
                  <span>微调片名与画风参数</span>
                  {showAdvanced ? (
                    <CaretUp className="size-3.5" />
                  ) : (
                    <CaretDown className="size-3.5" />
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
                  <CircleNotch className="size-4 animate-spin" />
                ) : (
                  <Sparkle className="size-4" weight="duotone" />
                )}
                <span>开始创作</span>
                <ArrowRight className="size-4" />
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <ProjectCardSkeleton />
              <ProjectCardSkeleton />
              <ProjectCardSkeleton />
            </div>
          ) : projects.length === 0 ? (
            <EmptyState
              icon={<FilmSlate className="size-5" weight="duotone" />}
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
                          className="w-full h-full object-cover select-none transition-transform duration-300 ease-craft group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-muted">
                          <FilmSlate className="size-5 opacity-40" weight="duotone" />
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
                          <Trash className="size-3.5" />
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

      <ClapperOverlay />

      {activeDrawer === "settings" ? <SettingsDrawer /> : null}
    </div>
  );
}
