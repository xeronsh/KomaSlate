import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Save,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  PROVIDER_PRESETS,
  createDefaultProviderSettings,
  type ProviderCapability,
  type ProviderConfig,
  type ProviderSettings,
} from "@komaslate/shared";
import { api, type TestProviderResult } from "../lib/api";
import { useStudioStore } from "../stores/studioStore";

const TABS: { key: ProviderCapability; label: string }[] = [
  { key: "text", label: "文本 Text" },
  { key: "image", label: "图像 Image" },
  { key: "video", label: "视频 Video" },
  { key: "tts", label: "配音 TTS" },
];

export function SettingsDrawer() {
  const queryClient = useQueryClient();
  const closeDrawer = useStudioStore((s) => s.closeDrawer);

  const [activeTab, setActiveTab] = useState<ProviderCapability>("text");
  const [draft, setDraft] = useState<ProviderSettings>(() =>
    createDefaultProviderSettings(),
  );
  const [showKey, setShowKey] = useState(false);
  const [testResult, setTestResult] = useState<
    Partial<Record<ProviderCapability, TestProviderResult>>
  >({});

  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: api.getSettings,
  });

  useEffect(() => {
    if (settings) {
      setDraft(settings);
    }
  }, [settings]);

  const currentConfig = draft[activeTab];
  const presets = PROVIDER_PRESETS[activeTab];
  const currentPreset = presets.find((p) => p.id === currentConfig.presetId);

  const updateCurrent = (patch: Partial<ProviderConfig>) => {
    setDraft((prev) => ({
      ...prev,
      [activeTab]: {
        ...prev[activeTab],
        ...patch,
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
    });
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

  return (
    <aside
      aria-label="模型与引擎设置"
      className="fixed inset-y-0 right-0 top-12 w-full max-w-[460px] bg-surface border-l border-hairline z-40 flex flex-col shadow-2xl"
    >
      <div className="h-12 shrink-0 px-4 border-b border-hairline flex items-center justify-between">
        <h2 className="text-sm font-medium text-ink">模型与引擎设置</h2>
        <button
          type="button"
          onClick={closeDrawer}
          className="h-7 w-7 rounded border border-hairline bg-sunken text-muted hover:text-ink inline-flex items-center justify-center"
          aria-label="关闭设置"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>
      </div>

      {/* 4 Capability Tabs */}
      <div className="h-10 shrink-0 px-3 border-b border-hairline bg-sunken/50 grid grid-cols-4 gap-1">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`h-full border-b-2 text-xs font-medium transition-colors ${
              activeTab === tab.key
                ? "border-amber text-ink"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-4 text-xs">
        {/* Independent Dry-Run Toggle */}
        <div className="rounded-md border border-hairline bg-sunken p-3 flex items-center justify-between gap-3">
          <div>
            <div className="font-medium text-ink">Dry-Run 模拟模式</div>
            <p className="text-[11px] text-muted mt-0.5">
              开启后仅本项生成快速占位样片，不影响其他能力配置。
            </p>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={currentConfig.dryRun}
              onChange={(e) => updateCurrent({ dryRun: e.target.checked })}
              className="w-4 h-4 accent-[var(--ks-amber)] cursor-pointer"
            />
            <span className="font-mono text-[11px] text-ink">
              {currentConfig.dryRun ? "ON" : "OFF"}
            </span>
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-muted">服务商预设</span>
          <select
            value={currentConfig.presetId}
            onChange={(e) => handlePresetChange(e.target.value)}
            className="h-9 px-2.5 rounded border border-hairline bg-sunken text-ink focus:outline-none focus:border-amber"
          >
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {currentPreset ? (
            <span className="text-[11px] text-muted">{currentPreset.description}</span>
          ) : null}
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-muted">接口地址 (Base URL)</span>
          <input
            type="url"
            value={currentConfig.baseUrl}
            onChange={(e) => updateCurrent({ baseUrl: e.target.value })}
            className="h-9 px-2.5 rounded border border-hairline bg-sunken text-ink font-mono text-[11px] focus:outline-none focus:border-amber"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-muted">API 密钥 (API Key)</span>
          <div className="relative flex items-center">
            <input
              type={showKey ? "text" : "password"}
              value={currentConfig.apiKey}
              onChange={(e) => updateCurrent({ apiKey: e.target.value })}
              placeholder="留空或保持掩码表示不修改"
              className="w-full h-9 pl-2.5 pr-9 rounded border border-hairline bg-sunken text-ink font-mono text-[11px] focus:outline-none focus:border-amber"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="absolute right-2 text-muted hover:text-ink"
              aria-label={showKey ? "隐藏密钥" : "显示密钥"}
            >
              {showKey ? (
                <EyeOff className="w-4 h-4" strokeWidth={1.5} />
              ) : (
                <Eye className="w-4 h-4" strokeWidth={1.5} />
              )}
            </button>
          </div>
        </label>

        <div className="flex flex-col gap-1.5">
          <label className="flex flex-col gap-1">
            <span className="text-muted">模型名称 (Model)</span>
            <input
              type="text"
              value={currentConfig.model}
              onChange={(e) => updateCurrent({ model: e.target.value })}
              className="h-9 px-2.5 rounded border border-hairline bg-sunken text-ink font-mono text-[11px] focus:outline-none focus:border-amber"
            />
          </label>
          {currentPreset && currentPreset.models.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {currentPreset.models.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => updateCurrent({ model: m })}
                  className={`px-2 py-0.5 rounded border font-mono text-[10px] transition-colors ${
                    currentConfig.model === m
                      ? "border-amber bg-amber-soft text-amber"
                      : "border-hairline bg-sunken text-muted hover:text-ink"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Test Connection */}
        <div className="pt-2 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => testMutation.mutate()}
            disabled={testMutation.isPending}
            className="h-9 px-3 rounded border border-hairline bg-sunken hover:border-info text-ink font-medium inline-flex items-center justify-center gap-2 transition-colors"
          >
            {testMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin text-info" strokeWidth={1.5} />
            ) : (
              <Activity className="w-4 h-4 text-info" strokeWidth={1.5} />
            )}
            <span>测试连接</span>
          </button>

          {tabResult ? (
            <div
              className={`rounded border p-2.5 flex items-start gap-2 text-[11px] ${
                tabResult.ok
                  ? "border-success/50 bg-success/10 text-success"
                  : "border-error/50 bg-error/10 text-error"
              }`}
            >
              {tabResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
              )}
              <div className="min-w-0 flex-1">
                <div className="font-medium flex items-center justify-between gap-2">
                  <span>{tabResult.ok ? "连接成功" : "连接失败"}</span>
                  <span className="font-mono tabular-nums">{tabResult.latencyMs}ms</span>
                </div>
                <p className="mt-0.5 break-all opacity-90">{tabResult.message}</p>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="h-12 shrink-0 px-4 border-t border-hairline bg-surface flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending}
          className="h-8 px-4 rounded bg-amber text-amber-ink hover:opacity-90 disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Save className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>{saveMutation.isPending ? "保存中…" : "保存全部配置"}</span>
        </button>
      </div>
    </aside>
  );
}
