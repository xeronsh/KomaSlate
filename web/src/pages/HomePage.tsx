import { useState, type FormEvent, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Film, Loader2, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { AspectRatio } from "@komaslate/shared";
import { api, type ProjectListItem } from "../lib/api";
import { mediaUrl } from "../lib/timecode";
import { useStudioStore } from "../stores/studioStore";
import { TopBar } from "../components/TopBar";
import { SettingsDrawer } from "../components/SettingsDrawer";
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  Textarea,
} from "../components/ui";

const ASPECT_OPTIONS: { value: AspectRatio; label: string }[] = [
  { value: "16:9", label: "16:9 横屏电影" },
  { value: "9:16", label: "9:16 竖屏短剧" },
  { value: "1:1", label: "1:1 方形画幅" },
];

const STYLE_PRESETS: { id: string; label: string; prompt: string }[] = [
  {
    id: "cinematic",
    label: "电影写实",
    prompt: "35mm anamorphic cinema still, natural film grain, moody key lighting, shallow depth of field",
  },
  {
    id: "anime",
    label: "剧场版动画",
    prompt: "high-detail theatrical anime frame, crisp lineart, atmospheric sky lighting, cel-shaded depth",
  },
  {
    id: "noir",
    label: "黑白胶片",
    prompt: "high-contrast monochrome 35mm Tri-X film noir, dramatic chiaroscuro shadows",
  },
  {
    id: "cyber",
    label: "赛博霓虹",
    prompt: "rain-slicked night street, tungsten and cyan neon reflections, cinematic cyberpunk realism",
  },
  {
    id: "custom",
    label: "自定义画风",
    prompt: "",
  },
];

