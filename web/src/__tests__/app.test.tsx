import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { IconContext } from "@phosphor-icons/react";
import type { Character, Shot } from "@komaslate/shared";
import {
  ProjectCardSkeleton,
  StudioSkeleton,
  TooltipProvider,
  Slider,
} from "../components/ui";
import { CommandPalette } from "../components/CommandPalette";
import { ContactSheet } from "../components/ContactSheet";
import { HomePage } from "../pages/HomePage";
import { ShotCard } from "../components/ShotCard";
import { handleStudioKeyDown } from "../pages/StudioPage";
import { useStudioStore } from "../stores/studioStore";

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

if (typeof Element !== "undefined" && typeof Element.prototype.scrollIntoView !== "function") {
  Element.prototype.scrollIntoView = () => {};
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useStudioStore.getState().setDensityCols(4);
});

const SAMPLE_CHARACTER: Character = {
  id: "char-1",
  projectId: "proj-1",
  name: "阿林",
  description: "机械修理师",
  visualPrompt: "young mechanic in rain jacket",
  imagePath: null,
  thumbPath: null,
  refImages: [],
  voiceId: null,
  locked: false,
  seed: null,
  status: "draft",
  activeVersionId: null,
  sortOrder: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const SAMPLE_SHOT: Shot = {
  id: "shot-1",
  projectId: "proj-1",
  shotNumber: 1,
  title: "雨巷开场",
  sceneDescription: "凌晨三点的霓虹雨巷，机械修理师阿林蹲在废弃公交站旁。",
  dialogue: "这块怀表还在走。",
  visualPrompt: "rainy neon alley at 3am",
  videoPrompt: "slow dolly in through rain",
  cameraNote: "中景推镜",
  durationSec: 4,
  characterIds: ["char-1"],
  imagePath: "projects/proj-1/shots/shot-1.png",
  thumbPath: "projects/proj-1/shots/shot-1_thumb.webp",
  videoPath: null,
  audioPath: null,
  locked: false,
  stale: true,
  seed: 42,
  errorMessage: null,
  status: "ready",
  activeVersionId: null,
  sortOrder: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("HomePage", () => {
  it("renders Cinema Darkroom hero studio card and project library", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [],
    } as Response);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <TooltipProvider>
            <IconContext.Provider value={{ weight: "regular", size: 16 }}>
              <HomePage />
            </IconContext.Provider>
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const brandMark = screen.getByAltText("KomaSlate");
    expect(brandMark).toBeTruthy();
    expect(brandMark.parentElement?.textContent).toBe("KomaSlate");
    const textarea = screen.getByPlaceholderText(/输入你的故事创意/) as HTMLTextAreaElement;
    expect(textarea).toBeTruthy();

    // 4 story starter pills populate logline on click
    const starterLabels = [
      "赛博雨夜侦探",
      "古刹风雪剑客",
      "凌晨便利店微电影",
      "未来都市猫咪漫游",
    ];
    for (const label of starterLabels) {
      expect(screen.getByRole("button", { name: label })).toBeTruthy();
    }
    fireEvent.click(screen.getByRole("button", { name: "赛博雨夜侦探" }));
    expect(textarea.value).toContain("机械义眼侦探陈默");

    // 5 visual style swatch pills inside 视觉画风 group
    const styleGroup = screen.getByRole("group", { name: "视觉画风" });
    const styleLabels = ["电影写实", "新海诚动画", "赛博霓虹", "水墨国漫", "胶片悬疑"];
    expect(styleGroup.querySelectorAll("button").length).toBe(5);
    for (const label of styleLabels) {
      expect(screen.getByRole("button", { name: label })).toBeTruthy();
    }
    expect(screen.getByRole("button", { name: "电影写实" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "赛博霓虹" }));
    expect(screen.getByRole("button", { name: "赛博霓虹" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "电影写实" }).getAttribute("aria-pressed")).toBe("false");

    // Hides raw stylePrompt & optional title inputs until 微调片名与画风参数 is toggled
    expect(screen.queryByPlaceholderText("自定义画面风格提示词")).toBeNull();
    expect(screen.queryByPlaceholderText(/项目片名/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /微调片名与画风参数/ }));
    const stylePromptInput = screen.getByPlaceholderText("自定义画面风格提示词") as HTMLInputElement;
    expect(stylePromptInput).toBeTruthy();
    expect(stylePromptInput.value).toContain("cyberpunk");
    expect(screen.getByPlaceholderText(/项目片名/)).toBeTruthy();

    // Accent CTA ("开始创作") + segmented aspect ratio bar
    const submitBtn = screen.getByRole("button", { name: /创建并生成分镜/ });
    const btn16x9 = screen.getByRole("button", { name: /16:9/ });
    const btn9x16 = screen.getByRole("button", { name: /9:16/ });
    const btn1x1 = screen.getByRole("button", { name: /1:1/ });
    expect(submitBtn).toBeTruthy();
    expect(submitBtn.textContent).toContain("开始创作");
    expect(submitBtn.getAttribute("type")).toBe("submit");
    expect(submitBtn.className).toContain("bg-amber");
    expect(submitBtn.className).toContain("text-amber-ink");
    expect(btn16x9.getAttribute("aria-pressed")).toBe("true");
    expect(btn9x16.getAttribute("aria-pressed")).toBe("false");
    expect(btn1x1.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(btn9x16);
    expect(btn9x16.getAttribute("aria-pressed")).toBe("true");
    expect(btn16x9.getAttribute("aria-pressed")).toBe("false");
  });

  it("populates a curated story logline into the textarea when clicking 随机灵感", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [],
    } as Response);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <TooltipProvider>
            <IconContext.Provider value={{ weight: "regular", size: 16 }}>
              <HomePage />
            </IconContext.Provider>
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const textarea = screen.getByPlaceholderText(/输入你的故事创意/) as HTMLTextAreaElement;
    expect(textarea.value).toBe("");

    const randomBtn = screen.getByRole("button", { name: "随机灵感" });
    fireEvent.click(randomBtn);
    const firstLogline = textarea.value;
    expect(firstLogline.length).toBeGreaterThan(15);
    expect(firstLogline).toContain("近地轨道废弃气象站里");

    fireEvent.click(randomBtn);
    expect(textarea.value.length).toBeGreaterThan(15);
    expect(textarea.value).not.toBe(firstLogline);
  });
});

