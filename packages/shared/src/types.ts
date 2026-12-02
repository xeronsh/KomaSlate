export type AspectRatio = "16:9" | "9:16" | "1:1" | "4:3";

export type EntityStatus = "draft" | "generating" | "ready" | "error";

export type EntityType = "project" | "character" | "shot";

export interface Project {
  id: string;
  title: string;
  logline: string;
  outline?: string | null;
  aspectRatio: AspectRatio;
  stylePrompt: string;
  roughCutPath?: string | null;
  status: EntityStatus;
  activeVersionId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Character {
  id: string;
  projectId: string;
  name: string;
  description: string;
  visualPrompt: string;
  imagePath?: string | null;
  thumbPath?: string | null;
  refImages: string[];
  voiceId?: string | null;
  locked: boolean;
  seed?: number | null;
  status: EntityStatus;
  activeVersionId?: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Shot {
  id: string;
  projectId: string;
  shotNumber: number;
  title: string;
  sceneDescription: string;
  dialogue: string;
  visualPrompt: string;
  videoPrompt: string;
  cameraNote: string;
  durationSec: number;
  characterIds: string[];
  imagePath?: string | null;
  thumbPath?: string | null;
  videoPath?: string | null;
  audioPath?: string | null;
  locked: boolean;
  stale: boolean;
  seed?: number | null;
  errorMessage?: string | null;
  status: EntityStatus;
  activeVersionId?: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface EntityVersion {
  id: string;
  projectId: string;
  entityType: EntityType;
  entityId: string;
  versionNumber: number;
  label?: string | null;
  snapshot: Record<string, unknown>;
  imagePath?: string | null;
  thumbPath?: string | null;
  videoPath?: string | null;
  audioPath?: string | null;
  jobId?: string | null;
  createdAt: string;
}

export type ProviderCapability = "text" | "image" | "video" | "tts";

export type JobKind = ProviderCapability | "render" | "export";

export type JobStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled";

export interface Job {
  id: string;
  projectId: string;
  entityType?: EntityType | null;
  entityId?: string | null;
  kind: JobKind;
  status: JobStatus;
  progress: number;
  message?: string | null;
  error?: string | null;
  preflight?: {
    provider: string;
    model: string;
    dryRun: boolean;
    estimatedCalls: number;
  } | null;
  input?: Record<string, unknown> | null;
  output?: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
  startedAt?: string | null;
  finishedAt?: string | null;
}

export type ChatRole = "user" | "assistant" | "system" | "tool";

export type ToolConfirmationStatus = "pending" | "approved" | "rejected";

export interface ToolConfirmation {
  id: string;
  projectId: string;
  messageId?: string | null;
  toolName: string;
  args: Record<string, unknown>;
  summary: string;
  status: ToolConfirmationStatus;
  result?: unknown;
  error?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface ChatMessage {
  id: string;
  projectId: string;
  role: ChatRole;
  content: string;
  toolCallId?: string | null;
  toolName?: string | null;
  confirmation?: ToolConfirmation | null;
  createdAt: string;
}

export interface ProviderConfig {
  capability: ProviderCapability;
  presetId: string;
  providerName: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  dryRun: boolean;
  extra?: Record<string, unknown>;
}

/**
 * Strictly independent provider configurations per capability.
 */
export interface ProviderSettings {
  text: ProviderConfig;
  image: ProviderConfig;
  video: ProviderConfig;
  tts: ProviderConfig;
}

export type WsEvent =
  | { type: "job:updated"; projectId: string; job: Job }
  | { type: "project:updated"; projectId: string; project: Project }
  | { type: "character:updated"; projectId: string; character: Character }
  | { type: "character:deleted"; projectId: string; characterId: string }
  | { type: "shot:updated"; projectId: string; shot: Shot }
  | { type: "shot:deleted"; projectId: string; shotId: string }
  | { type: "chat:message"; projectId: string; message: ChatMessage }
  | { type: "chat:delta"; projectId: string; messageId: string; delta: string; done?: boolean }
  | {
      type: "chat:status";
      projectId: string;
      phase: "thinking" | "tool" | "streaming" | "idle";
      toolName?: string;
      label?: string;
    }
  | { type: "chat:cleared"; projectId: string };
