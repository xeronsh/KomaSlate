import * as React from "react";
import { Command } from "cmdk";
import type { Character, Shot } from "@komaslate/shared";
import {
  ChatCircleText,
  Check,
  Crosshair,
  DownloadSimple,
  FilmSlate,
  FilmStrip,
  GearSix,
  House,
  Image,
  MagnifyingGlass,
  Palette,
  Plus,
  SpeakerHigh,
  Sun,
  User,
  UsersThree,
} from "@phosphor-icons/react";
import { cn } from "../lib/cn";
import { formatDuration, formatShotCode } from "../lib/timecode";
import { STUDIO_THEMES, useStudioStore } from "../stores/studioStore";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/Dialog";
import { Kbd } from "./ui/Kbd";

export type CommandPaletteAction =
  | "new-shot"
  | "contact-sheet"
  | "multi-shot-video"
  | "batch-keyframes"
  | "batch-tts"
  | "batch-videos"
  | "theater"
  | "export"
  | "copilot"
  | "settings"
  | "theme"
  | "theme:obsidian"
  | "theme:velvet"
  | "theme:archival"
  | "theme:industrial"
  | "clapper"
  | "director-guides"
  | "film-stock"
  | "home";

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shots?: Shot[];
  characters?: Character[];
  onSelectShot?: (id: string) => void;
  onOpenCast?: () => void;
  onAction: (action: CommandPaletteAction) => void;
}

interface ActionEntry {
  action: CommandPaletteAction;
  label: string;
  keywords: string;
  shortcut?: string;
  icon: React.ReactNode;
}

const ACTION_ENTRIES: ActionEntry[] = [
  {
    action: "new-shot",
    label: "新建分镜镜头",
    keywords: "new shot add 镜头 新建",
    icon: <Plus className="size-4 text-muted" />,
  },
  {
    action: "contact-sheet",
    label: "一图生分镜网格并自动切分",
    keywords: "contact sheet grid 网格 九宫格 四宫格 切图",
    icon: <Image className="size-4 text-muted" />,
  },
  {
    action: "multi-shot-video",
    label: "多镜合批直出视频",
    keywords: "multi shot video kling seedance 多镜 直出",
    icon: <FilmStrip className="size-4 text-muted" />,
  },
  {
    action: "batch-keyframes",
    label: "批量生成关键帧",
    keywords: "batch keyframes image 批量 关键帧 绘图",
    icon: <Image className="size-4 text-muted" />,
  },
  {
    action: "batch-tts",
    label: "批量生成配音",
    keywords: "batch tts audio voice 批量 配音 语音",
    icon: <SpeakerHigh className="size-4 text-muted" />,
  },
  {
    action: "batch-videos",
    label: "批量生成视频片段",
    keywords: "batch videos clip 批量 视频 动态",
    icon: <FilmStrip className="size-4 text-muted" />,
  },
  {
    action: "theater",
    label: "剧场模式预览",
    keywords: "theater play animatic 剧场 播放 预览",
    shortcut: "Space",
    icon: <FilmSlate className="size-4 text-muted" />,
  },
  {
    action: "copilot",
    label: "打开 AI 导演助手",
    keywords: "copilot ai director 导演 助手",
    icon: <ChatCircleText className="size-4 text-muted" />,
  },
  {
    action: "export",
    label: "导出成片与剪辑工程包",
    keywords: "export mp4 fcpxml zip 导出 成片",
    icon: <DownloadSimple className="size-4 text-muted" />,
  },
  {
    action: "settings",
    label: "打开模型与接口设置",
    keywords: "settings provider api 设置 模型",
    icon: <GearSix className="size-4 text-muted" />,
  },
  {
    action: "theme",
    label: "切换暗房 / 纸本主题",
    keywords: "theme dark light obsidian archival 主题 切换",
    icon: <Sun className="size-4 text-muted" />,
  },
  {
    action: "home",
    label: "返回项目列表首页",
    keywords: "home projects 首页 返回 项目",
    icon: <House className="size-4 text-muted" />,
  },
];

const ITEM_CLASS = cn(
  "flex cursor-pointer select-none items-center justify-between gap-3 rounded-md px-2.5 py-2 text-sm text-ink outline-none",
  "transition-colors duration-150 ease-craft",
  "data-[selected=true]:bg-surface-hover data-[selected=true]:text-ink",
  "aria-selected:bg-surface-hover aria-selected:text-ink",
);

const GROUP_CLASS = cn(
  "[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5",
  "[&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted",
);