export function HomePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const activeDrawer = useStudioStore((s) => s.activeDrawer);

  const [logline, setLogline] = useState("");
  const [title, setTitle] = useState("");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("16:9");
  const [stylePresetId, setStylePresetId] = useState<string>("cinematic");
  const [stylePrompt, setStylePrompt] = useState<string>(STYLE_PRESETS[0].prompt);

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

  const handlePresetChange = (id: string) => {
    setStylePresetId(id);
    const found = STYLE_PRESETS.find((p) => p.id === id);
    if (found && found.id !== "custom") {
      setStylePrompt(found.prompt);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createAndPlan.mutate();
  };

  const handleCardKeyDown = (projectId: string) => (e: KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      navigate(`/projects/${projectId}`);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-ground text-ink">
      <TopBar mode="home" />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-8">
        {/* Hero Studio Card */}
        <section aria-label="新建分镜项目" className="w-full max-w-3xl mx-auto">
          <div className="mb-5 text-center">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">
              把故事一句句拍成电影分镜
            </h1>
            <p className="mt-1.5 text-sm text-muted">
              输入创意，设定画幅与美术风格，一键生成角色圣经、分镜首帧与动态预演。
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-lg border border-hairline bg-surface p-5 flex flex-col gap-4"
          >
            <div className="flex flex-col gap-2">
              <Input
                type="text"
                size="md"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="项目片名（可选，留空将自动从创意截取）"
              />
              <Textarea
                rows={4}
                value={logline}
                onChange={(e) => setLogline(e.target.value)}
                placeholder="输入你的故事创意…（例如：凌晨三点的霓虹雨巷，机械修理师阿林在废弃公交站捡到一只会说话的故障怀表）"
                className="resize-y"
              />
            </div>

            {/* Aspect Ratio & Style Preset Controls */}
            <div className="flex flex-col gap-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="画幅比例">
                  {ASPECT_OPTIONS.map((opt) => {
                    const active = aspectRatio === opt.value;
                    return (
                      <Button
                        key={opt.value}
                        type="button"
                        variant={active ? "secondary" : "outline"}
                        size="md"
                        aria-pressed={active}
                        onClick={() => setAspectRatio(opt.value)}
                        className={
                          active
                            ? "border-amber bg-amber-soft text-amber hover:bg-amber-soft hover:border-amber"
                            : "text-muted hover:text-ink"
                        }
                      >
                        <span className="font-mono tabular-nums">{opt.value}</span>
                        <span className="hidden sm:inline">
                          {opt.label.replace(`${opt.value} `, "")}
                        </span>
                      </Button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <label htmlFor="style-preset" className="text-xs text-muted shrink-0">
                    风格预设
                  </label>
                  <Select value={stylePresetId} onValueChange={handlePresetChange}>
                    <SelectTrigger id="style-preset" className="w-40">
                      <SelectValue placeholder="选择风格预设" />
                    </SelectTrigger>
                    <SelectContent>
                      {STYLE_PRESETS.map((preset) => (
                        <SelectItem key={preset.id} value={preset.id}>
                          {preset.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Input
                type="text"
                size="md"
                value={stylePrompt}
                onChange={(e) => {
                  setStylePresetId("custom");
                  setStylePrompt(e.target.value);
                }}
                placeholder="自定义画面风格提示词（应用于全片角色与镜头统一视觉基调）"
                className="font-mono text-xs"
              />
            </div>

            <div className="flex items-center justify-end pt-1">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={createAndPlan.isPending}
                className="font-semibold"
              >
                {createAndPlan.isPending ? (
                  <Loader2 className="size-4 animate-spin" strokeWidth={1.5} />
                ) : (
                  <Sparkles className="size-4" strokeWidth={1.5} />
                )}
                <span>创建并生成分镜</span>
                <ArrowRight className="size-4" strokeWidth={1.5} />
              </Button>
            </div>
          </form>
        </section>

        {/* Project Library Grid */}
        <section aria-label="项目库" className="flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-hairline pb-2">
            <h2 className="text-md font-medium text-ink">最近项目</h2>
            <Badge variant="neutral" className="font-mono tabular-nums">
              {projects.length} 个项目
            </Badge>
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
                return (
                  <article
                    key={proj.id}
                    role="link"
                    tabIndex={0}
                    onClick={() => navigate(`/projects/${proj.id}`)}
                    onKeyDown={handleCardKeyDown(proj.id)}
                    className="group relative rounded-md border border-hairline bg-surface hover:border-border-strong overflow-hidden cursor-pointer transition-colors duration-150 ease-craft flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/70 focus-visible:ring-offset-1 focus-visible:ring-offset-ground"
                  >
                    <div className="aspect-video w-full bg-sunken relative overflow-hidden">
                      {cover ? (
                        <img
                          src={cover}
                          alt={proj.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-muted">
                          <Film className="size-5 opacity-40" strokeWidth={1.5} />
                        </div>
                      )}

                      <div className="absolute top-2 left-2 flex items-center gap-1.5">
                        <Badge variant="neutral" className="bg-ground/85 font-mono tabular-nums text-ink">
                          {proj.aspectRatio}
                        </Badge>
                        {typeof proj.shotCount === "number" ? (
                          <Badge variant="neutral" className="bg-ground/85 font-mono tabular-nums">
                            {proj.shotCount} 镜
                          </Badge>
                        ) : null}
                      </div>

                      <SimpleTooltip content="删除项目">
                        <Button
                          variant="secondary"
                          size="icon-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteProject.mutate(proj.id);
                          }}
                          className="absolute top-2 right-2 bg-ground/85 text-muted hover:text-error hover:border-error/40 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-150 ease-craft"
                          aria-label={`删除项目 ${proj.title}`}
                        >
                          <Trash2 className="size-3.5" strokeWidth={1.5} />
                        </Button>
                      </SimpleTooltip>
                    </div>

                    <div className="p-3 flex flex-col gap-1">
                      <h3 className="text-sm font-medium text-ink truncate">{proj.title}</h3>
                      <p className="text-xs text-muted line-clamp-2">
                        {proj.logline || "暂无简介"}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {activeDrawer === "settings" ? <SettingsDrawer /> : null}
    </div>
  );
}
