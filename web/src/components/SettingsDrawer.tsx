import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowCounterClockwise,
  ArrowSquareOut,
  CaretDown,
  CaretUp,
  Check,
  CheckCircle,
  CircleNotch,
  Eye,
  EyeSlash,
  FilmStrip,
  FloppyDisk,
  GearSix,
  Image as ImageIcon,
  Info,
  Palette,
  Pulse,
  SlidersHorizontal,
  SpeakerHigh,
  TextT,
  XCircle,
} from "@phosphor-icons/react";
import {
  PROVIDER_PRESETS,
  createDefaultProviderConfig,
  createDefaultProviderSettings,
  type PresetRegion,
  type ProviderCapability,
  type ProviderConfig,
  type ProviderPreset,
  type ProviderSettings,
} from "@komaslate/shared";

interface ProviderTestResult {
  ok: boolean;
  latencyMs: number;
  message: string;
  dryRun?: boolean;
}
import { api } from "../lib/api";
import { cn } from "../lib/cn";
import { STUDIO_THEMES, useStudioStore } from "../stores/studioStore";
import {
  Badge,
  Button,
  Callout,
  CalloutIcon,
  CalloutText,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  InputSlot,
  ScrollArea,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  Separator,
  Slider,
  Switch,
} from "./ui";

const CAPABILITIES: { key: ProviderCapability; label: string; subtitle: string }[] = [
  { key: "text", label: "文本与规划", subtitle: "剧本拆解 · Copilot 对话" },
  { key: "image", label: "图像生成", subtitle: "立绘 · 关键帧 · 接触印相" },
  { key: "video", label: "视频合成", subtitle: "单镜视频 · 多镜直出" },
  { key: "tts", label: "角色配音", subtitle: "对白合成 · 音色克隆" },
];

const REGION_GROUPS: { key: PresetRegion; label: string }[] = [
  { key: "cn", label: "国内主流" },
  { key: "global", label: "国际主流" },
  { key: "local", label: "本地与自定义" },
];

function renderCapabilityIcon(cap: ProviderCapability, className = "size-4") {
  switch (cap) {
    case "text":
      return <TextT className={className} />;
    case "image":
      return <ImageIcon className={className} />;
    case "video":
      return <FilmStrip className={className} />;
    case "tts":
      return <SpeakerHigh className={className} />;
  }
}

function regionLabel(region?: PresetRegion): string {
  switch (region) {
    case "cn":
      return "国内";
    case "global":
      return "国际";
    default:
      return "本地";
  }
}

function getStatusSummary(
  cfg: ProviderConfig,
  preset?: ProviderPreset,
): { label: string; variant: "success" | "neutral" | "amber" } {
  const hasRealKey = cfg.apiKey.trim().length > 0;
  if (hasRealKey) return { label: "已就绪", variant: "success" };
  if (preset && !preset.requiresApiKey) return { label: "免密", variant: "success" };
  if (cfg.dryRun) return { label: "本地", variant: "amber" };
  return { label: "未配置", variant: "neutral" };
}

function previewEndpoint(
  cap: ProviderCapability,
  cfg: ProviderConfig,
  preset?: ProviderPreset,
): string {
  const base = (cfg.baseUrl || preset?.baseUrl || "").replace(/\/+$/, "");
  if (!base) return "未配置接口地址";
  if (cap === "text") {
    const wire = cfg.extra?.wireApi === "openai-responses" ? "/responses" : "/chat/completions";
    if (preset?.protocol === "anthropic") return `${base}/v1/messages`;
    if (preset?.protocol === "gemini") return `${base}/models/${cfg.model || "gemini"}:generateContent`;
    return `${base}${wire}`;
  }
  if (cap === "image") {
    if (preset?.protocol === "gemini") return `${base}/models/${cfg.model || "imagen"}:generateImages`;
    return `${base}/images/generations`;
  }
  if (cap === "video") {
    return `${base}/videos/generations`;
  }
  return `${base}/audio/speech`;
}

