import { create } from "zustand";
import type { Job } from "@komaslate/shared";

export type StudioTheme = "obsidian" | "velvet" | "archival" | "industrial";

export interface StudioThemeDefinition {
  id: StudioTheme;
  label: string;
  description: string;
  swatchGround: string;
  swatchAccent: string;
  isDark: boolean;
}

export const STUDIO_THEMES: StudioThemeDefinition[] = [
  {
    id: "obsidian",
    label: "黑曜暗房",
    description: "低亮度纯黑曜石暗房与影院香槟金",
    swatchGround: "#08080A",
    swatchAccent: "#D6A354",
    isDark: true,
  },
  {
    id: "velvet",
    label: "胶片丝绒",
    description: "深浓缩咖啡底色与银盐暖金",
    swatchGround: "#0E0C0A",
    swatchAccent: "#C89D5B",
    isDark: true,
  },
  {
    id: "archival",
    label: "档案纸本",
    description: "温暖原棉纸本底色与赤陶朱砂点缀",
    swatchGround: "#F4EFE6",
    swatchAccent: "#A84A2F",
    isDark: false,
  },
  {
    id: "industrial",
    label: "工业机台",
    description: "哑光精密灰机台与信号朱红高亮",
    swatchGround: "#ECEDF0",
    swatchAccent: "#CF4524",
    isDark: false,
  },
];

export type DensityCols = 3 | 4 | 5 | 6;
export type StudioView = "monitor" | "grid";
export type StudioDrawer = "none" | "inspector" | "cast" | "copilot" | "settings" | "export";
export type InspectorTab = "edit" | "versions";

export interface ClapperState {
  open: boolean;
  take: number;
  sceneLabel: string;
}

const THEME_STORAGE_KEY = "komaslate.theme";
const DENSITY_STORAGE_KEY = "komaslate.densityCols";

function normalizeTheme(raw: string | null): StudioTheme {
  if (raw === "dark" || raw === "obsidian") return "obsidian";
  if (raw === "velvet") return "velvet";
  if (raw === "light" || raw === "archival") return "archival";
  if (raw === "industrial") return "industrial";
  return "obsidian";
}

function readInitialTheme(): StudioTheme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    const normalized = normalizeTheme(saved);
    if (saved === "dark" || saved === "light") {
      localStorage.setItem(THEME_STORAGE_KEY, normalized);
    }
    return normalized;
  } catch {
    // ignore storage errors in restricted contexts
  }
  return "obsidian";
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

export function isDarkStudioTheme(theme: StudioTheme): boolean {
  return theme === "obsidian" || theme === "velvet";
}

export function applyThemeToDom(theme: StudioTheme): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
}

export interface AnimaticState {
  playing: boolean;
  currentShotId: string | null;
  elapsedInShotSec: number;
}

export interface CopilotStatusState {
  phase: "idle" | "thinking" | "tool" | "streaming";
  toolName?: string;
  label?: string;
}

interface StudioState {
  theme: StudioTheme;
  densityCols: DensityCols;
  studioView: StudioView;
  inspectorDocked: boolean;
  selectedShotId: string | null;
  activeDrawer: StudioDrawer;
  inspectorTab: InspectorTab;
  animatic: AnimaticState;
  activeJobs: Record<string, Job>;
  streamingMessage: { id: string; content: string } | null;
  copilotStatus: CopilotStatusState;

  // Filmmaker Easter eggs
  directorGuides: boolean;
  filmStockMode: boolean;
  clapper: ClapperState;

  setTheme: (theme: StudioTheme) => void;
  toggleTheme: () => void;
  setDensityCols: (cols: DensityCols) => void;
  setStudioView: (view: StudioView) => void;
  toggleInspectorDocked: () => void;
  selectShot: (shotId: string | null, openInspector?: boolean) => void;
  openDrawer: (drawer: StudioDrawer, tab?: InspectorTab) => void;
  closeDrawer: () => void;
  setInspectorTab: (tab: InspectorTab) => void;
  setAnimatic: (patch: Partial<AnimaticState>) => void;
  toggleAnimaticPlay: (fallbackShotId?: string | null) => void;
  upsertJob: (job: Job) => void;
  clearProjectJobs: () => void;
  appendChatDelta: (messageId: string, delta: string, done?: boolean) => void;
  setCopilotStatus: (status: CopilotStatusState) => void;
  toggleDirectorGuides: () => void;
  toggleFilmStockMode: () => void;
  triggerClapper: (sceneLabel?: string) => void;
  closeClapper: () => void;
  resetStudioUi: () => void;
}

export const useStudioStore = create<StudioState>((set, get) => ({
  theme: readInitialTheme(),
  densityCols: readInitialDensity(),
  studioView: "monitor",
  inspectorDocked: true,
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
  copilotStatus: { phase: "idle" },

  directorGuides: false,
  filmStockMode: false,
  clapper: {
    open: false,
    take: 0,
    sceneLabel: "KOMASLATE",
  },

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
    const next: StudioTheme = isDarkStudioTheme(get().theme) ? "archival" : "obsidian";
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

  setStudioView: (studioView) => set({ studioView }),

  toggleInspectorDocked: () =>
    set((state) => ({ inspectorDocked: !state.inspectorDocked })),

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

  toggleDirectorGuides: () =>
    set((state) => ({ directorGuides: !state.directorGuides })),

  toggleFilmStockMode: () =>
    set((state) => ({ filmStockMode: !state.filmStockMode })),

  triggerClapper: (sceneLabel) =>
    set((state) => ({
      clapper: {
        open: true,
        take: state.clapper.take + 1,
        sceneLabel: sceneLabel?.trim() || "KOMASLATE",
      },
    })),

  closeClapper: () =>
    set((state) => ({
      clapper: { ...state.clapper, open: false },
    })),

  setCopilotStatus: (copilotStatus) => set({ copilotStatus }),

  resetStudioUi: () =>
    set((state) => ({
      selectedShotId: null,
      activeDrawer: "none",
      inspectorTab: "edit",
      animatic: { playing: false, currentShotId: null, elapsedInShotSec: 0 },
      activeJobs: {},
      streamingMessage: null,
      copilotStatus: { phase: "idle" },
      clapper: { ...state.clapper, open: false },
    })),
}));
