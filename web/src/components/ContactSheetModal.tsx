import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowSquareOut,
  Check,
  CircleNotch,
  FilmStrip,
  LockSimple,
  Sparkle,
  SquaresFour,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import type { AspectRatio, Job, Shot } from "@komaslate/shared";
import { api } from "../lib/api";
import { cn } from "../lib/cn";
import { formatShotCode } from "../lib/timecode";
import {
  Badge,
  Button,
  Callout,
  CalloutIcon,
  CalloutText,
  Card,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "./ui";

export type ContactSheetTab = "sheet" | "multishot";
type GridLayout = "2x2" | "2x3" | "3x3";

const LAYOUT_OPTIONS: { value: GridLayout; label: string; slots: number; desc: string }[] = [
  { value: "2x2", label: "2×2 四宫格", slots: 4, desc: "单格高清 · 适合 4 镜以内快节奏" },
  { value: "2x3", label: "2×3 六宫格", slots: 6, desc: "平衡画质与连贯性 · 适合标准场景" },
  { value: "3x3", label: "3×3 九宫格", slots: 9, desc: "整场全景统筹 · 1 次出 9 镜" },
];

interface ContactSheetModalProps {
  open: boolean;
  initialTab?: ContactSheetTab;
  projectId: string;
  aspectRatio: AspectRatio;
  shots: Shot[];
  jobs: Job[];
  onClose: () => void;
  onJobStarted?: (job: Job) => void;
}

export function ContactSheetModal({
  open,
  initialTab = "sheet",
  projectId,
  aspectRatio,
  shots,
  jobs,
  onClose,
  onJobStarted,
}: ContactSheetModalProps) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<ContactSheetTab>(initialTab);
  const [layout, setLayout] = useState<GridLayout>("2x2");
  const [sheetShotIds, setSheetShotIds] = useState<string[]>([]);
  const [sheetNote, setSheetNote] = useState("");

  const [multiShotIds, setMultiShotIds] = useState<string[]>([]);
  const [multiDuration, setMultiDuration] = useState<string>("8");
  const [useContactSheetRef, setUseContactSheetRef] = useState<string>("first-last");
  const [multiNote, setMultiNote] = useState("");

  const unlockedShots = useMemo(() => shots.filter((s) => !s.locked), [shots]);
  const layoutMeta = LAYOUT_OPTIONS.find((l) => l.value === layout) ?? LAYOUT_OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    setSheetShotIds(unlockedShots.slice(0, layoutMeta.slots).map((s) => s.id));
  }, [open, layout, layoutMeta.slots, unlockedShots]);

  useEffect(() => {
    if (!open) return;
    setMultiShotIds(shots.slice(0, Math.min(4, shots.length)).map((s) => s.id));
  }, [open, shots]);

  const latestSheetJob = useMemo(
    () =>
      jobs.find(
        (j) =>
          j.status === "succeeded" &&
          j.input?.mode === "contact-sheet" &&
          typeof j.output?.sheetUrl === "string",
      ) ?? null,
    [jobs],
  );

  const activeSheetJob = useMemo(
    () =>
      jobs.find(
        (j) =>
          (j.status === "running" || j.status === "queued") &&
          j.input?.mode === "contact-sheet",
      ) ?? null,
    [jobs],
  );

  const latestMultiJob = useMemo(
    () =>
      jobs.find(
        (j) =>
          j.status === "succeeded" &&
          j.input?.mode === "multi-shot-video" &&
          typeof j.output?.url === "string",
      ) ?? null,
    [jobs],
  );

  const activeMultiJob = useMemo(
    () =>
      jobs.find(
        (j) =>
          (j.status === "running" || j.status === "queued") &&
          j.input?.mode === "multi-shot-video",
      ) ?? null,
    [jobs],
  );

  const sheetMutation = useMutation({
    mutationFn: () =>
      api.generateContactSheet(projectId, {
        layout,
        shotIds: sheetShotIds,
        note: sheetNote.trim() || undefined,
      }),
    onSuccess: (res) => {
      onJobStarted?.(res.job);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success(`已提交 ${layout} 联络表生图与自动切格任务`);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "提交网格生图失败");
    },
  });

  const multiMutation = useMutation({
    mutationFn: () =>
      api.generateMultiShotVideo(projectId, {
        shotIds: multiShotIds,
        durationSec: Number(multiDuration) || 8,
        note: multiNote.trim() || undefined,
        useContactSheetRef: useContactSheetRef === "contact-sheet",
      }),
    onSuccess: (res) => {
      onJobStarted?.(res.job);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success(`已提交 ${multiShotIds.length} 镜合并直出视频任务`);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "提交多镜直出视频失败");
    },
  });

  const toggleSheetShot = (id: string) => {
    setSheetShotIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= layoutMeta.slots) {
        toast.info(`${layoutMeta.label}最多写入 ${layoutMeta.slots} 个镜头`);
        return prev;
      }
      return [...prev, id];
    });
  };

  const toggleMultiShot = (id: string) => {
    setMultiShotIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 6) {
        toast.info("单次多镜直出最多合并 6 个镜头");
        return prev;
      }
      return [...prev, id];
    });
  };

  const latestSheetUrl =
    typeof latestSheetJob?.output?.sheetUrl === "string" ? latestSheetJob.output.sheetUrl : null;
  const latestSheetSlicedCount =
    typeof latestSheetJob?.output?.slicedCount === "number"
      ? latestSheetJob.output.slicedCount
      : null;

  const latestMultiUrl =
    typeof latestMultiJob?.output?.url === "string" ? latestMultiJob.output.url : null;

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent maxWidth="680px" aria-label="分镜网格与多镜直出工作流">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <SquaresFour className="size-4 text-amber" />
            <DialogTitle>一图生分镜网格与多镜直出</DialogTitle>
          </div>
          <DialogDescription>
            同上下文生成联络表保持角色服饰与光影一致，自动切格写回镜头首帧；或将多镜编排直出连续视频。
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as ContactSheetTab)}
          className="flex flex-1 min-h-0 flex-col"
        >
          <div className="shrink-0 px-5">
            <TabsList className="w-full">
              <TabsTrigger value="sheet">一图生分镜网格</TabsTrigger>
              <TabsTrigger value="multishot">多镜合批直出视频</TabsTrigger>
            </TabsList>
          </div>

          <ScrollArea className="max-h-[68dvh]">
            <DialogBody className="flex flex-col gap-5">
              <TabsContent value="sheet" className="mt-0 flex flex-col gap-5">
                {/* Grid Layout Picker */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-ink">网格版式 (Contact Sheet)</span>
                    <Badge variant="neutral" className="font-mono">
                      单格画幅 {aspectRatio}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2" role="group" aria-label="网格版式">
                    {LAYOUT_OPTIONS.map((opt) => {
                      const active = layout === opt.value;
                      return (
                        <Button
                          key={opt.value}
                          type="button"
                          variant={active ? "outline" : "secondary"}
                          size="md"
                          aria-pressed={active}
                          onClick={() => setLayout(opt.value)}
                          className={cn(
                            "h-auto py-2.5 px-3 flex flex-col items-start gap-0.5 text-left",
                            active && "border-amber/60 bg-amber-soft text-ink",
                          )}
                        >
                          <span className="text-sm font-medium">{opt.label}</span>
                          <span className="text-xs text-muted font-normal">{opt.desc}</span>
                        </Button>
                      );
                    })}
                  </div>
                </div>

                {/* Target Unlocked Shots */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-ink">目标写入镜头（自动跳过已锁镜）</span>
                    <span className="text-xs font-mono text-muted tabular-nums">
                      {sheetShotIds.length} / {layoutMeta.slots} 格
                    </span>
                  </div>
                  {shots.length === 0 ? (
                    <div className="rounded-md border border-dashed border-hairline p-4 text-xs text-muted text-center">
                      项目暂无分镜，请先生成分镜计划或手动新增镜头。
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="网格目标镜头">
                      {shots.map((s) => {
                        const checked = sheetShotIds.includes(s.id);
                        const slotIndex = checked ? sheetShotIds.indexOf(s.id) + 1 : null;
                        return (
                          <Button
                            key={s.id}
                            type="button"
                            variant={checked ? "outline" : "secondary"}
                            size="sm"
                            disabled={s.locked}
                            aria-pressed={checked}
                            onClick={() => toggleSheetShot(s.id)}
                            className={cn(
                              "gap-1.5",
                              checked && "border-amber/60 bg-amber-soft text-amber",
                            )}
                          >
                            {s.locked ? (
                              <LockSimple className="size-3.5 text-subtle" />
                            ) : checked ? (
                              <Check className="size-3.5" />
                            ) : null}
                            <span className="font-mono">{formatShotCode(s.shotNumber)}</span>
                            <span className="max-w-[96px] truncate">{s.title}</span>
                            {slotIndex ? (
                              <Badge variant="amber" className="font-mono px-1 py-0 text-xs">
                                P{slotIndex}
                              </Badge>
                            ) : null}
                          </Button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-ink">全局一致性导演附注（可选）</span>
                  <Input
                    value={sheetNote}
                    onChange={(e) => setSheetNote(e.target.value)}
                    placeholder="例如：严格保持主角深蓝防水风衣与阴雨海雾色调"
                    className="text-xs"
                  />
                </label>

                {activeSheetJob ? (
                  <Callout size="1" variant="soft" color="blue">
                    <CalloutIcon>
                      <CircleNotch className="size-4 animate-spin" />
                    </CalloutIcon>
                    <CalloutText className="flex w-full items-center justify-between gap-2">
                      <span className="truncate">{activeSheetJob.message || "正在生成并切分网格…"}</span>
                      <span className="font-mono tabular-nums shrink-0">{Math.round(activeSheetJob.progress * 100)}%</span>
                    </CalloutText>
                  </Callout>
                ) : null}

                {latestSheetUrl ? (
                  <Card variant="surface" size="2" className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="success">最新联络表</Badge>
                        {latestSheetSlicedCount ? (
                          <span className="text-xs text-muted">已切分写入 {latestSheetSlicedCount} 镜</span>
                        ) : null}
                      </div>
                      <a
                        href={latestSheetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-amber hover:underline"
                      >
                        <span>新窗口看原图</span>
                        <ArrowSquareOut className="size-3.5" />
                      </a>
                    </div>
                    <img
                      src={latestSheetUrl}
                      alt="最新分镜联络表"
                      className="w-full max-h-64 object-contain rounded border border-[var(--gray-a4)] bg-ground"
                    />
                  </Card>
                ) : null}

                <div className="flex justify-end pt-1">
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    disabled={sheetMutation.isPending || sheetShotIds.length === 0 || Boolean(activeSheetJob)}
                    onClick={() => sheetMutation.mutate()}
                  >
                    {sheetMutation.isPending ? (
                      <CircleNotch className="size-4 animate-spin" />
                    ) : (
                      <Sparkle className="size-4" weight="duotone" />
                    )}
                    <span>
                      生成分镜网格并自动切分（1 次生图 · 写入 {sheetShotIds.length} 镜）
                    </span>
                  </Button>
                </div>
              </TabsContent>

              <TabsContent value="multishot" className="mt-0 flex flex-col gap-5">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-ink">串联镜头节拍（2–6 镜合批直出）</span>
                    <span className="text-xs font-mono text-muted tabular-nums">
                      已选 {multiShotIds.length} / 6 镜
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="直出视频串联镜头">
                    {shots.map((s) => {
                      const checked = multiShotIds.includes(s.id);
                      return (
                        <Button
                          key={s.id}
                          type="button"
                          variant={checked ? "outline" : "secondary"}
                          size="sm"
                          aria-pressed={checked}
                          onClick={() => toggleMultiShot(s.id)}
                          className={cn(
                            "gap-1.5",
                            checked && "border-amber/60 bg-amber-soft text-amber",
                          )}
                        >
                          {checked ? <Check className="size-3.5" /> : null}
                          <span className="font-mono">{formatShotCode(s.shotNumber)}</span>
                          <span className="max-w-[96px] truncate">{s.title}</span>
                        </Button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-ink">成片目标时长</span>
                    <Select value={multiDuration} onValueChange={setMultiDuration}>
                      <SelectTrigger aria-label="直出视频时长" />
                      <SelectContent>
                        <SelectItem value="5">5 秒（紧凑快切）</SelectItem>
                        <SelectItem value="8">8 秒（标准多镜场）</SelectItem>
                        <SelectItem value="10">10 秒（叙事连镜）</SelectItem>
                        <SelectItem value="15">15 秒（完整段落）</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-ink">参考底图策略</span>
                    <Select value={useContactSheetRef} onValueChange={setUseContactSheetRef}>
                      <SelectTrigger aria-label="参考底图策略" />
                      <SelectContent>
                        <SelectItem value="first-last">首尾镜头关键帧衔接</SelectItem>
                        <SelectItem value="contact-sheet">使用最新联络表全局参考</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-ink">转场与运镜指令（可选）</span>
                  <Input
                    value={multiNote}
                    onChange={(e) => setMultiNote(e.target.value)}
                    placeholder="例如：推轨转近景切入人物面部微表情，保持自然电影动态，禁止分屏"
                    className="text-xs"
                  />
                </label>

                {activeMultiJob ? (
                  <Callout size="1" variant="soft" color="blue">
                    <CalloutIcon>
                      <CircleNotch className="size-4 animate-spin" />
                    </CalloutIcon>
                    <CalloutText className="flex w-full items-center justify-between gap-2">
                      <span className="truncate">{activeMultiJob.message || "正在合成多镜直出视频…"}</span>
                      <span className="font-mono tabular-nums shrink-0">{Math.round(activeMultiJob.progress * 100)}%</span>
                    </CalloutText>
                  </Callout>
                ) : null}

                {latestMultiUrl ? (
                  <Card variant="surface" size="2" className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="success">最新多镜直出成片</Badge>
                      <a
                        href={latestMultiUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-amber hover:underline"
                      >
                        <span>下载 / 全屏播放</span>
                        <ArrowSquareOut className="size-3.5" />
                      </a>
                    </div>
                    <video
                      src={latestMultiUrl}
                      controls
                      playsInline
                      className="w-full max-h-64 rounded border border-[var(--gray-a4)] bg-ground"
                    />
                  </Card>
                ) : null}

                <div className="flex justify-end pt-1">
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    disabled={multiMutation.isPending || multiShotIds.length < 2 || Boolean(activeMultiJob)}
                    onClick={() => multiMutation.mutate()}
                  >
                    {multiMutation.isPending ? (
                      <CircleNotch className="size-4 animate-spin" />
                    ) : (
                      <FilmStrip className="size-4" />
                    )}
                    <span>合并 {multiShotIds.length} 镜直出视频（1 次视频调用）</span>
                  </Button>
                </div>
              </TabsContent>
            </DialogBody>
          </ScrollArea>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