describe("ShotCard", () => {
  it("renders clean S01 · 4.0s glass badge (no [DRY-RUN] stamp), locked state, and hides secondary text in compact zoom while keeping thumbnail", () => {
    const noop = () => {};
    const { container, rerender } = render(
      <TooltipProvider>
        <IconContext.Provider value={{ weight: "regular", size: 16 }}>
          <ShotCard
            shot={SAMPLE_SHOT}
            aspectRatio="16:9"
            characters={[SAMPLE_CHARACTER]}
            compact={false}
            selected={false}
            isAnimaticActive={false}
            onSelect={noop}
            onOpenTheater={noop}
            onRetakeKeyframe={noop}
            onGenerateVideo={noop}
            onToggleLock={noop}
            onOpenCompare={noop}
          />
        </IconContext.Provider>
      </TooltipProvider>,
    );

    const codeBadge = screen.getByText("S01").parentElement;
    expect(codeBadge?.textContent).toBe("S01·4.0s");
    expect(codeBadge?.className).toContain("backdrop-blur-md");
    expect(screen.queryByText("[DRY-RUN]")).toBeNull();
    expect(screen.getByText("阿林")).toBeTruthy();
    expect(screen.getByText(/凌晨三点的霓虹雨巷/)).toBeTruthy();
    expect(screen.getByAltText("雨巷开场")).toBeTruthy();

    // Locked + 5-6 col compact mode: secondary text hidden, thumbnail ALWAYS visible, amber lock shown
    rerender(
      <TooltipProvider>
        <IconContext.Provider value={{ weight: "regular", size: 16 }}>
          <ShotCard
            shot={{ ...SAMPLE_SHOT, locked: true }}
            aspectRatio="16:9"
            characters={[SAMPLE_CHARACTER]}
            compact={true}
            selected={false}
            isAnimaticActive={false}
            onSelect={noop}
            onOpenTheater={noop}
            onRetakeKeyframe={noop}
            onGenerateVideo={noop}
            onToggleLock={noop}
            onOpenCompare={noop}
          />
        </IconContext.Provider>
      </TooltipProvider>,
    );

    const cardEl = container.querySelector("article[data-shot-id='shot-1']");
    expect(cardEl?.getAttribute("data-locked")).toBe("true");
    expect(cardEl?.className).toContain("border-amber");
    expect(screen.getByLabelText("已锁镜")).toBeTruthy();
    expect(screen.getByRole("button", { name: "解锁镜头" })).toBeTruthy();
    expect(screen.getByAltText("雨巷开场")).toBeTruthy();
    expect(screen.queryByText(/凌晨三点的霓虹雨巷/)).toBeNull();
    expect(screen.queryByText("阿林")).toBeNull();
  });

  it("renders frosted hover dock Button quick-actions that trigger handlers without bubbling to card select", () => {
    const onSelect = vi.fn();
    const onOpenTheater = vi.fn();
    const onRetakeKeyframe = vi.fn();
    const onGenerateVideo = vi.fn();
    const onToggleLock = vi.fn();
    const onOpenCompare = vi.fn();

    render(
      <TooltipProvider>
        <IconContext.Provider value={{ weight: "regular", size: 16 }}>
          <ShotCard
            shot={SAMPLE_SHOT}
            aspectRatio="16:9"
            characters={[SAMPLE_CHARACTER]}
            compact={false}
            selected={false}
            isAnimaticActive={false}
            onSelect={onSelect}
            onOpenTheater={onOpenTheater}
            onRetakeKeyframe={onRetakeKeyframe}
            onGenerateVideo={onGenerateVideo}
            onToggleLock={onToggleLock}
            onOpenCompare={onOpenCompare}
          />
        </IconContext.Provider>
      </TooltipProvider>,
    );

    const retakeBtn = screen.getByRole("button", { name: "重绘首帧" });
    const videoBtn = screen.getByRole("button", { name: "转视频" });
    const lockBtn = screen.getByRole("button", { name: "锁镜" });
    const compareBtn = screen.getByRole("button", { name: "版本对比" });
    const theaterBtn = screen.getByRole("button", { name: "影院预演" });

    const dock = retakeBtn.parentElement;
    expect(dock?.className).toContain("backdrop-blur-md");
    expect(dock?.className).toContain("bg-black/75");
    expect(retakeBtn.getAttribute("type")).toBe("button");
    expect(retakeBtn.className).toContain("h-7");
    expect(retakeBtn.className).toContain("backdrop-blur-md");

    fireEvent.click(retakeBtn);
    fireEvent.click(videoBtn);
    fireEvent.click(lockBtn);
    fireEvent.click(compareBtn);
    fireEvent.click(theaterBtn);

    expect(onRetakeKeyframe).toHaveBeenCalledTimes(1);
    expect(onGenerateVideo).toHaveBeenCalledTimes(1);
    expect(onToggleLock).toHaveBeenCalledTimes(1);
    expect(onOpenCompare).toHaveBeenCalledTimes(1);
    expect(onOpenTheater).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe("CommandPalette", () => {
  it("renders quick actions, shot items, and character items cleanly inside TooltipProvider", () => {
    const onOpenChange = vi.fn();
    const onSelectShot = vi.fn();
    const onOpenCast = vi.fn();
    const onAction = vi.fn();

    render(
      <TooltipProvider>
        <IconContext.Provider value={{ weight: "regular", size: 16 }}>
          <CommandPalette
            open
            onOpenChange={onOpenChange}
            shots={[SAMPLE_SHOT]}
            characters={[SAMPLE_CHARACTER]}
            onSelectShot={onSelectShot}
            onOpenCast={onOpenCast}
            onAction={onAction}
          />
        </IconContext.Provider>
      </TooltipProvider>,
    );

    expect(screen.getByPlaceholderText(/输入命令、镜头编号/)).toBeTruthy();
    expect(screen.getByText("快速操作")).toBeTruthy();
    expect(screen.getByText("新建分镜镜头")).toBeTruthy();
    expect(screen.getByText("剧场模式预览")).toBeTruthy();
    expect(screen.getByText("打开角色圣经")).toBeTruthy();

    expect(screen.getByText("分镜镜头")).toBeTruthy();
    expect(screen.getByText("S01")).toBeTruthy();
    expect(screen.getByText("雨巷开场")).toBeTruthy();
    expect(screen.getByText("4.0s")).toBeTruthy();

    expect(screen.getByText("角色圣经")).toBeTruthy();
    expect(screen.getByText("阿林")).toBeTruthy();

    fireEvent.click(screen.getByText("剧场模式预览"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onAction).toHaveBeenCalledWith("theater");

    fireEvent.click(screen.getByText("雨巷开场"));
    expect(onSelectShot).toHaveBeenCalledWith("shot-1");
  });
});

describe("Radix Slider primitive & ContactSheet density control", () => {
  it("renders Radix Slider primitive and updates ContactSheet density columns cleanly", () => {
    const onValueChange = vi.fn();
    const { rerender } = render(
      <Slider
        aria-label="测试滑块"
        min={0}
        max={10}
        step={1}
        value={[4]}
        onValueChange={onValueChange}
      />,
    );

    const standaloneSlider = screen.getByRole("slider");
    expect(standaloneSlider.getAttribute("aria-valuemin")).toBe("0");
    expect(standaloneSlider.getAttribute("aria-valuemax")).toBe("10");
    expect(standaloneSlider.getAttribute("aria-valuenow")).toBe("4");
    fireEvent.keyDown(standaloneSlider, { key: "ArrowRight" });
    expect(onValueChange).toHaveBeenCalledWith([5]);

    const noop = () => {};
    rerender(
      <TooltipProvider>
        <IconContext.Provider value={{ weight: "regular", size: 16 }}>
          <ContactSheet
            aspectRatio="16:9"
            shots={[SAMPLE_SHOT]}
            characters={[SAMPLE_CHARACTER]}
            onAddShot={noop}
            onReorderShots={noop}
            onRetakeKeyframe={noop}
            onGenerateVideo={noop}
            onToggleLock={noop}
          />
        </IconContext.Provider>
      </TooltipProvider>,
    );

    const densitySlider = screen.getByRole("slider");
    expect(densitySlider.getAttribute("aria-valuemin")).toBe("3");
    expect(densitySlider.getAttribute("aria-valuemax")).toBe("6");
    expect(densitySlider.getAttribute("aria-valuenow")).toBe("4");
    expect(screen.getByText("4列")).toBeTruthy();

    fireEvent.keyDown(densitySlider, { key: "ArrowRight" });
    expect(screen.getByText("5列")).toBeTruthy();
    expect(densitySlider.getAttribute("aria-valuenow")).toBe("5");
  });
});

describe("Studio keyboard shortcut input-focus guard", () => {
  it("ignores Space, ArrowLeft/Right, R, L, Cmd/Ctrl+K, Esc when focus is inside input/textarea/select, and triggers when outside", () => {
    const handlers = {
      toggleAnimatic: vi.fn(),
      stepShot: vi.fn(),
      retakeSelected: vi.fn(),
      toggleLockSelected: vi.fn(),
      toggleCopilot: vi.fn(),
      closeDrawer: vi.fn(),
    };

    const { container } = render(
      <div>
        <input data-testid="text-input" />
        <textarea data-testid="text-area" />
        <select data-testid="select-box">
          <option value="a">A</option>
        </select>
        <div data-testid="canvas" tabIndex={0} />
      </div>,
    );

    const inputEl = screen.getByTestId("text-input");
    const textareaEl = screen.getByTestId("text-area");
    const selectEl = screen.getByTestId("select-box");
    const canvasEl = screen.getByTestId("canvas");

    const listener = (e: KeyboardEvent) => handleStudioKeyDown(e, handlers);
    window.addEventListener("keydown", listener);

    try {
      // Focus inside input, textarea, select -> strictly ignored
      for (const el of [inputEl, textareaEl, selectEl]) {
        fireEvent.keyDown(el, { key: " " });
        fireEvent.keyDown(el, { key: "ArrowRight" });
        fireEvent.keyDown(el, { key: "r" });
        fireEvent.keyDown(el, { key: "l" });
        fireEvent.keyDown(el, { key: "k", metaKey: true });
        fireEvent.keyDown(el, { key: "Escape" });
      }
      expect(handlers.toggleAnimatic).not.toHaveBeenCalled();
      expect(handlers.stepShot).not.toHaveBeenCalled();
      expect(handlers.retakeSelected).not.toHaveBeenCalled();
      expect(handlers.toggleLockSelected).not.toHaveBeenCalled();
      expect(handlers.toggleCopilot).not.toHaveBeenCalled();
      expect(handlers.closeDrawer).not.toHaveBeenCalled();

      // Outside editable fields -> all shortcuts fire
      fireEvent.keyDown(canvasEl, { key: " " });
      fireEvent.keyDown(canvasEl, { key: "ArrowLeft" });
      fireEvent.keyDown(canvasEl, { key: "ArrowRight" });
      fireEvent.keyDown(canvasEl, { key: "r" });
      fireEvent.keyDown(canvasEl, { key: "l" });
      fireEvent.keyDown(canvasEl, { key: "k", ctrlKey: true });
      fireEvent.keyDown(canvasEl, { key: "Escape" });

      expect(handlers.toggleAnimatic).toHaveBeenCalledTimes(1);
      expect(handlers.stepShot).toHaveBeenNthCalledWith(1, -1);
      expect(handlers.stepShot).toHaveBeenNthCalledWith(2, 1);
      expect(handlers.retakeSelected).toHaveBeenCalledTimes(1);
      expect(handlers.toggleLockSelected).toHaveBeenCalledTimes(1);
      expect(handlers.toggleCopilot).toHaveBeenCalledTimes(1);
      expect(handlers.closeDrawer).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener("keydown", listener);
      container.remove();
    }
  });
});

describe("Skeleton loaders", () => {
  it("renders ProjectCardSkeleton and StudioSkeleton cleanly inside TooltipProvider and IconContext.Provider", () => {
    const { container, rerender } = render(
      <TooltipProvider>
        <IconContext.Provider value={{ weight: "regular", size: 16 }}>
          <ProjectCardSkeleton />
        </IconContext.Provider>
      </TooltipProvider>,
    );

    expect(container.querySelector(".ks-shimmer")).toBeTruthy();
    expect(container.querySelector(".aspect-video")).toBeTruthy();

    rerender(
      <TooltipProvider>
        <IconContext.Provider value={{ weight: "regular", size: 16 }}>
          <StudioSkeleton />
        </IconContext.Provider>
      </TooltipProvider>,
    );

    expect(screen.getByLabelText("正在加载摄影暗房")).toBeTruthy();
    expect(container.querySelectorAll(".ks-shimmer").length).toBeGreaterThanOrEqual(6);
  });
});

describe("studioStore themes and filmmaker Easter eggs", () => {
  it("switches across all 4 luxury themes and syncs document.documentElement.dataset.theme", () => {
    try {
      const store = useStudioStore.getState();
      for (const theme of ["obsidian", "velvet", "archival", "industrial"] as const) {
        store.setTheme(theme);
        expect(useStudioStore.getState().theme).toBe(theme);
        expect(document.documentElement.dataset.theme).toBe(theme);
        expect(localStorage.getItem("komaslate.theme")).toBe(theme);
      }
    } finally {
      useStudioStore.getState().setTheme("obsidian");
      localStorage.removeItem("komaslate.theme");
    }
  });

  it('migrates legacy "dark" -> "obsidian" and "light" -> "archival" from localStorage on store init', async () => {
    try {
      localStorage.setItem("komaslate.theme", "dark");
      vi.resetModules();
      const modDark = await import("../stores/studioStore");
      expect(modDark.useStudioStore.getState().theme).toBe("obsidian");
      expect(localStorage.getItem("komaslate.theme")).toBe("obsidian");

      localStorage.setItem("komaslate.theme", "light");
      vi.resetModules();
      const modLight = await import("../stores/studioStore");
      expect(modLight.useStudioStore.getState().theme).toBe("archival");
      expect(localStorage.getItem("komaslate.theme")).toBe("archival");
    } finally {
      localStorage.removeItem("komaslate.theme");
      delete document.documentElement.dataset.theme;
      vi.resetModules();
    }
  });

  it("toggles directorGuides, filmStockMode, and triggers/closes clapper slate", () => {
    useStudioStore.setState({
      directorGuides: false,
      filmStockMode: false,
      clapper: { open: false, take: 0, sceneLabel: "KOMASLATE" },
    });

    useStudioStore.getState().toggleDirectorGuides();
    expect(useStudioStore.getState().directorGuides).toBe(true);
    useStudioStore.getState().toggleDirectorGuides();
    expect(useStudioStore.getState().directorGuides).toBe(false);

    useStudioStore.getState().toggleFilmStockMode();
    expect(useStudioStore.getState().filmStockMode).toBe(true);
    useStudioStore.getState().toggleFilmStockMode();
    expect(useStudioStore.getState().filmStockMode).toBe(false);

    useStudioStore.getState().triggerClapper("雨巷第一场");
    expect(useStudioStore.getState().clapper).toEqual({
      open: true,
      take: 1,
      sceneLabel: "雨巷第一场",
    });

    useStudioStore.getState().closeClapper();
    expect(useStudioStore.getState().clapper.open).toBe(false);
    expect(useStudioStore.getState().clapper.take).toBe(1);
  });
});