/** Two-column modal workspace for configuring text/image/video/TTS models and studio themes. */
export function SettingsDrawer() {
  const queryClient = useQueryClient();
  const closeDrawer = useStudioStore((s) => s.closeDrawer);
  const theme = useStudioStore((s) => s.theme);
  const setTheme = useStudioStore((s) => s.setTheme);

  const [activeTab, setActiveTab] = useState<ProviderCapability>("text");
  const [draft, setDraft] = useState<ProviderSettings>(() => createDefaultProviderSettings());
  const [showKey, setShowKey] = useState(false);
  const [showDevOptions, setShowDevOptions] = useState(false);
  const [testResult, setTestResult] = useState<Partial<Record<ProviderCapability, ProviderTestResult>>>({});

  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: api.getSettings,
  });

  useEffect(() => {
    if (settingsQuery.data) {
      setDraft(settingsQuery.data);
    }
  }, [settingsQuery.data]);

  const currentConfig = draft[activeTab];
  const presets = PROVIDER_PRESETS[activeTab];
  const currentPreset = presets.find((p) => p.id === currentConfig.presetId);
  const extra = currentConfig.extra ?? {};
  const activeMeta = CAPABILITIES.find((c) => c.key === activeTab) ?? CAPABILITIES[0]!;

  const updateCurrent = (patch: Partial<ProviderConfig>) => {
    setDraft((prev) => ({
      ...prev,
      [activeTab]: {
        ...prev[activeTab],
        ...patch,
      },
    }));
  };

  const updateExtra = (patch: Record<string, unknown>) => {
    setDraft((prev) => ({
      ...prev,
      [activeTab]: {
        ...prev[activeTab],
        extra: {
          ...(prev[activeTab].extra ?? {}),
          ...patch,
        },
      },
    }));
  };

  const handlePresetChange = (presetId: string) => {
    const preset = presets.find((p) => p.id === presetId);
    if (!preset) return;
    updateCurrent({
      presetId: preset.id,
      providerName: preset.name,
      baseUrl: preset.baseUrl,
      model: preset.defaultModel,
      extra: {
        ...(currentConfig.extra ?? {}),
        ...(preset.defaultExtra ?? {}),
        ...(preset.defaultVoice ? { voiceId: preset.defaultVoice } : {}),
      },
    });
  };

  const handleResetCapability = () => {
    const defaults = createDefaultProviderConfig(activeTab);
    updateCurrent({
      ...defaults,
      apiKey: "",
    });
    toast.success("已重置当前引擎参数为默认预设（保存后生效）");
  };

  const saveMutation = useMutation({
    mutationFn: () => api.updateSettings(draft),
    onSuccess: (updated) => {
      setDraft(updated);
      queryClient.setQueryData(["settings"], updated);
      toast.success("模型与引擎配置已保存");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "保存配置失败");
    },
  });

  const testMutation = useMutation({
    mutationFn: () => api.testSettings(activeTab, currentConfig),
    onSuccess: (res) => {
      setTestResult((prev) => ({ ...prev, [activeTab]: res }));
      if (res.ok) {
        toast.success(`连接正常 (${res.latencyMs}ms)`);
      } else {
        toast.error(res.message);
      }
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "连接测试失败";
      setTestResult((prev) => ({
        ...prev,
        [activeTab]: { ok: false, latencyMs: 0, message: msg, dryRun: currentConfig.dryRun },
      }));
      toast.error(msg);
    },
  });

  const tabResult = testResult[activeTab];

  // Derived advanced values with safe fallbacks
  const tempValue =
    typeof extra.temperature === "number" && Number.isFinite(extra.temperature)
      ? Math.max(0, Math.min(1.5, extra.temperature))
      : 0.7;
  const maxTokensValue =
    typeof extra.maxTokens === "number" && Number.isFinite(extra.maxTokens)
      ? String(extra.maxTokens)
      : "4096";

  const imageQuality =
    typeof extra.quality === "string" && extra.quality.trim() ? extra.quality : "auto";
  const imageStepsValue =
    typeof extra.steps === "number" && Number.isFinite(extra.steps) ? String(extra.steps) : "";
  const imageNegativePrompt =
    typeof extra.negativePrompt === "string" ? extra.negativePrompt : "";

  const videoDurationValue =
    typeof extra.defaultDurationSec === "number" && Number.isFinite(extra.defaultDurationSec)
      ? String(extra.defaultDurationSec)
      : "5";
  const videoPollMsValue =
    typeof extra.pollIntervalMs === "number" && Number.isFinite(extra.pollIntervalMs)
      ? String(extra.pollIntervalMs)
      : "4000";
  const videoTimeoutSecValue =
    typeof extra.timeoutSec === "number" && Number.isFinite(extra.timeoutSec)
      ? String(extra.timeoutSec)
      : "900";

  const ttsVoiceId =
    typeof extra.voiceId === "string" && extra.voiceId.trim()
      ? extra.voiceId
      : currentPreset?.defaultVoice ?? "";
  const ttsSpeedValue =
    typeof extra.speed === "number" && Number.isFinite(extra.speed)
      ? Math.max(0.5, Math.min(2.0, extra.speed))
      : 1.0;
  const ttsFormat = extra.format === "wav" ? "wav" : "mp3";
  const minimaxGroupId = typeof extra.groupId === "string" ? extra.groupId : "";

  const matchedVoicePreset = currentPreset?.voices?.some((v) => v.id === ttsVoiceId)
    ? ttsVoiceId
    : undefined;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) closeDrawer(); }}>
      <DialogContent
        maxWidth="920px"
        className="h-[min(86vh,760px)]"
        aria-label="模型与引擎设置"
      >
        <DialogHeader className="bg-surface">
          <DialogTitle>工作室模型与外观设置</DialogTitle>
          <DialogDescription>
            独立配置文本、图像、视频与配音引擎预设，并切换创作暗房配色主题
          </DialogDescription>
        </DialogHeader>

        {/* Two-column Studio Split Body */}
        <div className="flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden">
          {/* Left Navigation Rail */}
          <aside className="w-full md:w-[236px] shrink-0 border-b md:border-b-0 md:border-r border-hairline bg-ground/70 p-3 flex flex-col justify-between gap-4 overflow-y-auto">
            <div className="flex flex-col gap-2">
              <div className="px-2 text-xs font-medium text-subtle">模型引擎</div>
              <div
                className="grid grid-cols-2 md:grid-cols-1 gap-1.5"
                role="group"
                aria-label="引擎状态概览"
              >
                {CAPABILITIES.map((cap) => {
                  const cfg = draft[cap.key];
                  const preset = PROVIDER_PRESETS[cap.key].find((p) => p.id === cfg.presetId);
                  const status = getStatusSummary(cfg, preset);
                  const selected = activeTab === cap.key;
                  return (
                    <Button
                      key={cap.key}
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setActiveTab(cap.key)}
                      aria-pressed={selected}
                      className={cn(
                        "h-auto py-2 px-2.5 flex flex-col items-start gap-1 rounded-lg border text-left transition-colors",
                        selected
                          ? "border-amber/60 bg-surface-elevated text-ink shadow-sm"
                          : "border-transparent bg-transparent text-muted hover:text-ink hover:bg-surface-hover",
                      )}
                    >
                      <div className="w-full flex items-center justify-between gap-1.5">
                        <span className="flex items-center gap-2 text-sm font-medium text-ink min-w-0">
                          {renderCapabilityIcon(
                            cap.key,
                            selected ? "size-4 text-amber shrink-0" : "size-4 text-muted shrink-0",
                          )}
                          <span className="truncate">{cap.label}</span>
                        </span>
                        <Badge variant={status.variant} className="px-1.5 py-0 shrink-0">
                          {status.label}
                        </Badge>
                      </div>
                      <span className="w-full truncate text-xs text-subtle pl-6">
                        {preset?.name ?? cfg.providerName}
                      </span>
                    </Button>
                  );
                })}
              </div>
            </div>

            {/* Workspace Theme Section (kept strictly outside 引擎状态概览 group) */}
            <div className="hidden md:flex flex-col gap-2.5 pt-2 border-t border-hairline">
              <div className="px-2 flex items-center gap-1.5 text-xs font-medium text-subtle">
                <Palette className="size-3.5 text-muted" />
                <span>暗房配色主题</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {STUDIO_THEMES.map((t) => {
                  const active = theme === t.id;
                  return (
                    <Button
                      key={t.id}
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setTheme(t.id)}
                      aria-pressed={active}
                      className={cn(
                        "h-auto py-2 px-2 justify-start gap-1.5 rounded-lg border text-left",
                        active
                          ? "border-amber/60 bg-surface-elevated text-ink"
                          : "border-hairline bg-surface/50 text-muted hover:text-ink hover:bg-surface-hover",
                      )}
                    >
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
                      <span className="truncate text-xs flex-1">{t.label.split(" · ")[0]}</span>
                      {active ? <Check className="size-3 text-amber shrink-0" /> : null}
                    </Button>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Right Configuration Canvas */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-surface">
            {/* Active Capability Header Strip */}
            <div className="shrink-0 px-6 py-3 border-b border-hairline bg-surface flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex size-8 items-center justify-center rounded-lg border border-hairline bg-sunken text-amber shrink-0">
                  {renderCapabilityIcon(activeTab, "size-4")}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-ink truncate">{activeMeta.label}</div>
                  <div className="text-xs text-subtle truncate">{activeMeta.subtitle}</div>
                </div>
              </div>
              {currentPreset?.docsUrl ? (
                <a
                  href={currentPreset.docsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-amber hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-a8)] rounded shrink-0 px-2 py-1"
                >
                  <span>查看官方文档</span>
                  <ArrowSquareOut className="size-3.5" />
                </a>
              ) : null}
            </div>

            <ScrollArea className="flex-1 min-h-0">
              <div className="p-6 flex flex-col gap-5">
                {/* Provider Preset Selector */}
                <div className="flex flex-col gap-2.5">
                  <span className="text-sm font-medium text-ink">服务商预设</span>
                  <Select value={currentConfig.presetId} onValueChange={handlePresetChange}>
                    <SelectTrigger aria-label="服务商预设" placeholder="选择服务商预设" />
                    <SelectContent>
                      {REGION_GROUPS.map((group, idx) => {
                        const items = presets.filter((p) => (p.region ?? "local") === group.key);
                        if (items.length === 0) return null;
                        return (
                          <SelectGroup key={group.key}>
                            {idx > 0 ? <SelectSeparator /> : null}
                            <SelectLabel>{group.label}</SelectLabel>
                            {items.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.name}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        );
                      })}
                    </SelectContent>
                  </Select>

                  {currentPreset ? (
                    <Card variant="surface" size="1" className="flex flex-col gap-2 bg-sunken/40">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="neutral" className="font-mono">
                          {currentPreset.protocol}
                        </Badge>
                        <Badge variant="neutral">{regionLabel(currentPreset.region)}</Badge>
                        {!currentPreset.requiresApiKey ? (
                          <Badge variant="success">无需密钥</Badge>
                        ) : null}
                        <span className="text-xs text-muted">{currentPreset.description}</span>
                      </div>
                      {currentPreset.authNote ? (
                        <Callout size="1" variant="surface" color="gray">
                          <CalloutIcon>
                            <Info className="size-3.5 text-muted" />
                          </CalloutIcon>
                          <CalloutText className="text-muted">{currentPreset.authNote}</CalloutText>
                        </Callout>
                      ) : null}
                    </Card>
                  ) : null}
                </div>

                {/* Endpoint, Key & Model Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-ink">接口地址 (Base URL)</span>
                      {currentPreset && currentConfig.baseUrl !== currentPreset.baseUrl ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => updateCurrent({ baseUrl: currentPreset.baseUrl })}
                          className="h-6 px-2 text-xs text-muted hover:text-ink"
                        >
                          <ArrowCounterClockwise className="size-3.5" />
                          <span>恢复默认</span>
                        </Button>
                      ) : (
                        <span className="font-mono text-xs text-muted">Base URL</span>
                      )}
                    </div>
                    <Input
                      type="url"
                      aria-label="接口地址"
                      value={currentConfig.baseUrl}
                      onChange={(e) => updateCurrent({ baseUrl: e.target.value })}
                      className="font-mono text-xs"
                    />
                    <div className="text-xs font-mono text-subtle truncate">
                      {previewEndpoint(activeTab, currentConfig, currentPreset)}
                    </div>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-ink">API 密钥</span>
                      <span className="text-xs text-muted truncate">
                        {currentPreset?.requiresApiKey === false
                          ? "免密钥（可选填）"
                          : "留空保留原密钥"}
                      </span>
                    </div>
                    <Input
                      type={showKey ? "text" : "password"}
                      value={currentConfig.apiKey}
                      onChange={(e) => {
                        const val = e.target.value;
                        const isRealInput =
                          val.trim().length > 0 &&
                          !val.includes("••") &&
                          !val.includes("****");
                        updateCurrent({
                          apiKey: val,
                          ...(isRealInput ? { dryRun: false } : {}),
                        });
                      }}
                      placeholder={
                        currentPreset?.requiresApiKey === false
                          ? "无需密钥（可直接留空）"
                          : "输入或粘贴 API Key…"
                      }
                      className="font-mono text-xs"
                    >
                      <InputSlot side="right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setShowKey((v) => !v)}
                          aria-label={showKey ? "隐藏密钥" : "显示密钥"}
                          className="h-6 w-6 text-muted hover:text-ink"
                        >
                          {showKey ? (
                            <EyeSlash className="size-4" />
                          ) : (
                            <Eye className="size-4" />
                          )}
                        </Button>
                      </InputSlot>
                    </Input>
                  </label>
                </div>

                {/* Model ID + Quick Picks */}
                <div className="flex flex-col gap-2">
                  <label className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-ink">模型名称</span>
                      <span className="font-mono text-xs text-muted">Model ID</span>
                    </div>
                    <Input
                      value={currentConfig.model}
                      onChange={(e) => updateCurrent({ model: e.target.value })}
                      className="font-mono text-xs"
                    />
                  </label>
                  {currentPreset && currentPreset.models.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-subtle mr-0.5">推荐：</span>
                      {currentPreset.models.map((m) => (
                        <Button
                          key={m}
                          type="button"
                          variant={currentConfig.model === m ? "primary" : "secondary"}
                          size="sm"
                          onClick={() => updateCurrent({ model: m })}
                          className={
                            currentConfig.model === m
                              ? "font-mono"
                              : "font-mono text-muted hover:text-ink"
                          }
                        >
                          {m}
                        </Button>
                      ))}
                    </div>
                  ) : null}
                </div>

                <Separator />

                {/* Capability-Specific Parameter Tuning */}
                <Card asChild variant="surface" size="2">
                  <section className="flex flex-col gap-4" aria-label="高级参数调优">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <SlidersHorizontal className="size-4 text-amber" />
                        <span className="text-sm font-medium text-ink">高级参数调优</span>
                      </div>
                      <span className="text-xs text-subtle">随本能力配置一同保存</span>
                    </div>

                    {activeTab === "text" ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                        <div className="flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium text-ink">采样温度 (Temperature)</span>
                            <Badge variant="neutral" className="font-mono tabular-nums">
                              {tempValue.toFixed(1)}
                            </Badge>
                          </div>
                          <Slider
                            aria-label="采样温度"
                            min={0}
                            max={1.5}
                            step={0.1}
                            value={[tempValue]}
                            onValueChange={(vals) => {
                              if (vals[0] !== undefined) updateExtra({ temperature: vals[0] });
                            }}
                          />
                          <p className="text-xs text-subtle">
                            0.2–0.5 严谨规划；0.7–1.0 更有戏剧文采。
                          </p>
                        </div>

                        <label className="flex flex-col gap-1.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-sm font-medium text-ink">
                              最大输出 Token (Max Tokens)
                            </span>
                            <span className="font-mono text-xs text-muted">256 – 32768</span>
                          </div>
                          <Input
                            type="number"
                            min={256}
                            max={32768}
                            step={256}
                            value={maxTokensValue}
                            onChange={(e) => {
                              const n = Number(e.target.value);
                              updateExtra({ maxTokens: Number.isFinite(n) && n > 0 ? n : 4096 });
                            }}
                            className="font-mono text-xs tabular-nums"
                          />
                        </label>
                      </div>
                    ) : null}

                    {activeTab === "image" ? (
                      <div className="flex flex-col gap-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="flex flex-col gap-1.5">
                            <span className="text-sm font-medium text-ink">出图品质 (Quality)</span>
                            <Select
                              value={imageQuality}
                              onValueChange={(v) => updateExtra({ quality: v })}
                            >
                              <SelectTrigger aria-label="出图品质" />
                              <SelectContent>
                                <SelectItem value="auto">auto (由服务商自动决定)</SelectItem>
                                <SelectItem value="standard">standard (标准出图)</SelectItem>
                                <SelectItem value="hd">hd (高清增强)</SelectItem>
                                <SelectItem value="high">high (GPT-Image 最高品质)</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <label className="flex flex-col gap-1.5">
                            <span className="text-sm font-medium text-ink">推理步数 (Steps)</span>
                            <Input
                              type="number"
                              min={1}
                              max={100}
                              placeholder="留空用默认，如 20"
                              value={imageStepsValue}
                              onChange={(e) => {
                                const raw = e.target.value.trim();
                                if (!raw) {
                                  updateExtra({ steps: undefined });
                                } else {
                                  const n = Number(raw);
                                  if (Number.isFinite(n)) updateExtra({ steps: n });
                                }
                              }}
                              className="font-mono text-xs tabular-nums"
                            />
                          </label>
                        </div>

                        <label className="flex flex-col gap-1.5">
                          <span className="text-sm font-medium text-ink">
                            默认负面提示词 (Negative Prompt)
                          </span>
                          <Input
                            value={imageNegativePrompt}
                            onChange={(e) => updateExtra({ negativePrompt: e.target.value })}
                            placeholder="例如：watermark, text overlay, blurry, low quality"
                            className="text-xs"
                          />
                        </label>
                      </div>
                    ) : null}

                    {activeTab === "video" ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="flex flex-col gap-1.5">
                          <span className="text-sm font-medium text-ink">默认单镜生成时长</span>
                          <Select
                            value={videoDurationValue}
                            onValueChange={(v) => updateExtra({ defaultDurationSec: Number(v) })}
                          >
                            <SelectTrigger aria-label="默认单镜时长" />
                            <SelectContent>
                              <SelectItem value="4">4 秒（快节奏短镜）</SelectItem>
                              <SelectItem value="5">5 秒（标准电影镜）</SelectItem>
                              <SelectItem value="8">8 秒（长运镜调度）</SelectItem>
                              <SelectItem value="10">10 秒（长镜头序列）</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <label className="flex flex-col gap-1.5">
                          <span className="text-sm font-medium text-ink">轮询间隔 (ms)</span>
                          <Input
                            type="number"
                            min={1000}
                            max={30000}
                            step={500}
                            value={videoPollMsValue}
                            onChange={(e) => {
                              const n = Number(e.target.value);
                              if (Number.isFinite(n)) updateExtra({ pollIntervalMs: n });
                            }}
                            className="font-mono text-xs tabular-nums"
                          />
                        </label>

                        <label className="flex flex-col gap-1.5">
                          <span className="text-sm font-medium text-ink">最长等待超时 (秒)</span>
                          <Input
                            type="number"
                            min={60}
                            max={1800}
                            step={60}
                            value={videoTimeoutSecValue}
                            onChange={(e) => {
                              const n = Number(e.target.value);
                              if (Number.isFinite(n)) updateExtra({ timeoutSec: n });
                            }}
                            className="font-mono text-xs tabular-nums"
                          />
                        </label>
                      </div>
                    ) : null}

                    {activeTab === "tts" ? (
                      <div className="flex flex-col gap-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {currentPreset?.voices && currentPreset.voices.length > 0 ? (
                            <div className="flex flex-col gap-1.5">
                              <span className="text-sm font-medium text-ink">默认音色预设</span>
                              <Select
                                value={matchedVoicePreset ?? "__custom__"}
                                onValueChange={(v) => {
                                  if (v !== "__custom__") updateExtra({ voiceId: v });
                                }}
                              >
                                <SelectTrigger aria-label="默认音色" placeholder="选择预设音色" />
                                <SelectContent>
                                  {currentPreset.voices.map((voice) => (
                                    <SelectItem key={voice.id} value={voice.id}>
                                      {voice.label}
                                    </SelectItem>
                                  ))}
                                  {!matchedVoicePreset ? (
                                    <SelectItem value="__custom__">自定义 Voice ID</SelectItem>
                                  ) : null}
                                </SelectContent>
                              </Select>
                            </div>
                          ) : null}

                          <label className="flex flex-col gap-1.5">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-sm font-medium text-ink">
                                Voice ID（支持克隆音色）
                              </span>
                              <span className="font-mono text-xs text-muted">voiceId</span>
                            </div>
                            <Input
                              value={ttsVoiceId}
                              onChange={(e) => updateExtra({ voiceId: e.target.value })}
                              placeholder={currentPreset?.defaultVoice || "输入 Voice ID"}
                              className="font-mono text-xs"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                          <div className="flex flex-col gap-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-medium text-ink">默认语速 (Speed)</span>
                              <Badge variant="neutral" className="font-mono tabular-nums">
                                {ttsSpeedValue.toFixed(1)}x
                              </Badge>
                            </div>
                            <Slider
                              aria-label="默认语速"
                              min={0.5}
                              max={2.0}
                              step={0.1}
                              value={[ttsSpeedValue]}
                              onValueChange={(vals) => {
                                if (vals[0] !== undefined) updateExtra({ speed: vals[0] });
                              }}
                            />
                          </div>

                          <div className="flex flex-col gap-1.5">
                            <span className="text-sm font-medium text-ink">音频输出格式</span>
                            <Select
                              value={ttsFormat}
                              onValueChange={(v) => updateExtra({ format: v })}
                            >
                              <SelectTrigger aria-label="音频格式" />
                              <SelectContent>
                                <SelectItem value="mp3">MP3 (通用轻量)</SelectItem>
                                <SelectItem value="wav">WAV (无损母带)</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        {currentPreset?.protocol === "minimax" ? (
                          <label className="flex flex-col gap-1.5">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-sm font-medium text-ink">
                                MiniMax GroupId（可选）
                              </span>
                              <span className="font-mono text-xs text-muted">Query: GroupId</span>
                            </div>
                            <Input
                              value={minimaxGroupId}
                              onChange={(e) => updateExtra({ groupId: e.target.value })}
                              placeholder="仅旧版账号需要时填写"
                              className="font-mono text-xs"
                            />
                          </label>
                        ) : null}
                      </div>
                    ) : null}
                  </section>
                </Card>

                {/* Inline Test Connection & Result */}
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      onClick={() => testMutation.mutate()}
                      disabled={testMutation.isPending}
                    >
                      {testMutation.isPending ? (
                        <CircleNotch className="size-4 animate-spin text-muted" />
                      ) : (
                        <Pulse className="size-4 text-muted" />
                      )}
                      <span>测试当前引擎连接</span>
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-expanded={showDevOptions}
                      onClick={() => setShowDevOptions((v) => !v)}
                      className="text-muted hover:text-ink"
                    >
                      <GearSix className="size-3.5" />
                      <span>开发者调试选项</span>
                      {showDevOptions ? (
                        <CaretUp className="size-3.5" />
                      ) : (
                        <CaretDown className="size-3.5" />
                      )}
                    </Button>
                  </div>

                  {tabResult ? (
                    <Callout
                      size="2"
                      variant="soft"
                      color={tabResult.ok ? "jade" : "red"}
                      className="items-start"
                    >
                      <CalloutIcon className="mt-0.5">
                        {tabResult.ok ? (
                          <CheckCircle className="size-4" />
                        ) : (
                          <XCircle className="size-4" />
                        )}
                      </CalloutIcon>
                      <CalloutText className="w-full">
                        <div className="font-medium flex items-center justify-between gap-2">
                          <span className="text-sm font-medium">
                            {tabResult.ok ? "连接成功" : "连接失败"}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <Badge variant="neutral" className="font-mono">
                              {currentPreset?.protocol ?? "custom"}
                            </Badge>
                            <Badge
                              variant={tabResult.ok ? "success" : "error"}
                              className="font-mono tabular-nums"
                            >
                              {tabResult.latencyMs}ms
                            </Badge>
                          </div>
                        </div>
                        <p className="mt-1 break-all text-xs opacity-90">{tabResult.message}</p>
                      </CalloutText>
                    </Callout>
                  ) : null}

                  {showDevOptions ? (
                    <div className="rounded-lg border border-hairline bg-sunken/70 p-4 flex flex-col gap-4">
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <div className="text-sm font-medium text-ink">Dry-Run 模拟模式</div>
                          <p className="text-xs text-muted mt-0.5">
                            开启后仅本能力返回本地占位样片，不发送外部 API 请求。
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <Badge
                            variant={currentConfig.dryRun ? "amber" : "neutral"}
                            className="font-mono"
                          >
                            {currentConfig.dryRun ? "ON" : "OFF"}
                          </Badge>
                          <Switch
                            checked={currentConfig.dryRun}
                            onCheckedChange={(checked) => updateCurrent({ dryRun: checked })}
                            aria-label="Dry-Run 模拟模式"
                          />
                        </div>
                      </div>

                      {activeTab === "text" &&
                      (currentPreset?.protocol === "openai" ||
                        currentPreset?.protocol === "openai-compatible" ||
                        !currentPreset) ? (
                        <div className="flex flex-col gap-1.5 border-t border-hairline pt-3">
                          <span className="text-sm font-medium text-ink">接口协议 (Wire API)</span>
                          <Select
                            value={
                              extra.wireApi === "openai-responses"
                                ? "openai-responses"
                                : "openai-completions"
                            }
                            onValueChange={(v) => updateExtra({ wireApi: v })}
                          >
                            <SelectTrigger aria-label="文本接口协议" />
                            <SelectContent>
                              <SelectItem value="openai-completions">
                                openai-completions (/chat/completions)
                              </SelectItem>
                              <SelectItem value="openai-responses">
                                openai-responses (/responses)
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            </ScrollArea>
          </div>
        </div>

        <DialogFooter className="justify-between bg-surface">
          <Button
            type="button"
            variant="ghost"
            size="md"
            onClick={handleResetCapability}
            className="text-muted hover:text-ink"
          >
            <ArrowCounterClockwise className="size-4" />
            <span>恢复当前页默认</span>
          </Button>
          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" size="md" onClick={closeDrawer}>
              关闭
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending}
            >
              <FloppyDisk className="size-4" />
              <span>{saveMutation.isPending ? "保存中…" : "保存全部配置"}</span>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
