import { useState, type FormEvent } from "react";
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

  return (
    <div className="min-h-screen flex flex-col bg-ground text-ink">
      <TopBar mode="home" />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-10 flex flex-col gap-12">
        {/* Hero Studio Card */}
        <section aria-label="新建分镜项目" className="w-full max-w-3xl mx-auto">
          <div className="mb-5 text-center">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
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
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="项目片名（可选，留空将自动从创意截取）"
                className="h-9 px-3 rounded border border-hairline bg-sunken text-sm text-ink placeholder:text-muted focus:outline-none focus:border-amber"
              />
              <textarea
                rows={4}
                value={logline}
                onChange={(e) => setLogline(e.target.value)}
                placeholder="输入你的故事创意…（例如：凌晨三点的霓虹雨巷，机械修理师阿林在废弃公交站捡到一只会说话的故障怀表）"
                className="w-full p-3 rounded border border-hairline bg-sunken text-sm text-ink placeholder:text-muted focus:outline-none focus:border-amber resize-y"
              />
            </div>

            {/* Aspect Ratio & Style Preset Controls */}
            <div className="flex flex-col gap-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="画幅比例">
                  {ASPECT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setAspectRatio(opt.value)}
                      className={`h-8 px-2.5 rounded border text-xs font-medium transition-colors ${
                        aspectRatio === opt.value
                          ? "border-amber bg-amber-soft text-amber"
                          : "border-hairline bg-sunken text-muted hover:text-ink"
                      }`}
                    >
                      <span className="font-mono">{opt.value}</span>
                      <span className="ml-1 hidden sm:inline">
                        {opt.label.replace(`${opt.value} `, "")}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <label htmlFor="style-preset" className="text-xs text-muted">
                    风格预设
                  </label>
                  <select
                    id="style-preset"
                    value={stylePresetId}
                    onChange={(e) => handlePresetChange(e.target.value)}
                    className="h-8 px-2.5 rounded border border-hairline bg-sunken text-xs text-ink focus:outline-none focus:border-amber"
                  >
                    {STYLE_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <input
                type="text"
                value={stylePrompt}
                onChange={(e) => {
                  setStylePresetId("custom");
                  setStylePrompt(e.target.value);
                }}
                placeholder="自定义画面风格提示词（应用于全片角色与镜头统一视觉基调）"
                className="h-8 px-3 rounded border border-hairline bg-sunken text-xs text-ink placeholder:text-muted focus:outline-none focus:border-amber font-mono"
              />
            </div>

            <div className="flex items-center justify-end pt-1">
              <button
                type="submit"
                disabled={createAndPlan.isPending}
                className="h-9 px-4 rounded bg-amber text-amber-ink hover:opacity-90 disabled:opacity-60 text-sm font-semibold inline-flex items-center gap-2 transition-opacity"
              >
                {createAndPlan.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                ) : (
                  <Sparkles className="w-4 h-4" strokeWidth={1.75} />
                )}
                <span>创建并生成分镜</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          </form>
        </section>

        {/* Project Library Grid */}
        <section aria-label="项目库" className="flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-hairline pb-2">
            <h2 className="text-sm font-medium text-ink">最近项目</h2>
            <span className="font-mono tabular-nums text-xs text-muted">
              {projects.length} 个项目
            </span>
          </div>

          {isLoading ? (
            <div className="py-12 text-center text-xs text-muted">正在加载项目库…</div>
          ) : projects.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-hairline rounded-lg text-xs text-muted">
              暂无项目，在上方输入创意即可开启第一部作品。
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {projects.map((proj: ProjectListItem) => {
                const cover = mediaUrl(proj.coverPath);
                return (
                  <div
                    key={proj.id}
                    onClick={() => navigate(`/projects/${proj.id}`)}
                    className="group relative rounded-md border border-hairline bg-surface hover:border-muted overflow-hidden cursor-pointer transition-colors flex flex-col"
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
                          <Film className="w-6 h-6 opacity-40" strokeWidth={1.5} />
                        </div>
                      )}

                      <div className="absolute top-2 left-2 flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-ground/85 border border-hairline font-mono tabular-nums text-[11px] text-ink">
                          {proj.aspectRatio}
                        </span>
                        {typeof proj.shotCount === "number" ? (
                          <span className="px-1.5 py-0.5 rounded bg-ground/85 border border-hairline font-mono tabular-nums text-[11px] text-muted">
                            {proj.shotCount} 镜
                          </span>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteProject.mutate(proj.id);
                        }}
                        className="absolute top-2 right-2 p-1.5 rounded bg-ground/85 border border-hairline text-muted hover:text-error opacity-0 group-hover:opacity-100 transition-opacity"
                        title="删除项目"
                        aria-label={`删除项目 ${proj.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                    </div>

                    <div className="p-3 flex flex-col gap-1">
                      <h3 className="text-sm font-medium text-ink truncate">{proj.title}</h3>
                      <p className="text-xs text-muted line-clamp-2">
                        {proj.logline || "暂无简介"}
                      </p>
                    </div>
                  </div>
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
