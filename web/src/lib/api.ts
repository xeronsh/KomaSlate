import type {
  AspectRatio,
  Character,
  ChatMessage,
  EntityType,
  EntityVersion,
  Job,
  Project,
  ProviderCapability,
  ProviderConfig,
  ProviderSettings,
  Shot,
  ToolConfirmation,
} from "@komaslate/shared";

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export interface ProjectListItem extends Project {
  shotCount?: number;
  characterCount?: number;
  coverPath?: string | null;
}

export interface ProjectBundle {
  project: Project;
  characters: Character[];
  shots: Shot[];
  jobs?: Job[];
}

export interface TestProviderResult {
  ok: boolean;
  latencyMs: number;
  message: string;
  dryRun: boolean;
}

export interface ExportResponse {
  job?: Job;
  url?: string;
  filename?: string;
}

export interface RenderResponse {
  job?: Job;
  roughCutPath?: string;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;
  const headers: Record<string, string> = isFormData
    ? {}
    : { "Content-Type": "application/json" };

  const response = await fetch(url, {
    ...init,
    headers: {
      ...headers,
      ...(init?.headers as Record<string, string> | undefined),
    },
  });

  if (!response.ok) {
    let message = `请求失败 (${response.status})`;
    let details: unknown;
    try {
      const data = (await response.json()) as { error?: unknown; message?: string };
      if (typeof data.error === "string" && data.error) {
        message = data.error;
      } else if (typeof data.message === "string" && data.message) {
        message = data.message;
      } else if (data.error && typeof data.error === "object") {
        message = `请求参数校验失败 (${response.status})`;
      }
      details = data;
    } catch {
      const text = await response.text().catch(() => "");
      if (text) message = text;
    }
    throw new ApiError(response.status, message, details);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export const api = {
  health: () => request<{ ok: boolean; ffmpeg?: boolean; db?: boolean }>("/api/health"),

  // Projects
  listProjects: () => request<ProjectListItem[]>("/api/projects"),

  getProject: async (projectId: string): Promise<ProjectBundle> => {
    const raw = await request<ProjectBundle | Project>(`/api/projects/${projectId}`);
    if ("project" in raw) {
      return raw;
    }
    const [characters, shots] = await Promise.all([
      request<Character[]>(`/api/projects/${projectId}/characters`).catch(() => []),
      request<Shot[]>(`/api/projects/${projectId}/shots`).catch(() => []),
    ]);
    return { project: raw, characters, shots };
  },

  createProject: (input: {
    title?: string;
    logline: string;
    aspectRatio: AspectRatio;
    stylePrompt?: string;
  }) =>
    request<Project>("/api/projects", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  updateProject: (
    projectId: string,
    patch: Partial<Pick<Project, "title" | "logline" | "outline" | "aspectRatio" | "stylePrompt">>,
  ) =>
    request<Project>(`/api/projects/${projectId}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),

  deleteProject: (projectId: string) =>
    request<{ ok: boolean }>(`/api/projects/${projectId}`, {
      method: "DELETE",
    }),

  planProject: (projectId: string, input?: { prompt?: string; preserveLocked?: boolean }) =>
    request<{ job: Job } | Job>(`/api/projects/${projectId}/plan`, {
      method: "POST",
      body: JSON.stringify(input ?? {}),
    }),

  batchProject: (
    projectId: string,
    kind: "portraits" | "keyframes" | "videos" | "tts",
  ) =>
    request<{ job: Job } | Job>(`/api/projects/${projectId}/batch`, {
      method: "POST",
      body: JSON.stringify({ kind }),
    }),

  generateContactSheet: (
    projectId: string,
    opts: { layout: "2x2" | "2x3" | "3x3"; shotIds?: string[]; note?: string },
  ) =>
    request<{ job: Job }>(`/api/projects/${projectId}/contact-sheet`, {
      method: "POST",
      body: JSON.stringify(opts),
    }),

  generateMultiShotVideo: (
    projectId: string,
    opts: {
      shotIds: string[];
      durationSec?: number;
      note?: string;
      useContactSheetRef?: boolean;
    },
  ) =>
    request<{ job: Job }>(`/api/projects/${projectId}/multi-shot-video`, {
      method: "POST",
      body: JSON.stringify(opts),
    }),

  renderProject: (
    projectId: string,
    opts: { includeAudio?: boolean; burnSubtitles?: boolean; bgmPath?: string | null },
  ) =>
    request<RenderResponse>(`/api/projects/${projectId}/render`, {
      method: "POST",
      body: JSON.stringify(opts),
    }),

  exportProject: (projectId: string, opts: { includeMedia?: boolean }) =>
    request<ExportResponse>(`/api/projects/${projectId}/export`, {
      method: "POST",
      body: JSON.stringify(opts),
    }),

  listVersions: (projectId: string, filter?: { entityType?: EntityType; entityId?: string }) => {
    const params = new URLSearchParams();
    if (filter?.entityType) params.set("entityType", filter.entityType);
    if (filter?.entityId) params.set("entityId", filter.entityId);
    const qs = params.toString();
    return request<EntityVersion[]>(
      `/api/projects/${projectId}/versions${qs ? `?${qs}` : ""}`,
    );
  },

  listJobs: (projectId: string) => request<Job[]>(`/api/projects/${projectId}/jobs`),

  cancelJob: (jobId: string) =>
    request<{ ok?: boolean; job?: Job }>(`/api/jobs/${jobId}/cancel`, {
      method: "POST",
    }),

  // Characters
  createCharacter: (
    projectId: string,
    input: {
      name: string;
      description?: string;
      visualPrompt?: string;
      voiceId?: string | null;
    },
  ) =>
    request<Character>(`/api/projects/${projectId}/characters`, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  updateCharacter: (
    characterId: string,
    patch: Partial<
      Pick<Character, "name" | "description" | "visualPrompt" | "voiceId" | "seed" | "refImages">
    >,
  ) =>
    request<Character>(`/api/characters/${characterId}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),

  deleteCharacter: (characterId: string) =>
    request<{ ok: boolean }>(`/api/characters/${characterId}`, {
      method: "DELETE",
    }),

  generateCharacterPortrait: (characterId: string, note?: string) =>
    request<{ job: Job } | Job>(`/api/characters/${characterId}/portrait`, {
      method: "POST",
      body: JSON.stringify({ note }),
    }),

  uploadCharacterRef: (characterId: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<{ character: Character }>(`/api/characters/${characterId}/refs`, {
      method: "POST",
      body: form,
    });
  },

  deleteCharacterRef: (characterId: string, path: string) =>
    request<{ character: Character }>(
      `/api/characters/${characterId}/refs?path=${encodeURIComponent(path)}`,
      {
        method: "DELETE",
      },
    ),

  toggleCharacterLock: (characterId: string, locked?: boolean) =>
    request<Character>(`/api/characters/${characterId}/lock`, {
      method: "POST",
      body: JSON.stringify(locked === undefined ? {} : { locked }),
    }),

  // Shots
  createShot: (
    projectId: string,
    input: Partial<
      Pick<
        Shot,
        | "title"
        | "sceneDescription"
        | "dialogue"
        | "visualPrompt"
        | "videoPrompt"
        | "cameraNote"
        | "durationSec"
        | "characterIds"
      >
    >,
  ) =>
    request<Shot>(`/api/projects/${projectId}/shots`, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  updateShot: (
    shotId: string,
    patch: Partial<
      Pick<
        Shot,
        | "title"
        | "sceneDescription"
        | "dialogue"
        | "visualPrompt"
        | "videoPrompt"
        | "cameraNote"
        | "durationSec"
        | "characterIds"
        | "seed"
      >
    >,
  ) =>
    request<Shot>(`/api/shots/${shotId}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),

  deleteShot: (shotId: string) =>
    request<{ ok: boolean }>(`/api/shots/${shotId}`, {
      method: "DELETE",
    }),

  reorderShots: (projectId: string, shotIds: string[]) =>
    request<Shot[]>(`/api/projects/${projectId}/shots/reorder`, {
      method: "POST",
      body: JSON.stringify({ shotIds }),
    }),

  generateShotKeyframe: (shotId: string, note?: string) =>
    request<{ job: Job } | Job>(`/api/shots/${shotId}/keyframe`, {
      method: "POST",
      body: JSON.stringify({ note }),
    }),

  generateShotVideo: (shotId: string, note?: string) =>
    request<{ job: Job } | Job>(`/api/shots/${shotId}/video`, {
      method: "POST",
      body: JSON.stringify({ note }),
    }),

  generateShotTts: (shotId: string, opts?: { voiceId?: string; speed?: number }) =>
    request<{ job: Job } | Job>(`/api/shots/${shotId}/tts`, {
      method: "POST",
      body: JSON.stringify(opts ?? {}),
    }),

  toggleShotLock: (shotId: string, locked?: boolean) =>
    request<Shot>(`/api/shots/${shotId}/lock`, {
      method: "POST",
      body: JSON.stringify(locked === undefined ? {} : { locked }),
    }),

  // Versions
  restoreVersion: (versionId: string) =>
    request<{ ok: boolean; entity?: Character | Shot | Project }>(
      `/api/versions/${versionId}/restore`,
      {
        method: "POST",
        body: JSON.stringify({}),
      },
    ),

  // Copilot
  listCopilotMessages: (projectId: string) =>
    request<ChatMessage[]>(`/api/copilot/${projectId}/messages`),

  sendCopilotMessage: (projectId: string, content: string) =>
    request<{ message?: ChatMessage } | ChatMessage[]>(`/api/copilot/${projectId}/chat`, {
      method: "POST",
      body: JSON.stringify({ content, message: content }),
    }),

  abortCopilot: (projectId: string) =>
    request<{ ok: boolean; aborted: boolean }>(`/api/copilot/${projectId}/abort`, {
      method: "POST",
    }),

  clearCopilotMessages: (projectId: string) =>
    request<{ ok: boolean; deleted: number }>(`/api/copilot/${projectId}/messages`, {
      method: "DELETE",
    }),

  confirmCopilotAction: (confirmationId: string, approved: boolean) =>
    request<ToolConfirmation>(`/api/copilot/confirm/${confirmationId}`, {
      method: "POST",
      body: JSON.stringify({ approved, decision: approved ? "approved" : "rejected" }),
    }),

  // Settings
  getSettings: () => request<ProviderSettings>("/api/settings"),

  updateSettings: (settings: Partial<ProviderSettings>) =>
    request<ProviderSettings>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    }),

  testSettings: (capability: ProviderCapability, config?: ProviderConfig) =>
    request<TestProviderResult>("/api/settings/test", {
      method: "POST",
      body: JSON.stringify({ capability, config }),
    }),
};
