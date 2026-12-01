import { create } from "zustand";
import type { Job } from "@komaslate/shared";

export type ThemeMode = "dark" | "light";
export type DensityCols = 3 | 4 | 5 | 6;
export type StudioDrawer = "none" | "inspector" | "cast" | "copilot" | "settings" | "export";
export type InspectorTab = "edit" | "versions";

const THEME_STORAGE_KEY = "komaslate.theme";
const DENSITY_STORAGE_KEY = "komaslate.densityCols";

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore storage errors in restricted contexts
  }
  return "dark";
}

function readInitialDensity(): DensityCols {
  try {
    const saved = Number(localStorage.getItem(DENSITY_STORAGE_KEY));
    if (saved === 3 || saved === 4 || saved === 5 || saved === 6) return saved;
  } catch {
    // ignore
  }
  return 4;
}

export function applyThemeToDom(theme: ThemeMode): void {
  if (typeof document === "undefined") return;
  if (theme === "light") {
    document.documentElement.setAttribute("data-theme", "light");
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
}

export interface AnimaticState {
  playing: boolean;
  currentShotId: string | null;
  elapsedInShotSec: number;
}

interface StudioState {
  theme: ThemeMode;
  densityCols: DensityCols;
  selectedShotId: string | null;
  activeDrawer: StudioDrawer;
  inspectorTab: InspectorTab;
  animatic: AnimaticState;
  activeJobs: Record<string, Job>;
  streamingMessage: { id: string; content: string } | null;

  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setDensityCols: (cols: DensityCols) => void;
  selectShot: (shotId: string | null, openInspector?: boolean) => void;
  openDrawer: (drawer: StudioDrawer, tab?: InspectorTab) => void;
  closeDrawer: () => void;
  setInspectorTab: (tab: InspectorTab) => void;
  setAnimatic: (patch: Partial<AnimaticState>) => void;
  toggleAnimaticPlay: (fallbackShotId?: string | null) => void;
  upsertJob: (job: Job) => void;
  clearProjectJobs: () => void;
  appendChatDelta: (messageId: string, delta: string, done?: boolean) => void;
  resetStudioUi: () => void;
}

export const useStudioStore = create<StudioState>((set, get) => ({
  theme: readInitialTheme(),
  densityCols: readInitialDensity(),
  selectedShotId: null,
  activeDrawer: "none",
  inspectorTab: "edit",
  animatic: {
    playing: false,
    currentShotId: null,
    elapsedInShotSec: 0,
  },
  activeJobs: {},
  streamingMessage: null,

  setTheme: (theme) => {
    applyThemeToDom(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
    set({ theme });
  },

  toggleTheme: () => {
    const next: ThemeMode = get().theme === "dark" ? "light" : "dark";
    get().setTheme(next);
  },

  setDensityCols: (densityCols) => {
    try {
      localStorage.setItem(DENSITY_STORAGE_KEY, String(densityCols));
    } catch {
      // ignore
    }
    set({ densityCols });
  },

  selectShot: (shotId, openInspector = false) =>
    set((state) => ({
      selectedShotId: shotId,
      activeDrawer: openInspector && shotId ? "inspector" : state.activeDrawer,
    })),

  openDrawer: (activeDrawer, tab) =>
    set((state) => ({
      activeDrawer,
      inspectorTab: tab ?? state.inspectorTab,
    })),

  closeDrawer: () => set({ activeDrawer: "none" }),

  setInspectorTab: (inspectorTab) => set({ inspectorTab }),

  setAnimatic: (patch) =>
    set((state) => ({
      animatic: { ...state.animatic, ...patch },
    })),

  toggleAnimaticPlay: (fallbackShotId) =>
    set((state) => {
      const nextPlaying = !state.animatic.playing;
      const currentShotId =
        state.animatic.currentShotId ?? state.selectedShotId ?? fallbackShotId ?? null;
      return {
        animatic: {
          ...state.animatic,
          playing: currentShotId ? nextPlaying : false,
          currentShotId,
        },
      };
    }),

  upsertJob: (job) =>
    set((state) => ({
      activeJobs: { ...state.activeJobs, [job.id]: job },
    })),

  clearProjectJobs: () => set({ activeJobs: {} }),

  appendChatDelta: (messageId, delta, done) =>
    set((state) => {
      if (done) {
        return { streamingMessage: null };
      }
      const prev =
        state.streamingMessage && state.streamingMessage.id === messageId
          ? state.streamingMessage.content
          : "";
      return {
        streamingMessage: {
          id: messageId,
          content: prev + delta,
        },
      };
    }),

  resetStudioUi: () =>
    set({
      selectedShotId: null,
      activeDrawer: "none",
      inspectorTab: "edit",
      animatic: { playing: false, currentShotId: null, elapsedInShotSec: 0 },
      activeJobs: {},
      streamingMessage: null,
    }),
}));
