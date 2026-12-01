import { useState, type FormEvent, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CaretDown,
  CaretUp,
  CircleNotch,
  DiceFive,
  SlidersHorizontal,
  Sparkle,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import type { AspectRatio } from "@komaslate/shared";
import { api } from "../lib/api";
import { cn } from "../lib/cn";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Textarea,
} from "./ui";

export interface CreateProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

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
];

interface VisualStylePreset {
  id: string;
  label: string;
  image: string;
  prompt: string;
}

const VISUAL_STYLE_PRESETS: VisualStylePreset[] = [
  {
    id: "cinematic",
    label: "电影写实",
    image: "/styles/cinematic.jpg",
    prompt:
      "35mm anamorphic cinema still, natural film grain, moody key lighting, shallow depth of field",
  },
  {
    id: "anime",
    label: "剧场动画",
    image: "/styles/anime.jpg",
    prompt:
      "theatrical anime feature film frame, luminous volumetric lighting, crisp reflections, expressive atmosphere",
  },
  {
    id: "closeup",
    label: "暖调人像",
    image: "/styles/closeup.jpg",
    prompt:
      "intimate warm tungsten portrait cinematography, 50mm f/1.4 shallow depth of field, golden filmic skin tones",
  },
  {
    id: "noir",
    label: "胶片悬疑",
    image: "/styles/noir.jpg",
    prompt:
      "high-contrast 35mm film noir suspense, dramatic chiaroscuro venetian shadows, subtle silver halide grain",
  },
];

export function CreateProjectDialog({ open, onOpenChange }: CreateProjectDialogProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [logline, setLogline] = useState("");
  const [title, setTitle] = useState("");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("16:9");
  const [stylePresetId, setStylePresetId] = useState<string>("cinematic");
  const [stylePrompt, setStylePrompt] = useState<string>(VISUAL_STYLE_PRESETS[0].prompt);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [inspirationIdx, setInspirationIdx] = useState(-1);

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
      onOpenChange(false);
      navigate(`/projects/${created.id}`);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "创建项目失败");
    },
  });

  const handlePresetChange = (preset: VisualStylePreset) => {
    setStylePresetId(preset.id);
    setStylePrompt(preset.prompt);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!createAndPlan.isPending) {
      createAndPlan.mutate();
    }
  };

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      if (!createAndPlan.isPending) {
        createAndPlan.mutate();
      }
    }
  };

  const handleRandomInspiration = () => {
    const nextIdx = (inspirationIdx + 1) % RANDOM_INSPIRATIONS.length;
    const picked = RANDOM_INSPIRATIONS[nextIdx];
    setInspirationIdx(nextIdx);
    setLogline(picked.logline);
    toast.success(`已填入灵感：${picked.genre} · ${picked.title}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>新建分镜项目</DialogTitle>
          <DialogDescription>
            输入故事画面与美术基调，一键拆解角色圣经、关键帧与动态预演。
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <DialogBody className="flex flex-col gap-5">
            {/* Story Logline */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="create-project-logline" className="text-xs font-medium text-muted">
                  故事创意与分镜提示
                </label>
                <span className="font-mono text-xs text-subtle tabular-nums">⌘Enter 开拍</span>
              </div>

              <Textarea
                id="create-project-logline"
                rows={4}
                value={logline}
                onChange={(e) => setLogline(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder="描述你的故事开场、人物冲突或关键镜头画面…"
                className="text-base leading-6 resize-none"
              />

              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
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
            </div>

            {/* 4 Real Cinema Visual Style Cards */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted">视觉画风</span>
              <div
                className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
                role="group"
                aria-label="视觉画风"
              >
                {VISUAL_STYLE_PRESETS.map((preset) => {
                  const active = stylePresetId === preset.id;
                  return (
                    <Button
                      key={preset.id}
                      type="button"
                      variant="outline"
                      aria-pressed={active}
                      onClick={() => handlePresetChange(preset)}
                      className={cn(
                        "h-auto p-1.5 flex-col items-stretch gap-1.5 whitespace-normal rounded-md",
                        active
                          ? "border-amber ring-2 ring-amber/40 bg-amber-soft/50 text-ink hover:bg-amber-soft/60 hover:border-amber"
                          : "border-hairline bg-sunken/60 text-muted hover:text-ink",
                      )}
                    >
                      <div className="aspect-video w-full overflow-hidden rounded-sm bg-sunken">
                        <img
                          src={preset.image}
                          alt={preset.label}
                          className="w-full h-full object-cover select-none"
                        />
                      </div>
                      <span className="text-xs font-medium text-center truncate">{preset.label}</span>
                    </Button>
                  );
                })}
              </div>
            </div>

            {/* Aspect Ratio & Discreet Advanced Toggle */}
            <div className="flex flex-col gap-2.5 pt-1 border-t border-hairline">
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5">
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
                        className={cn(
                          "font-mono tabular-nums gap-1.5",
                          active ? "text-ink" : "text-muted hover:text-ink",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "inline-block rounded-sm border border-current opacity-80 shrink-0",
                            opt.frameClass,
                          )}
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
                  <span>片名与高级词</span>
                  {showAdvanced ? (
                    <CaretUp className="size-3.5" />
                  ) : (
                    <CaretDown className="size-3.5" />
                  )}
                </Button>
              </div>

              {showAdvanced ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => onOpenChange(false)}
              disabled={createAndPlan.isPending}
            >
              取消
            </Button>
            <Button
              type="submit"
              variant="accent"
              size="lg"
              disabled={createAndPlan.isPending}
              className="font-semibold"
            >
              {createAndPlan.isPending ? (
                <CircleNotch className="size-4 animate-spin" />
              ) : (
                <Sparkle className="size-4" weight="duotone" />
              )}
              <span>创建并生成分镜</span>
              <ArrowRight className="size-4" />
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
