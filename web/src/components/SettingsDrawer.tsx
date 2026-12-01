import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Save,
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
import {
  Badge,
  Button,
  Input,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
} from "./ui";

const TABS: { key: ProviderCapability; label: string }[] = [
  { key: "text", label: "文本" },
  { key: "image", label: "图像" },
  { key: "video", label: "视频" },
  { key: "tts", label: "配音" },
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
    <Sheet open onOpenChange={(open) => { if (!open) closeDrawer(); }}>
      <SheetContent size="lg" aria-label="模型与引擎设置">
        <SheetHeader>
          <SheetTitle className="text-md font-semibold">模型与引擎设置</SheetTitle>
          <SheetDescription className="text-xs text-muted">
            为文本、图像、视频与配音独立配置服务商并测试连通性
          </SheetDescription>
        </SheetHeader>

        {/* 4 Capability Tabs */}
        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as ProviderCapability)}
          className="flex flex-1 min-h-0 flex-col"
        >
          <div className="shrink-0 border-b border-hairline px-5 py-2.5">
            <TabsList className="grid w-full grid-cols-4">
              {TABS.map((tab) => (
                <TabsTrigger key={tab.key} value={tab.key}>
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <ScrollArea className="flex-1 min-h-0">
            <div className="p-5 flex flex-col gap-5">
              {/* Independent Dry-Run Toggle */}
              <div className="rounded-md border border-hairline bg-sunken p-4 shadow-specular flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-ink">Dry-Run 模拟模式</div>
                  <p className="text-xs text-muted mt-0.5">
                    开启后仅本项生成快速占位样片，不影响其他能力配置。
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

              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-ink">服务商预设</span>
                  <Select value={currentConfig.presetId} onValueChange={handlePresetChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="选择服务商预设" />
                    </SelectTrigger>
                    <SelectContent>
                      {presets.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {currentPreset ? (
                    <span className="text-xs text-muted">{currentPreset.description}</span>
                  ) : null}
                </div>

                <label className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium text-ink">接口地址</span>
                    <span className="font-mono text-xs text-muted">Base URL</span>
                  </div>
                  <Input
                    type="url"
                    value={currentConfig.baseUrl}
                    onChange={(e) => updateCurrent({ baseUrl: e.target.value })}
                    className="font-mono text-xs"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium text-ink">API 密钥</span>
                    <span className="text-xs text-muted">留空或保持掩码表示不修改</span>
                  </div>
                  <div className="relative flex items-center">
                    <Input
                      type={showKey ? "text" : "password"}
                      value={currentConfig.apiKey}
                      onChange={(e) => updateCurrent({ apiKey: e.target.value })}
                      placeholder="输入或粘贴密钥…"
                      className="pr-9 font-mono text-xs"
                    />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setShowKey((v) => !v)}
                      aria-label={showKey ? "隐藏密钥" : "显示密钥"}
                      className="absolute right-1 text-muted hover:text-ink"
                    >
                      {showKey ? (
                        <EyeOff className="size-4" strokeWidth={1.5} />
                      ) : (
                        <Eye className="size-4" strokeWidth={1.5} />
                      )}
                    </Button>
                  </div>
                </label>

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
                    <div className="flex flex-wrap gap-1.5">
                      {currentPreset.models.map((m) => (
                        <Button
                          key={m}
                          variant={currentConfig.model === m ? "outline" : "secondary"}
                          size="sm"
                          onClick={() => updateCurrent({ model: m })}
                          className={
                            currentConfig.model === m
                              ? "border-amber/50 bg-amber-soft text-amber font-mono"
                              : "font-mono text-muted hover:text-ink"
                          }
                        >
                          {m}
                        </Button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>

              <Separator />

              {/* Test Connection */}
              <div className="flex flex-col gap-3">
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => testMutation.mutate()}
                  disabled={testMutation.isPending}
                  className="w-full"
                >
                  {testMutation.isPending ? (
                    <Loader2 className="size-4 animate-spin text-info" strokeWidth={1.5} />
                  ) : (
                    <Activity className="size-4 text-info" strokeWidth={1.5} />
                  )}
                  <span>测试连接</span>
                </Button>

                {tabResult ? (
                  <div
                    className={`rounded-md border p-3.5 shadow-specular flex items-start gap-2.5 text-xs ${
                      tabResult.ok
                        ? "border-hairline bg-success/10 text-success"
                        : "border-hairline bg-error/10 text-error"
                    }`}
                  >
                    {tabResult.ok ? (
                      <CheckCircle2 className="size-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                    ) : (
                      <XCircle className="size-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-medium flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">
                          {tabResult.ok ? "连接成功" : "连接失败"}
                        </span>
                        <Badge
                          variant={tabResult.ok ? "success" : "error"}
                          className="font-mono tabular-nums"
                        >
                          {tabResult.latencyMs}ms
                        </Badge>
                      </div>
                      <p className="mt-1 break-all text-muted">{tabResult.message}</p>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </ScrollArea>
        </Tabs>

        <SheetFooter>
          <Button
            variant="primary"
            size="md"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
          >
            <Save className="size-4" strokeWidth={1.5} />
            <span>{saveMutation.isPending ? "保存中…" : "保存全部配置"}</span>
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