/** Global studio command palette built with cmdk and Radix Dialog. */
export function CommandPalette({
  open,
  onOpenChange,
  shots,
  characters,
  onSelectShot,
  onOpenCast,
  onAction,
}: CommandPaletteProps) {
  const [search, setSearch] = React.useState("");
  const currentTheme = useStudioStore((s) => s.theme);
  const directorGuides = useStudioStore((s) => s.directorGuides);
  const filmStockMode = useStudioStore((s) => s.filmStockMode);

  React.useEffect(() => {
    if (!open) {
      setSearch("");
    }
  }, [open]);

  const orderedShots = React.useMemo(
    () => (shots ? [...shots].sort((a, b) => a.shotNumber - b.shotNumber) : []),
    [shots],
  );

  const orderedCharacters = React.useMemo(
    () => (characters ? [...characters].sort((a, b) => a.sortOrder - b.sortOrder) : []),
    [characters],
  );

  const runAction = (action: CommandPaletteAction) => {
    onOpenChange(false);
    onAction(action);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        maxWidth="540px"
        className="gap-0 p-0 shadow-dock"
      >
        <DialogTitle className="sr-only">全局命令面板</DialogTitle>
        <DialogDescription className="sr-only">
          搜索并执行快速操作、切换配色主题、触发导演暗房彩蛋、跳转分镜镜头或查看角色圣经
        </DialogDescription>

        <Command className="flex w-full flex-col overflow-hidden bg-transparent text-ink" loop>
          <div className="flex h-11 items-center gap-2.5 border-b border-hairline px-3.5">
            <MagnifyingGlass className="size-4 shrink-0 text-muted" />
            <Command.Input
              value={search}
              onValueChange={setSearch}
              placeholder="输入命令、镜头编号（如 S01）、主题、彩蛋或角色名称..."
              className="h-full w-full bg-transparent text-sm text-ink placeholder:text-subtle focus:outline-none"
            />
            <Kbd>Esc</Kbd>
          </div>

          <Command.List className="max-h-[380px] overflow-y-auto p-1.5">
            <Command.Empty className="py-10 text-center text-xs text-muted">
              未找到匹配的命令、镜头或角色
            </Command.Empty>

            <Command.Group heading="快速操作" className={GROUP_CLASS}>
              {ACTION_ENTRIES.map((entry) => (
                <Command.Item
                  key={entry.action}
                  value={`${entry.label} ${entry.keywords}`}
                  onSelect={() => runAction(entry.action)}
                  className={ITEM_CLASS}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    {entry.icon}
                    <span className="truncate">{entry.label}</span>
                  </span>
                  {entry.shortcut ? <Kbd>{entry.shortcut}</Kbd> : null}
                </Command.Item>
              ))}
              {onOpenCast ? (
                <Command.Item
                  value="打开角色圣经 cast characters 角色"
                  onSelect={() => {
                    onOpenChange(false);
                    onOpenCast();
                  }}
                  className={ITEM_CLASS}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <UsersThree className="size-4 text-muted" />
                    <span className="truncate">打开角色圣经</span>
                  </span>
                </Command.Item>
              ) : null}
            </Command.Group>

            <Command.Separator className="my-1 h-px bg-hairline" />

            <Command.Group heading="配色主题" className={GROUP_CLASS}>
              {STUDIO_THEMES.map((themeItem) => {
                const isActive = currentTheme === themeItem.id;
                const themeAction: CommandPaletteAction = `theme:${themeItem.id}`;
                return (
                  <Command.Item
                    key={themeItem.id}
                    value={`主题 ${themeItem.label} ${themeItem.id} ${themeItem.description} theme palette`}
                    onSelect={() => runAction(themeAction)}
                    className={ITEM_CLASS}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="inline-flex size-4 shrink-0 items-center justify-center rounded-sm border border-border-strong"
                        style={{ backgroundColor: themeItem.swatchGround }}
                      >
                        <span
                          className="size-2 rounded-full"
                          style={{ backgroundColor: themeItem.swatchAccent }}
                        />
                      </span>
                      <span className="truncate font-medium">{themeItem.label}</span>
                      <span className="truncate text-xs text-muted">{themeItem.description}</span>
                    </span>
                    {isActive ? (
                      <span className="inline-flex items-center gap-1 shrink-0 text-xs text-amber">
                        <Check className="size-3.5" />
                        <span>当前</span>
                      </span>
                    ) : (
                      <Palette className="size-3.5 shrink-0 text-subtle" />
                    )}
                  </Command.Item>
                );
              })}
            </Command.Group>

            <Command.Separator className="my-1 h-px bg-hairline" />

            <Command.Group heading="导演暗房彩蛋" className={GROUP_CLASS}>
              <Command.Item
                value="打板 场记板 clapper slate take 24fps 彩蛋"
                onSelect={() => runAction("clapper")}
                className={ITEM_CLASS}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <FilmSlate className="size-4 shrink-0 text-amber" weight="duotone" />
                  <span className="truncate">打板开拍（场记板音效彩蛋）</span>
                </span>
                <span className="shrink-0 font-mono text-xs text-muted tabular-nums">24 FPS</span>
              </Command.Item>

              <Command.Item
                value="导演取景参考线 三分法 遮幅 director guides 2.39:1 scope 彩蛋"
                onSelect={() => runAction("director-guides")}
                className={ITEM_CLASS}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Crosshair className="size-4 shrink-0 text-muted" />
                  <span className="truncate">导演取景参考线（三分法 · 2.39:1 遮幅）</span>
                </span>
                <span
                  className={cn(
                    "shrink-0 text-xs tabular-nums",
                    directorGuides ? "text-amber font-medium" : "text-muted",
                  )}
                >
                  {directorGuides ? "已开启" : "已关闭"}
                </span>
              </Command.Item>

              <Command.Item
                value="黑白银盐胶片模式 film stock kodak tri-x bw grayscale 彩蛋"
                onSelect={() => runAction("film-stock")}
                className={ITEM_CLASS}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <FilmStrip className="size-4 shrink-0 text-muted" />
                  <span className="truncate">黑白银盐胶片模式（Tri-X 映片）</span>
                </span>
                <span
                  className={cn(
                    "shrink-0 text-xs tabular-nums",
                    filmStockMode ? "text-amber font-medium" : "text-muted",
                  )}
                >
                  {filmStockMode ? "已开启" : "已关闭"}
                </span>
              </Command.Item>
            </Command.Group>

            {orderedShots.length > 0 ? (
              <>
                <Command.Separator className="my-1 h-px bg-hairline" />
                <Command.Group heading="分镜镜头" className={GROUP_CLASS}>
                  {orderedShots.map((shot) => {
                    const code = formatShotCode(shot.shotNumber);
                    const label = shot.title || shot.sceneDescription || "未命名镜头";
                    return (
                      <Command.Item
                        key={shot.id}
                        value={`${code} ${label} ${shot.sceneDescription} ${shot.dialogue}`}
                        onSelect={() => {
                          onOpenChange(false);
                          onSelectShot?.(shot.id);
                        }}
                        className={ITEM_CLASS}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <FilmStrip className="size-4 shrink-0 text-muted" />
                          <span className="shrink-0 font-mono text-xs font-medium text-amber tabular-nums">
                            {code}
                          </span>
                          <span className="truncate">{label}</span>
                        </span>
                        <span className="shrink-0 font-mono text-xs text-muted tabular-nums">
                          {formatDuration(shot.durationSec)}
                        </span>
                      </Command.Item>
                    );
                  })}
                </Command.Group>
              </>
            ) : null}

            {orderedCharacters.length > 0 ? (
              <>
                <Command.Separator className="my-1 h-px bg-hairline" />
                <Command.Group heading="角色圣经" className={GROUP_CLASS}>
                  {orderedCharacters.map((character) => (
                    <Command.Item
                      key={character.id}
                      value={`${character.name} ${character.description} ${character.visualPrompt}`}
                      onSelect={() => {
                        onOpenChange(false);
                        onOpenCast?.();
                      }}
                      className={ITEM_CLASS}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <User className="size-4 shrink-0 text-muted" />
                        <span className="truncate font-medium">{character.name}</span>
                        {character.description ? (
                          <span className="truncate text-xs text-muted">
                            {character.description}
                          </span>
                        ) : null}
                      </span>
                      {character.locked ? (
                        <span className="shrink-0 text-xs text-amber">已锁定</span>
                      ) : null}
                    </Command.Item>
                  ))}
                </Command.Group>
              </>
            ) : null}
          </Command.List>

          <div className="flex items-center justify-between border-t border-hairline bg-surface-elevated/50 px-3.5 py-2 text-xs text-muted">
            <span className="flex items-center gap-2">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd>
              <span>选择</span>
            </span>
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1.5">
                <Kbd>↵</Kbd>
                <span>执行</span>
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd>Esc</Kbd>
                <span>关闭</span>
              </span>
            </div>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
