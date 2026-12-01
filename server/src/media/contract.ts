import type {
  AspectRatio,
  Character,
  Project,
  ProviderConfig,
  Shot,
} from "@komaslate/shared";

export interface StoredAsset {
  /** Path relative to the media root directory (e.g. `proj_1/shots/shot_1.png`). */
  relativePath: string;
  /** Absolute filesystem path under the media root directory. */
  absolutePath: string;
  /** File size in bytes. */
  bytes: number;
  /** Detected or assigned MIME type. */
  mimeType: string;
}

export interface ProviderTestResult {
  ok: boolean;
  latencyMs: number;
  message: string;
  dryRun: boolean;
}

export type MediaProgressCallback = (progress: number, message?: string) => void;

export interface MediaStore {
  getRootDir(): string;
  resolvePath(relativePath: string): string;
  getPublicUrl(relativePath: string): string;
  saveBuffer(
    projectId: string,
    subdir: string,
    filename: string,
    data: Buffer | Uint8Array,
    mimeType?: string,
  ): Promise<StoredAsset>;
  copyFile(
    projectId: string,
    subdir: string,
    sourcePath: string,
    filename?: string,
  ): Promise<StoredAsset>;
  readBuffer(relativePath: string): Promise<Buffer>;
  exists(relativePath: string): Promise<boolean>;
  deleteAsset(relativePath: string): Promise<void>;
  deleteProjectAssets(projectId: string): Promise<void>;
  generateThumbnail(relativePath: string, width?: number): Promise<StoredAsset | null>;
  sweepOrphanMedia(referencedPaths: Set<string>): Promise<number>;
}

export interface TextGenerateRequest {
  systemPrompt?: string;
  prompt: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  signal?: AbortSignal;
}

export interface TextGenerateResult {
  text: string;
  model: string;
  dryRun: boolean;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
}

export interface TextAdapter {
  generateText(config: ProviderConfig, req: TextGenerateRequest): Promise<TextGenerateResult>;
  testConnection(config: ProviderConfig, signal?: AbortSignal): Promise<ProviderTestResult>;
}

export interface ImageGenerateRequest {
  projectId: string;
  subdir: string;
  filenameHint?: string;
  prompt: string;
  negativePrompt?: string;
  aspectRatio: AspectRatio;
  referenceImagePaths?: string[];
  gridLayout?: { rows: number; cols: number };
  seed?: number;
  signal?: AbortSignal;
  onProgress?: MediaProgressCallback;
}

export interface ImageGenerateResult {
  asset: StoredAsset;
  model: string;
  dryRun: boolean;
  revisedPrompt?: string;
}

export interface ImageAdapter {
  generateImage(config: ProviderConfig, req: ImageGenerateRequest): Promise<ImageGenerateResult>;
  testConnection(config: ProviderConfig, signal?: AbortSignal): Promise<ProviderTestResult>;
}

export interface VideoGenerateRequest {
  projectId: string;
  subdir: string;
  filenameHint?: string;
  prompt: string;
  aspectRatio: AspectRatio;
  durationSec?: number;
  firstFrameImagePath?: string;
  lastFrameImagePath?: string;
  signal?: AbortSignal;
  onProgress?: MediaProgressCallback;
}

export interface VideoGenerateResult {
  asset: StoredAsset;
  model: string;
  durationSec: number;
  dryRun: boolean;
}

export interface VideoAdapter {
  generateVideo(config: ProviderConfig, req: VideoGenerateRequest): Promise<VideoGenerateResult>;
  testConnection(config: ProviderConfig, signal?: AbortSignal): Promise<ProviderTestResult>;
}

export interface TtsGenerateRequest {
  projectId: string;
  subdir: string;
  filenameHint?: string;
  text: string;
  voiceId?: string;
  speed?: number;
  format?: "mp3" | "wav";
  signal?: AbortSignal;
  onProgress?: MediaProgressCallback;
}

export interface TtsGenerateResult {
  asset: StoredAsset;
  model: string;
  voiceId: string;
  durationSec?: number;
  dryRun: boolean;
}

export interface TtsAdapter {
  synthesizeSpeech(config: ProviderConfig, req: TtsGenerateRequest): Promise<TtsGenerateResult>;
  testConnection(config: ProviderConfig, signal?: AbortSignal): Promise<ProviderTestResult>;
}

export interface RoughCutShotInput {
  shotId: string;
  shotNumber: number;
  title: string;
  durationSec: number;
  videoPath?: string | null;
  imagePath?: string | null;
  audioPath?: string | null;
}

export interface RoughCutRequest {
  projectId: string;
  aspectRatio: AspectRatio;
  shots: RoughCutShotInput[];
  filename?: string;
  bgmPath?: string | null;
  subtitleSrt?: string | null;
  signal?: AbortSignal;
  onProgress?: MediaProgressCallback;
}

export interface RoughCutResult {
  asset: StoredAsset;
  durationSec: number;
  shotCount: number;
}

export interface SliceContactSheetRequest {
  sourcePath: string;
  rows: number;
  cols: number;
  count: number;
  aspectRatio: AspectRatio;
  insetPercent?: number;
  signal?: AbortSignal;
}

export interface FfmpegService {
  checkAvailable(): Promise<{ available: boolean; version?: string; error?: string }>;
  probeDuration(filePath: string): Promise<number>;
  composeRoughCut(req: RoughCutRequest): Promise<RoughCutResult>;
  sliceContactSheet(req: SliceContactSheetRequest): Promise<Buffer[]>;
}

export interface EditorialPackRequest {
  project: Project;
  characters: Character[];
  shots: Shot[];
  includeMedia?: boolean;
  roughCutPath?: string | null;
  signal?: AbortSignal;
  onProgress?: MediaProgressCallback;
}

export interface EditorialPackResult {
  asset: StoredAsset;
  filename: string;
  fileCount: number;
}

export interface EditorialPackService {
  buildEditorialPack(req: EditorialPackRequest): Promise<EditorialPackResult>;
}

/**
 * Frozen contract between server-media (adapters, storage, ffmpeg, fflate pack)
 * and server-core (routes, SQLite domain services, job runner, agent tools).
 */
export interface MediaFacade {
  store: MediaStore;
  text: TextAdapter;
  image: ImageAdapter;
  video: VideoAdapter;
  tts: TtsAdapter;
  ffmpeg: FfmpegService;
  editorialPack: EditorialPackService;
}
