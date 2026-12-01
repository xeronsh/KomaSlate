import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { Character, Shot } from "@komaslate/shared";
import { TooltipProvider, Slider } from "../components/ui";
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
  durationSec: 3.5,
  characterIds: ["char-1"],
  imagePath: "projects/proj-1/shots/shot-1_dry-run.png",
  thumbPath: "projects/proj-1/shots/shot-1_dry-run_thumb.webp",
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
            <HomePage />
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText("KomaSlate")).toBeTruthy();
    expect(screen.getByPlaceholderText(/输入你的故事创意/)).toBeTruthy();
    const submitBtn = screen.getByRole("button", { name: /创建并生成分镜/ });
    const btn16x9 = screen.getByRole("button", { name: /16:9/ });
    const btn9x16 = screen.getByRole("button", { name: /9:16/ });
    const btn1x1 = screen.getByRole("button", { name: /1:1/ });
    expect(submitBtn).toBeTruthy();
    expect(submitBtn.getAttribute("type")).toBe("submit");
    expect(btn16x9.getAttribute("aria-pressed")).toBe("true");
    expect(btn9x16.getAttribute("aria-pressed")).toBe("false");
    expect(btn1x1.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(btn9x16);
    expect(btn9x16.getAttribute("aria-pressed")).toBe("true");
    expect(btn16x9.getAttribute("aria-pressed")).toBe("false");
  });
});

describe("ShotCard", () => {
  it("renders shot metadata, dry-run badge, lock state, and hides secondary text in 5-6 col compact zoom while keeping thumbnail", () => {
    const noop = () => {};
    const { rerender } = render(
      <TooltipProvider>
        <ShotCard
          shot={SAMPLE_SHOT}
          aspectRatio="16:9"
          characters={[SAMPLE_CHARACTER]}
          compact={false}
          selected={false}
          isAnimaticActive={false}
          onSelect={noop}
          onRetakeKeyframe={noop}
          onGenerateVideo={noop}
          onToggleLock={noop}
          onOpenCompare={noop}
        />
      </TooltipProvider>,
    );

    expect(screen.getByText("S01")).toBeTruthy();
    expect(screen.getByText("3.5s")).toBeTruthy();
    expect(screen.getByText("[DRY-RUN]")).toBeTruthy();
    expect(screen.getByText("阿林")).toBeTruthy();
    expect(screen.getByText(/凌晨三点的霓虹雨巷/)).toBeTruthy();
    expect(screen.getByAltText("雨巷开场")).toBeTruthy();

    // Locked + 5-6 col compact mode: secondary text hidden, thumbnail ALWAYS visible, amber lock shown
    rerender(
      <TooltipProvider>
        <ShotCard
          shot={{ ...SAMPLE_SHOT, locked: true }}
          aspectRatio="16:9"
          characters={[SAMPLE_CHARACTER]}
          compact={true}
          selected={false}
          isAnimaticActive={false}
          onSelect={noop}
          onRetakeKeyframe={noop}
          onGenerateVideo={noop}
          onToggleLock={noop}
          onOpenCompare={noop}
        />
      </TooltipProvider>,
    );

    expect(screen.getByLabelText("已锁镜")).toBeTruthy();
    expect(screen.getByAltText("雨巷开场")).toBeTruthy();
    expect(screen.queryByText(/凌晨三点的霓虹雨巷/)).toBeNull();
    expect(screen.queryByText("阿林")).toBeNull();
  });

  it("renders Button quick-actions that trigger handlers without bubbling to card select", () => {
    const onSelect = vi.fn();
    const onRetakeKeyframe = vi.fn();
    const onGenerateVideo = vi.fn();
    const onToggleLock = vi.fn();
    const onOpenCompare = vi.fn();

    render(
      <TooltipProvider>
        <ShotCard
          shot={SAMPLE_SHOT}
          aspectRatio="16:9"
          characters={[SAMPLE_CHARACTER]}
          compact={false}
          selected={false}
          isAnimaticActive={false}
          onSelect={onSelect}
          onRetakeKeyframe={onRetakeKeyframe}
          onGenerateVideo={onGenerateVideo}
          onToggleLock={onToggleLock}
          onOpenCompare={onOpenCompare}
        />
      </TooltipProvider>,
    );

    const retakeBtn = screen.getByRole("button", { name: "重绘首帧" });
    const videoBtn = screen.getByRole("button", { name: "转视频" });
    const lockBtn = screen.getByRole("button", { name: "锁镜" });
    const compareBtn = screen.getByRole("button", { name: "版本对比" });

    expect(retakeBtn.getAttribute("type")).toBe("button");
    expect(retakeBtn.className).toContain("h-7");

    fireEvent.click(retakeBtn);
    fireEvent.click(videoBtn);
    fireEvent.click(lockBtn);
    fireEvent.click(compareBtn);

    expect(onRetakeKeyframe).toHaveBeenCalledTimes(1);
    expect(onGenerateVideo).toHaveBeenCalledTimes(1);
    expect(onToggleLock).toHaveBeenCalledTimes(1);
    expect(onOpenCompare).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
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
