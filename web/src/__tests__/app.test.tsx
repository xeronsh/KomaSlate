import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { Character, Shot } from "@komaslate/shared";
import { HomePage } from "../pages/HomePage";
import { ShotCard } from "../components/ShotCard";
import { handleStudioKeyDown } from "../pages/StudioPage";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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
          <HomePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText("KomaSlate")).toBeTruthy();
    expect(screen.getByPlaceholderText(/输入你的故事创意/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /创建并生成分镜/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /16:9/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /9:16/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /1:1/ })).toBeTruthy();
  });
});

describe("ShotCard", () => {
  it("renders shot metadata, dry-run badge, lock state, and hides secondary text in 5-6 col compact zoom while keeping thumbnail", () => {
    const noop = () => {};
    const { rerender } = render(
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
      />,
    );

    expect(screen.getByText("S01")).toBeTruthy();
    expect(screen.getByText("3.5s")).toBeTruthy();
    expect(screen.getByText("[DRY-RUN]")).toBeTruthy();
    expect(screen.getByText("阿林")).toBeTruthy();
    expect(screen.getByText(/凌晨三点的霓虹雨巷/)).toBeTruthy();
    expect(screen.getByAltText("雨巷开场")).toBeTruthy();

    // Locked + 5-6 col compact mode: secondary text hidden, thumbnail ALWAYS visible, amber lock shown
    rerender(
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
      />,
    );

    expect(screen.getByLabelText("已锁镜")).toBeTruthy();
    expect(screen.getByAltText("雨巷开场")).toBeTruthy();
    expect(screen.queryByText(/凌晨三点的霓虹雨巷/)).toBeNull();
    expect(screen.queryByText("阿林")).toBeNull();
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
