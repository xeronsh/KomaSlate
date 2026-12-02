import Database from "better-sqlite3";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import {
  createDefaultProviderConfig,
  getPresetById,
  type AspectRatio,
  type Character,
  type ChatMessage,
  type ChatRole,
  type EntityStatus,
  type EntityType,
  type EntityVersion,
  type Job,
  type JobKind,
  type JobStatus,
  type Project,
  type ProviderCapability,
  type ProviderConfig,
  type ProviderSettings,
  type Shot,
  type ToolConfirmation,
} from "@komaslate/shared";

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadSchemaSql(): string {
  const candidates = [
    join(__dirname, "schema.sql"),
    resolve(__dirname, "../../src/db/schema.sql"),
    resolve(process.cwd(), "src/db/schema.sql"),
    resolve(process.cwd(), "server/src/db/schema.sql"),
  ];
  for (const p of candidates) {
    if (existsSync(p)) {
      return readFileSync(p, "utf8");
    }
  }
  throw new Error(`Could not locate schema.sql. Checked: ${candidates.join(", ")}`);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function newId(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

export function maskApiKey(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 8) {
    return `****${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function isMaskedApiKey(value: string): boolean {
  return value.includes("••••") || value.startsWith("****");
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export interface ProjectSummary extends Project {
  shotCount: number;
  characterCount: number;
  coverPath: string | null;
}

export interface CreateProjectInput {
  title: string;
  logline?: string;
  outline?: string | null;
  aspectRatio?: AspectRatio;
  stylePrompt?: string;
}

export interface UpdateProjectInput {
  title?: string;
  logline?: string;
  outline?: string | null;
  aspectRatio?: AspectRatio;
  stylePrompt?: string;
  roughCutPath?: string | null;
  status?: EntityStatus;
  activeVersionId?: string | null;
}

export interface CreateCharacterInput {
  projectId: string;
  name: string;
  description?: string;
  visualPrompt?: string;
  refImages?: string[];
  voiceId?: string | null;
  locked?: boolean;
  seed?: number | null;
  sortOrder?: number;
}

export interface UpdateCharacterInput {
  name?: string;
  description?: string;
  visualPrompt?: string;
  imagePath?: string | null;
  thumbPath?: string | null;
  refImages?: string[];
  voiceId?: string | null;
  locked?: boolean;
  seed?: number | null;
  status?: EntityStatus;
  activeVersionId?: string | null;
  sortOrder?: number;
}

export interface CreateShotInput {
  projectId: string;
  shotNumber?: number;
  title?: string;
  sceneDescription?: string;
  dialogue?: string;
  visualPrompt?: string;
  videoPrompt?: string;
  cameraNote?: string;
  durationSec?: number;
  characterIds?: string[];
  locked?: boolean;
  seed?: number | null;
  sortOrder?: number;
}

export interface UpdateShotInput {
  shotNumber?: number;
  title?: string;
  sceneDescription?: string;
  dialogue?: string;
  visualPrompt?: string;
  videoPrompt?: string;
  cameraNote?: string;
  durationSec?: number;
  characterIds?: string[];
  imagePath?: string | null;
  thumbPath?: string | null;
  videoPath?: string | null;
  audioPath?: string | null;
  locked?: boolean;
  stale?: boolean;
  seed?: number | null;
  errorMessage?: string | null;
  status?: EntityStatus;
  activeVersionId?: string | null;
  sortOrder?: number;
}

export interface CreateVersionInput {
  projectId: string;
  entityType: EntityType;
  entityId: string;
  label?: string | null;
  snapshot: Record<string, unknown>;
  imagePath?: string | null;
  thumbPath?: string | null;
  videoPath?: string | null;
  audioPath?: string | null;
  jobId?: string | null;
}

export interface CreateJobInput {
  id?: string;
  projectId: string;
  entityType?: EntityType | null;
  entityId?: string | null;
  kind: JobKind;
  status?: JobStatus;
  progress?: number;
  message?: string | null;
  preflight?: Job["preflight"];
  input?: Record<string, unknown> | null;
}

export interface UpdateJobInput {
  status?: JobStatus;
  progress?: number;
  message?: string | null;
  error?: string | null;
  output?: Record<string, unknown> | null;
  startedAt?: string | null;
  finishedAt?: string | null;
}

export interface CreateChatMessageInput {
  id?: string;
  projectId: string;
  role: ChatRole;
  content: string;
  toolCallId?: string | null;
  toolName?: string | null;
  confirmation?: ToolConfirmation | null;
}

const CAPABILITIES: ProviderCapability[] = ["text", "image", "video", "tts"];

export class KomaDb {
  readonly sqlite: Database.Database;

  constructor(dbPath: string) {
    if (dbPath !== ":memory:") {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    this.sqlite = new Database(dbPath);
    this.sqlite.pragma("journal_mode = WAL");
    this.sqlite.pragma("foreign_keys = ON");
    this.sqlite.pragma("busy_timeout = 5000");

    const schemaSql = loadSchemaSql();
    this.sqlite.exec(schemaSql);

    this.seedDefaultSettings();
    this.recoverInterruptedState();
  }

  close(): void {
    this.sqlite.close();
  }

  private seedDefaultSettings(): void {
    const insertStmt = this.sqlite.prepare(`
      INSERT OR IGNORE INTO settings (
        capability, preset_id, provider_name, base_url, api_key, model, dry_run, extra_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const envDefaultDryRun = process.env.KOMASLATE_DEFAULT_DRY_RUN;
    const now = nowIso();

    for (const cap of CAPABILITIES) {
      const defaults = createDefaultProviderConfig(cap);
      const upper = cap.toUpperCase();
      const envPreset = process.env[`KOMASLATE_${upper}_PRESET`];
      const preset = envPreset ? getPresetById(envPreset) : undefined;

      const presetId = preset?.id ?? defaults.presetId;
      const providerName = preset?.name ?? defaults.providerName;
      const baseUrl = process.env[`KOMASLATE_${upper}_BASE_URL`] || preset?.baseUrl || defaults.baseUrl;
      const model = process.env[`KOMASLATE_${upper}_MODEL`] || preset?.defaultModel || defaults.model;
      const apiKey =
        process.env[`KOMASLATE_${upper}_API_KEY`] ||
        (cap === "text" ? process.env.OPENAI_API_KEY : "") ||
        "";

      const envDryRun = process.env[`KOMASLATE_${upper}_DRY_RUN`];
      let dryRun = true;
      if (envDryRun !== undefined) {
        dryRun = envDryRun !== "false" && envDryRun !== "0";
      } else if (apiKey.trim().length > 0 && envDefaultDryRun !== "true") {
        dryRun = false;
      }

      insertStmt.run(
        cap,
        presetId,
        providerName,
        baseUrl,
        apiKey,
        model,
        dryRun ? 1 : 0,
        null,
        now,
      );
    }
  }

  recoverInterruptedState(): void {
    const now = nowIso();
    this.sqlite.transaction(() => {
      this.sqlite
        .prepare(
          `UPDATE jobs
           SET status = 'failed',
               error = 'Interrupted by server restart',
               finished_at = ?,
               updated_at = ?
           WHERE status IN ('queued', 'running')`,
        )
        .run(now, now);

      this.sqlite
        .prepare(
          `UPDATE projects
           SET status = CASE WHEN outline IS NOT NULL AND outline != '' THEN 'ready' ELSE 'draft' END,
               updated_at = ?
           WHERE status = 'generating'`,
        )
        .run(now);

      this.sqlite
        .prepare(
          `UPDATE characters
           SET status = CASE WHEN image_path IS NOT NULL THEN 'ready' ELSE 'draft' END,
               updated_at = ?
           WHERE status = 'generating'`,
        )
        .run(now);

      this.sqlite
        .prepare(
          `UPDATE shots
           SET status = CASE
                 WHEN image_path IS NOT NULL OR video_path IS NOT NULL OR audio_path IS NOT NULL THEN 'ready'
                 ELSE 'draft'
               END,
               updated_at = ?
           WHERE status = 'generating'`,
        )
        .run(now);
    })();
  }

  // ---- Settings ----

  private mapSettingRow(row: Record<string, unknown>, maskSecrets: boolean): ProviderConfig {
    const rawKey = String(row.api_key ?? "");
    return {
      capability: row.capability as ProviderCapability,
      presetId: String(row.preset_id),
      providerName: String(row.provider_name),
      baseUrl: String(row.base_url),
      apiKey: maskSecrets ? maskApiKey(rawKey) : rawKey,
      model: String(row.model),
      dryRun: Number(row.dry_run) === 1,
      extra: row.extra_json ? safeJsonParse<Record<string, unknown>>(String(row.extra_json), {}) : undefined,
    };
  }

  getCapabilityConfig(capability: ProviderCapability, maskSecrets = false): ProviderConfig {
    const row = this.sqlite
      .prepare(`SELECT * FROM settings WHERE capability = ?`)
      .get(capability) as Record<string, unknown> | undefined;
    if (!row) {
      return createDefaultProviderConfig(capability);
    }
    return this.mapSettingRow(row, maskSecrets);
  }

  getSettings(maskSecrets = false): ProviderSettings {
    return {
      text: this.getCapabilityConfig("text", maskSecrets),
      image: this.getCapabilityConfig("image", maskSecrets),
      video: this.getCapabilityConfig("video", maskSecrets),
      tts: this.getCapabilityConfig("tts", maskSecrets),
    };
  }

  updateCapabilityConfig(
    capability: ProviderCapability,
    patch: Partial<Omit<ProviderConfig, "capability">>,
  ): ProviderConfig {
    const current = this.getCapabilityConfig(capability, false);
    const preset = patch.presetId ? getPresetById(patch.presetId) : undefined;

    let nextApiKey = current.apiKey;
    if (patch.apiKey !== undefined) {
      if (patch.apiKey === "") {
        nextApiKey = "";
      } else if (!isMaskedApiKey(patch.apiKey)) {
        nextApiKey = patch.apiKey.trim();
      }
    }

    const next: ProviderConfig = {
      capability,
      presetId: patch.presetId ?? current.presetId,
      providerName: patch.providerName ?? preset?.name ?? current.providerName,
      baseUrl: patch.baseUrl ?? current.baseUrl,
      apiKey: nextApiKey,
      model: patch.model ?? current.model,
      dryRun: patch.dryRun ?? current.dryRun,
      extra: patch.extra !== undefined ? patch.extra : current.extra,
    };

    this.sqlite
      .prepare(
        `UPDATE settings
         SET preset_id = ?, provider_name = ?, base_url = ?, api_key = ?, model = ?, dry_run = ?, extra_json = ?, updated_at = ?
         WHERE capability = ?`,
      )
      .run(
        next.presetId,
        next.providerName,
        next.baseUrl,
        next.apiKey,
        next.model,
        next.dryRun ? 1 : 0,
        next.extra ? JSON.stringify(next.extra) : null,
        nowIso(),
        capability,
      );

    return this.getCapabilityConfig(capability, false);
  }

  updateSettings(patch: Partial<Record<ProviderCapability, Partial<Omit<ProviderConfig, "capability">>>>): ProviderSettings {
    this.sqlite.transaction(() => {
      for (const cap of CAPABILITIES) {
        const capPatch = patch[cap];
        if (capPatch) {
          this.updateCapabilityConfig(cap, capPatch);
        }
      }
    })();
    return this.getSettings(true);
  }

  // ---- Projects ----

  private mapProjectRow(row: Record<string, unknown>): Project {
    return {
      id: String(row.id),
      title: String(row.title),
      logline: String(row.logline ?? ""),
      outline: row.outline !== null && row.outline !== undefined ? String(row.outline) : null,
      aspectRatio: (row.aspect_ratio as AspectRatio) ?? "16:9",
      stylePrompt: String(row.style_prompt ?? ""),
      roughCutPath: row.rough_cut_path ? String(row.rough_cut_path) : null,
      status: (row.status as EntityStatus) ?? "draft",
      activeVersionId: row.active_version_id ? String(row.active_version_id) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  listProjects(): ProjectSummary[] {
    const rows = this.sqlite
      .prepare(
        `SELECT p.*,
                (SELECT COUNT(*) FROM shots s WHERE s.project_id = p.id) AS shot_count,
                (SELECT COUNT(*) FROM characters c WHERE c.project_id = p.id) AS character_count,
                (SELECT COALESCE(s.thumb_path, s.image_path) FROM shots s
                 WHERE s.project_id = p.id AND (s.thumb_path IS NOT NULL OR s.image_path IS NOT NULL)
                 ORDER BY s.sort_order ASC, s.shot_number ASC LIMIT 1) AS cover_path
         FROM projects p
         ORDER BY p.updated_at DESC`,
      )
      .all() as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      ...this.mapProjectRow(r),
      shotCount: Number(r.shot_count ?? 0),
      characterCount: Number(r.character_count ?? 0),
      coverPath: r.cover_path ? String(r.cover_path) : null,
    }));
  }

  getProject(id: string): Project | null {
    const row = this.sqlite.prepare(`SELECT * FROM projects WHERE id = ?`).get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapProjectRow(row) : null;
  }

  createProject(input: CreateProjectInput): Project {
    const id = newId("proj");
    const now = nowIso();
    this.sqlite
      .prepare(
        `INSERT INTO projects (
          id, title, logline, outline, aspect_ratio, style_prompt, rough_cut_path, status, active_version_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, NULL, 'draft', NULL, ?, ?)`,
      )
      .run(
        id,
        input.title.trim() || "未命名项目",
        input.logline ?? "",
        input.outline ?? null,
        input.aspectRatio ?? "16:9",
        input.stylePrompt ?? "",
        now,
        now,
      );
    return this.getProject(id)!;
  }

  updateProject(id: string, patch: UpdateProjectInput): Project | null {
    const existing = this.getProject(id);
    if (!existing) return null;
    const now = nowIso();
    this.sqlite
      .prepare(
        `UPDATE projects
         SET title = ?, logline = ?, outline = ?, aspect_ratio = ?, style_prompt = ?,
             rough_cut_path = ?, status = ?, active_version_id = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        patch.title !== undefined ? patch.title : existing.title,
        patch.logline !== undefined ? patch.logline : existing.logline,
        patch.outline !== undefined ? patch.outline : existing.outline ?? null,
        patch.aspectRatio !== undefined ? patch.aspectRatio : existing.aspectRatio,
        patch.stylePrompt !== undefined ? patch.stylePrompt : existing.stylePrompt,
        patch.roughCutPath !== undefined ? patch.roughCutPath : existing.roughCutPath ?? null,
        patch.status !== undefined ? patch.status : existing.status,
        patch.activeVersionId !== undefined ? patch.activeVersionId : existing.activeVersionId ?? null,
        now,
        id,
      );
    return this.getProject(id);
  }

  deleteProject(id: string): boolean {
    const res = this.sqlite.prepare(`DELETE FROM projects WHERE id = ?`).run(id);
    return res.changes > 0;
  }

  // ---- Characters ----

  private mapCharacterRow(row: Record<string, unknown>): Character {
    return {
      id: String(row.id),
      projectId: String(row.project_id),
      name: String(row.name),
      description: String(row.description ?? ""),
      visualPrompt: String(row.visual_prompt ?? ""),
      imagePath: row.image_path ? String(row.image_path) : null,
      thumbPath: row.thumb_path ? String(row.thumb_path) : null,
      refImages: safeJsonParse<string[]>(row.ref_images_json as string, []),
      voiceId: row.voice_id ? String(row.voice_id) : null,
      locked: Number(row.locked) === 1,
      seed: row.seed !== null && row.seed !== undefined ? Number(row.seed) : null,
      status: (row.status as EntityStatus) ?? "draft",
      activeVersionId: row.active_version_id ? String(row.active_version_id) : null,
      sortOrder: Number(row.sort_order ?? 0),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  listCharacters(projectId: string): Character[] {
    const rows = this.sqlite
      .prepare(`SELECT * FROM characters WHERE project_id = ? ORDER BY sort_order ASC, created_at ASC`)
      .all(projectId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapCharacterRow(r));
  }

  getCharacter(id: string): Character | null {
    const row = this.sqlite.prepare(`SELECT * FROM characters WHERE id = ?`).get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapCharacterRow(row) : null;
  }

  createCharacter(input: CreateCharacterInput): Character {
    const id = newId("char");
    const now = nowIso();
    const maxOrder = (
      this.sqlite
        .prepare(`SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM characters WHERE project_id = ?`)
        .get(input.projectId) as { max_order: number }
    ).max_order;

    this.sqlite
      .prepare(
        `INSERT INTO characters (
          id, project_id, name, description, visual_prompt, image_path, thumb_path,
          ref_images_json, voice_id, locked, seed, status, active_version_id, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, 'draft', NULL, ?, ?, ?)`,
      )
      .run(
        id,
        input.projectId,
        input.name.trim() || "未命名角色",
        input.description ?? "",
        input.visualPrompt ?? "",
        JSON.stringify(input.refImages ?? []),
        input.voiceId ?? null,
        input.locked ? 1 : 0,
        input.seed ?? null,
        input.sortOrder ?? maxOrder + 1,
        now,
        now,
      );
    return this.getCharacter(id)!;
  }

  updateCharacter(id: string, patch: UpdateCharacterInput): Character | null {
    const existing = this.getCharacter(id);
    if (!existing) return null;
    const now = nowIso();
    this.sqlite
      .prepare(
        `UPDATE characters
         SET name = ?, description = ?, visual_prompt = ?, image_path = ?, thumb_path = ?,
             ref_images_json = ?, voice_id = ?, locked = ?, seed = ?, status = ?,
             active_version_id = ?, sort_order = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        patch.name !== undefined ? patch.name : existing.name,
        patch.description !== undefined ? patch.description : existing.description,
        patch.visualPrompt !== undefined ? patch.visualPrompt : existing.visualPrompt,
        patch.imagePath !== undefined ? patch.imagePath : existing.imagePath ?? null,
        patch.thumbPath !== undefined ? patch.thumbPath : existing.thumbPath ?? null,
        JSON.stringify(patch.refImages !== undefined ? patch.refImages : existing.refImages),
        patch.voiceId !== undefined ? patch.voiceId : existing.voiceId ?? null,
        patch.locked !== undefined ? (patch.locked ? 1 : 0) : existing.locked ? 1 : 0,
        patch.seed !== undefined ? patch.seed : existing.seed ?? null,
        patch.status !== undefined ? patch.status : existing.status,
        patch.activeVersionId !== undefined ? patch.activeVersionId : existing.activeVersionId ?? null,
        patch.sortOrder !== undefined ? patch.sortOrder : existing.sortOrder,
        now,
        id,
      );
    return this.getCharacter(id);
  }

  deleteCharacter(id: string): boolean {
    const char = this.getCharacter(id);
    if (!char) return false;
    return this.sqlite.transaction(() => {
      const shots = this.listShots(char.projectId);
      const updateStmt = this.sqlite.prepare(
        `UPDATE shots SET character_ids_json = ?, updated_at = ? WHERE id = ?`,
      );
      const now = nowIso();
      for (const s of shots) {
        if (s.characterIds.includes(id)) {
          updateStmt.run(
            JSON.stringify(s.characterIds.filter((cid) => cid !== id)),
            now,
            s.id,
          );
        }
      }
      const res = this.sqlite.prepare(`DELETE FROM characters WHERE id = ?`).run(id);
      return res.changes > 0;
    })();
  }

  // ---- Shots ----

  private mapShotRow(row: Record<string, unknown>): Shot {
    return {
      id: String(row.id),
      projectId: String(row.project_id),
      shotNumber: Number(row.shot_number ?? 1),
      title: String(row.title ?? ""),
      sceneDescription: String(row.scene_description ?? ""),
      dialogue: String(row.dialogue ?? ""),
      visualPrompt: String(row.visual_prompt ?? ""),
      videoPrompt: String(row.video_prompt ?? ""),
      cameraNote: String(row.camera_note ?? ""),
      durationSec: Number(row.duration_sec ?? 3.0),
      characterIds: safeJsonParse<string[]>(row.character_ids_json as string, []),
      imagePath: row.image_path ? String(row.image_path) : null,
      thumbPath: row.thumb_path ? String(row.thumb_path) : null,
      videoPath: row.video_path ? String(row.video_path) : null,
      audioPath: row.audio_path ? String(row.audio_path) : null,
      locked: Number(row.locked) === 1,
      stale: Number(row.stale) === 1,
      seed: row.seed !== null && row.seed !== undefined ? Number(row.seed) : null,
      errorMessage: row.error_message ? String(row.error_message) : null,
      status: (row.status as EntityStatus) ?? "draft",
      activeVersionId: row.active_version_id ? String(row.active_version_id) : null,
      sortOrder: Number(row.sort_order ?? 0),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  listShots(projectId: string): Shot[] {
    const rows = this.sqlite
      .prepare(`SELECT * FROM shots WHERE project_id = ? ORDER BY sort_order ASC, shot_number ASC, created_at ASC`)
      .all(projectId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapShotRow(r));
  }

  getShot(id: string): Shot | null {
    const row = this.sqlite.prepare(`SELECT * FROM shots WHERE id = ?`).get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapShotRow(row) : null;
  }

  createShot(input: CreateShotInput): Shot {
    const id = newId("shot");
    const now = nowIso();
    const agg = this.sqlite
      .prepare(
        `SELECT COALESCE(MAX(sort_order), -1) AS max_order,
                COALESCE(MAX(shot_number), 0) AS max_num
         FROM shots WHERE project_id = ?`,
      )
      .get(input.projectId) as { max_order: number; max_num: number };

    const sortOrder = input.sortOrder ?? agg.max_order + 1;
    const shotNumber = input.shotNumber ?? agg.max_num + 1;

    this.sqlite
      .prepare(
        `INSERT INTO shots (
          id, project_id, shot_number, title, scene_description, dialogue, visual_prompt,
          video_prompt, camera_note, duration_sec, character_ids_json,
          image_path, thumb_path, video_path, audio_path,
          locked, stale, seed, error_message, status, active_version_id, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, 0, ?, NULL, 'draft', NULL, ?, ?, ?)`,
      )
      .run(
        id,
        input.projectId,
        shotNumber,
        input.title ?? `镜头 ${shotNumber}`,
        input.sceneDescription ?? "",
        input.dialogue ?? "",
        input.visualPrompt ?? "",
        input.videoPrompt ?? "",
        input.cameraNote ?? "",
        input.durationSec ?? 3.0,
        JSON.stringify(input.characterIds ?? []),
        input.locked ? 1 : 0,
        input.seed ?? null,
        sortOrder,
        now,
        now,
      );
    return this.getShot(id)!;
  }

  updateShot(id: string, patch: UpdateShotInput): Shot | null {
    const existing = this.getShot(id);
    if (!existing) return null;
    const now = nowIso();
    this.sqlite
      .prepare(
        `UPDATE shots
         SET shot_number = ?, title = ?, scene_description = ?, dialogue = ?, visual_prompt = ?,
             video_prompt = ?, camera_note = ?, duration_sec = ?, character_ids_json = ?,
             image_path = ?, thumb_path = ?, video_path = ?, audio_path = ?,
             locked = ?, stale = ?, seed = ?, error_message = ?, status = ?,
             active_version_id = ?, sort_order = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        patch.shotNumber !== undefined ? patch.shotNumber : existing.shotNumber,
        patch.title !== undefined ? patch.title : existing.title,
        patch.sceneDescription !== undefined ? patch.sceneDescription : existing.sceneDescription,
        patch.dialogue !== undefined ? patch.dialogue : existing.dialogue,
        patch.visualPrompt !== undefined ? patch.visualPrompt : existing.visualPrompt,
        patch.videoPrompt !== undefined ? patch.videoPrompt : existing.videoPrompt,
        patch.cameraNote !== undefined ? patch.cameraNote : existing.cameraNote,
        patch.durationSec !== undefined ? patch.durationSec : existing.durationSec,
        JSON.stringify(patch.characterIds !== undefined ? patch.characterIds : existing.characterIds),
        patch.imagePath !== undefined ? patch.imagePath : existing.imagePath ?? null,
        patch.thumbPath !== undefined ? patch.thumbPath : existing.thumbPath ?? null,
        patch.videoPath !== undefined ? patch.videoPath : existing.videoPath ?? null,
        patch.audioPath !== undefined ? patch.audioPath : existing.audioPath ?? null,
        patch.locked !== undefined ? (patch.locked ? 1 : 0) : existing.locked ? 1 : 0,
        patch.stale !== undefined ? (patch.stale ? 1 : 0) : existing.stale ? 1 : 0,
        patch.seed !== undefined ? patch.seed : existing.seed ?? null,
        patch.errorMessage !== undefined ? patch.errorMessage : existing.errorMessage ?? null,
        patch.status !== undefined ? patch.status : existing.status,
        patch.activeVersionId !== undefined ? patch.activeVersionId : existing.activeVersionId ?? null,
        patch.sortOrder !== undefined ? patch.sortOrder : existing.sortOrder,
        now,
        id,
      );
    return this.getShot(id);
  }

  deleteShot(id: string): boolean {
    const shot = this.getShot(id);
    if (!shot) return false;
    return this.sqlite.transaction(() => {
      const res = this.sqlite.prepare(`DELETE FROM shots WHERE id = ?`).run(id);
      if (res.changes > 0) {
        this.renumberShotsTx(shot.projectId);
      }
      return res.changes > 0;
    })();
  }

  private renumberShotsTx(projectId: string): Shot[] {
    const rows = this.sqlite
      .prepare(`SELECT * FROM shots WHERE project_id = ? ORDER BY sort_order ASC, shot_number ASC, created_at ASC`)
      .all(projectId) as Array<Record<string, unknown>>;
    const stmt = this.sqlite.prepare(`UPDATE shots SET sort_order = ?, shot_number = ?, updated_at = ? WHERE id = ?`);
    const now = nowIso();
    rows.forEach((r, idx) => {
      stmt.run(idx, idx + 1, now, String(r.id));
    });
    return this.listShots(projectId);
  }

  reorderShots(projectId: string, orderedIds: string[]): Shot[] {
    return this.sqlite.transaction(() => {
      const existing = this.listShots(projectId);
      const map = new Map(existing.map((s) => [s.id, s]));
      const seen = new Set<string>();
      const finalOrder: Shot[] = [];

      for (const id of orderedIds) {
        const s = map.get(id);
        if (s && !seen.has(id)) {
          seen.add(id);
          finalOrder.push(s);
        }
      }
      for (const s of existing) {
        if (!seen.has(s.id)) {
          finalOrder.push(s);
        }
      }

      const stmt = this.sqlite.prepare(
        `UPDATE shots SET sort_order = ?, shot_number = ?, updated_at = ? WHERE id = ? AND project_id = ?`,
      );
      const now = nowIso();
      finalOrder.forEach((s, idx) => {
        stmt.run(idx, idx + 1, now, s.id, projectId);
      });
      return this.listShots(projectId);
    })();
  }

  markDependentShotsStale(projectId: string, characterId: string): Shot[] {
    const shots = this.listShots(projectId);
    const updated: Shot[] = [];
    const now = nowIso();
    const stmt = this.sqlite.prepare(`UPDATE shots SET stale = 1, updated_at = ? WHERE id = ?`);
    this.sqlite.transaction(() => {
      for (const s of shots) {
        if (!s.locked && s.characterIds.includes(characterId) && (s.imagePath || s.videoPath)) {
          stmt.run(now, s.id);
          updated.push(this.getShot(s.id)!);
        }
      }
    })();
    return updated;
  }

  // ---- Versions ----

  private mapVersionRow(row: Record<string, unknown>): EntityVersion {
    return {
      id: String(row.id),
      projectId: String(row.project_id),
      entityType: row.entity_type as EntityType,
      entityId: String(row.entity_id),
      versionNumber: Number(row.version_number),
      label: row.label ? String(row.label) : null,
      snapshot: safeJsonParse<Record<string, unknown>>(row.snapshot_json as string, {}),
      imagePath: row.image_path ? String(row.image_path) : null,
      thumbPath: row.thumb_path ? String(row.thumb_path) : null,
      videoPath: row.video_path ? String(row.video_path) : null,
      audioPath: row.audio_path ? String(row.audio_path) : null,
      jobId: row.job_id ? String(row.job_id) : null,
      createdAt: String(row.created_at),
    };
  }

  listProjectVersions(projectId: string, entityType?: EntityType, entityId?: string): EntityVersion[] {
    if (entityType && entityId) {
      const rows = this.sqlite
        .prepare(
          `SELECT * FROM versions
           WHERE project_id = ? AND entity_type = ? AND entity_id = ?
           ORDER BY version_number DESC`,
        )
        .all(projectId, entityType, entityId) as Array<Record<string, unknown>>;
      return rows.map((r) => this.mapVersionRow(r));
    }
    const rows = this.sqlite
      .prepare(`SELECT * FROM versions WHERE project_id = ? ORDER BY created_at DESC, version_number DESC`)
      .all(projectId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapVersionRow(r));
  }

  getVersion(id: string): EntityVersion | null {
    const row = this.sqlite.prepare(`SELECT * FROM versions WHERE id = ?`).get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapVersionRow(row) : null;
  }

  createVersion(input: CreateVersionInput): EntityVersion {
    const id = newId("ver");
    const now = nowIso();
    return this.sqlite.transaction(() => {
      const agg = this.sqlite
        .prepare(
          `SELECT COALESCE(MAX(version_number), 0) AS max_ver
           FROM versions WHERE entity_type = ? AND entity_id = ?`,
        )
        .get(input.entityType, input.entityId) as { max_ver: number };
      const versionNumber = agg.max_ver + 1;

      this.sqlite
        .prepare(
          `INSERT INTO versions (
            id, project_id, entity_type, entity_id, version_number, label, snapshot_json,
            image_path, thumb_path, video_path, audio_path, job_id, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          input.projectId,
          input.entityType,
          input.entityId,
          versionNumber,
          input.label ?? null,
          JSON.stringify(input.snapshot),
          input.imagePath ?? null,
          input.thumbPath ?? null,
          input.videoPath ?? null,
          input.audioPath ?? null,
          input.jobId ?? null,
          now,
        );

      return this.getVersion(id)!;
    })();
  }

  restoreVersion(versionId: string): {
    version: EntityVersion;
    project?: Project;
    character?: Character;
    shot?: Shot;
    staleShots?: Shot[];
  } | null {
    const version = this.getVersion(versionId);
    if (!version) return null;

    return this.sqlite.transaction(() => {
      const snap = version.snapshot ?? {};
      if (version.entityType === "shot") {
        const existing = this.getShot(version.entityId);
        if (!existing) return null;

        const nextImagePath =
          version.imagePath !== undefined ? version.imagePath : (snap.imagePath as string | null | undefined) ?? existing.imagePath;
        const nextThumbPath =
          version.thumbPath !== undefined ? version.thumbPath : (snap.thumbPath as string | null | undefined) ?? existing.thumbPath;
        const nextVideoPath =
          version.videoPath !== undefined ? version.videoPath : (snap.videoPath as string | null | undefined) ?? existing.videoPath;
        const nextAudioPath =
          version.audioPath !== undefined ? version.audioPath : (snap.audioPath as string | null | undefined) ?? existing.audioPath;

        const shot = this.updateShot(existing.id, {
          title: typeof snap.title === "string" ? snap.title : existing.title,
          sceneDescription: typeof snap.sceneDescription === "string" ? snap.sceneDescription : existing.sceneDescription,
          dialogue: typeof snap.dialogue === "string" ? snap.dialogue : existing.dialogue,
          visualPrompt: typeof snap.visualPrompt === "string" ? snap.visualPrompt : existing.visualPrompt,
          videoPrompt: typeof snap.videoPrompt === "string" ? snap.videoPrompt : existing.videoPrompt,
          cameraNote: typeof snap.cameraNote === "string" ? snap.cameraNote : existing.cameraNote,
          durationSec: typeof snap.durationSec === "number" ? snap.durationSec : existing.durationSec,
          characterIds: Array.isArray(snap.characterIds) ? (snap.characterIds as string[]) : existing.characterIds,
          seed: typeof snap.seed === "number" || snap.seed === null ? (snap.seed as number | null) : existing.seed,
          imagePath: nextImagePath,
          thumbPath: nextThumbPath,
          videoPath: nextVideoPath,
          audioPath: nextAudioPath,
          stale: false,
          errorMessage: null,
          status: nextImagePath || nextVideoPath || nextAudioPath ? "ready" : "draft",
          activeVersionId: version.id,
        })!;

        return { version, shot };
      }

      if (version.entityType === "character") {
        const existing = this.getCharacter(version.entityId);
        if (!existing) return null;

        const nextImagePath =
          version.imagePath !== undefined ? version.imagePath : (snap.imagePath as string | null | undefined) ?? existing.imagePath;
        const nextThumbPath =
          version.thumbPath !== undefined ? version.thumbPath : (snap.thumbPath as string | null | undefined) ?? existing.thumbPath;

        const character = this.updateCharacter(existing.id, {
          name: typeof snap.name === "string" ? snap.name : existing.name,
          description: typeof snap.description === "string" ? snap.description : existing.description,
          visualPrompt: typeof snap.visualPrompt === "string" ? snap.visualPrompt : existing.visualPrompt,
          refImages: Array.isArray(snap.refImages) ? (snap.refImages as string[]) : existing.refImages,
          voiceId: typeof snap.voiceId === "string" || snap.voiceId === null ? (snap.voiceId as string | null) : existing.voiceId,
          seed: typeof snap.seed === "number" || snap.seed === null ? (snap.seed as number | null) : existing.seed,
          imagePath: nextImagePath,
          thumbPath: nextThumbPath,
          status: nextImagePath ? "ready" : "draft",
          activeVersionId: version.id,
        })!;

        const staleShots = this.markDependentShotsStale(existing.projectId, existing.id);
        return { version, character, staleShots };
      }

      if (version.entityType === "project") {
        const existing = this.getProject(version.entityId);
        if (!existing) return null;
        const project = this.updateProject(existing.id, {
          title: typeof snap.title === "string" ? snap.title : existing.title,
          logline: typeof snap.logline === "string" ? snap.logline : existing.logline,
          outline: typeof snap.outline === "string" || snap.outline === null ? (snap.outline as string | null) : existing.outline,
          aspectRatio: typeof snap.aspectRatio === "string" ? (snap.aspectRatio as AspectRatio) : existing.aspectRatio,
          stylePrompt: typeof snap.stylePrompt === "string" ? snap.stylePrompt : existing.stylePrompt,
          roughCutPath:
            typeof snap.roughCutPath === "string" || snap.roughCutPath === null
              ? (snap.roughCutPath as string | null)
              : existing.roughCutPath,
          activeVersionId: version.id,
        })!;
        return { version, project };
      }

      return null;
    })();
  }

  // ---- Chat Messages & Confirmations ----

  private mapChatRow(row: Record<string, unknown>): ChatMessage {
    return {
      id: String(row.id),
      projectId: String(row.project_id),
      role: row.role as ChatRole,
      content: String(row.content),
      toolCallId: row.tool_call_id ? String(row.tool_call_id) : null,
      toolName: row.tool_name ? String(row.tool_name) : null,
      confirmation: row.confirmation_json
        ? safeJsonParse<ToolConfirmation | null>(String(row.confirmation_json), null)
        : null,
      createdAt: String(row.created_at),
    };
  }

  listChatMessages(projectId: string): ChatMessage[] {
    const rows = this.sqlite
      .prepare(`SELECT * FROM chat_messages WHERE project_id = ? ORDER BY created_at ASC, rowid ASC`)
      .all(projectId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapChatRow(r));
  }

  addChatMessage(input: CreateChatMessageInput): ChatMessage {
    const id = input.id ?? newId("msg");
    const now = nowIso();
    const confirmationId = input.confirmation?.id ?? null;
    this.sqlite
      .prepare(
        `INSERT INTO chat_messages (
          id, project_id, role, content, tool_call_id, tool_name, confirmation_id, confirmation_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.projectId,
        input.role,
        input.content,
        input.toolCallId ?? null,
        input.toolName ?? null,
        confirmationId,
        input.confirmation ? JSON.stringify(input.confirmation) : null,
        now,
      );
    const row = this.sqlite.prepare(`SELECT * FROM chat_messages WHERE id = ?`).get(id) as Record<string, unknown>;
    return this.mapChatRow(row);
  }

  updateChatMessage(id: string, patch: { content?: string; confirmation?: ToolConfirmation | null }): ChatMessage | null {
    const row = this.sqlite.prepare(`SELECT * FROM chat_messages WHERE id = ?`).get(id) as
      | Record<string, unknown>
      | undefined;
    if (!row) return null;
    const existing = this.mapChatRow(row);
    const nextContent = patch.content !== undefined ? patch.content : existing.content;
    const nextConf = patch.confirmation !== undefined ? patch.confirmation : existing.confirmation ?? null;
    this.sqlite
      .prepare(
        `UPDATE chat_messages
         SET content = ?, confirmation_id = ?, confirmation_json = ?
         WHERE id = ?`,
      )
      .run(
        nextContent,
        nextConf?.id ?? null,
        nextConf ? JSON.stringify(nextConf) : null,
        id,
      );
    const updated = this.sqlite.prepare(`SELECT * FROM chat_messages WHERE id = ?`).get(id) as Record<string, unknown>;
    return this.mapChatRow(updated);
  }

  getChatMessageByConfirmationId(confirmationId: string): ChatMessage | null {
    const row = this.sqlite
      .prepare(`SELECT * FROM chat_messages WHERE confirmation_id = ?`)
      .get(confirmationId) as Record<string, unknown> | undefined;
    return row ? this.mapChatRow(row) : null;
  }

  clearChatMessages(projectId: string): number {
    const info = this.sqlite
      .prepare(`DELETE FROM chat_messages WHERE project_id = ?`)
      .run(projectId);
    return info.changes;
  }

  failStaleJobs(): number {
    const now = nowIso();
    const info = this.sqlite
      .prepare(
        `UPDATE jobs
         SET status = 'failed',
             error = '服务重启中断',
             message = '服务重启中断',
             finished_at = ?,
             updated_at = ?
         WHERE status IN ('queued', 'running')`,
      )
      .run(now, now);

    this.sqlite
      .prepare(`UPDATE projects SET status = 'draft', updated_at = ? WHERE status = 'generating'`)
      .run(now);
    this.sqlite
      .prepare(
        `UPDATE characters
         SET status = CASE WHEN image_path IS NOT NULL THEN 'ready' ELSE 'draft' END,
             updated_at = ?
         WHERE status = 'generating'`,
      )
      .run(now);
    this.sqlite
      .prepare(
        `UPDATE shots
         SET status = CASE WHEN image_path IS NOT NULL OR video_path IS NOT NULL THEN 'ready' ELSE 'draft' END,
             updated_at = ?
         WHERE status = 'generating'`,
      )
      .run(now);

    return info.changes;
  }

  // ---- Jobs ----

  private mapJobRow(row: Record<string, unknown>): Job {
    return {
      id: String(row.id),
      projectId: String(row.project_id),
      entityType: row.entity_type ? (row.entity_type as EntityType) : null,
      entityId: row.entity_id ? String(row.entity_id) : null,
      kind: row.kind as JobKind,
      status: row.status as JobStatus,
      progress: Number(row.progress ?? 0),
      message: row.message ? String(row.message) : null,
      error: row.error ? String(row.error) : null,
      preflight: row.preflight_json ? safeJsonParse<Job["preflight"]>(String(row.preflight_json), null) : null,
      input: row.input_json ? safeJsonParse<Record<string, unknown> | null>(String(row.input_json), null) : null,
      output: row.output_json ? safeJsonParse<Record<string, unknown> | null>(String(row.output_json), null) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      startedAt: row.started_at ? String(row.started_at) : null,
      finishedAt: row.finished_at ? String(row.finished_at) : null,
    };
  }

  listProjectJobs(projectId: string, limit = 50): Job[] {
    const rows = this.sqlite
      .prepare(`SELECT * FROM jobs WHERE project_id = ? ORDER BY created_at DESC LIMIT ?`)
      .all(projectId, limit) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapJobRow(r));
  }

  getJob(id: string): Job | null {
    const row = this.sqlite.prepare(`SELECT * FROM jobs WHERE id = ?`).get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapJobRow(row) : null;
  }

  createJob(input: CreateJobInput): Job {
    const id = input.id ?? newId("job");
    const now = nowIso();
    this.sqlite
      .prepare(
        `INSERT INTO jobs (
          id, project_id, entity_type, entity_id, kind, status, progress, message, error,
          preflight_json, input_json, output_json, created_at, updated_at, started_at, finished_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, NULL, ?, ?, NULL, NULL)`,
      )
      .run(
        id,
        input.projectId,
        input.entityType ?? null,
        input.entityId ?? null,
        input.kind,
        input.status ?? "queued",
        input.progress ?? 0,
        input.message ?? null,
        input.preflight ? JSON.stringify(input.preflight) : null,
        input.input ? JSON.stringify(input.input) : null,
        now,
        now,
      );
    return this.getJob(id)!;
  }

  updateJob(id: string, patch: UpdateJobInput): Job | null {
    const existing = this.getJob(id);
    if (!existing) return null;
    const now = nowIso();
    this.sqlite
      .prepare(
        `UPDATE jobs
         SET status = ?, progress = ?, message = ?, error = ?, output_json = ?,
             started_at = ?, finished_at = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        patch.status !== undefined ? patch.status : existing.status,
        patch.progress !== undefined ? patch.progress : existing.progress,
        patch.message !== undefined ? patch.message : existing.message ?? null,
        patch.error !== undefined ? patch.error : existing.error ?? null,
        patch.output !== undefined
          ? patch.output
            ? JSON.stringify(patch.output)
            : null
          : existing.output
            ? JSON.stringify(existing.output)
            : null,
        patch.startedAt !== undefined ? patch.startedAt : existing.startedAt ?? null,
        patch.finishedAt !== undefined ? patch.finishedAt : existing.finishedAt ?? null,
        now,
        id,
      );
    return this.getJob(id);
  }

  // ---- Media GC Reference Set ----

  getAllReferencedMediaPaths(): Set<string> {
    const paths = new Set<string>();
    const add = (p: unknown) => {
      if (typeof p === "string" && p.trim()) {
        paths.add(p.trim());
      }
    };

    const projectRows = this.sqlite
      .prepare(`SELECT rough_cut_path FROM projects WHERE rough_cut_path IS NOT NULL`)
      .all() as Array<{ rough_cut_path: string }>;
    for (const r of projectRows) add(r.rough_cut_path);

    const charRows = this.sqlite
      .prepare(`SELECT image_path, thumb_path, ref_images_json FROM characters`)
      .all() as Array<{ image_path: string | null; thumb_path: string | null; ref_images_json: string }>;
    for (const r of charRows) {
      add(r.image_path);
      add(r.thumb_path);
      for (const ref of safeJsonParse<string[]>(r.ref_images_json, [])) {
        add(ref);
      }
    }

    const shotRows = this.sqlite
      .prepare(`SELECT image_path, thumb_path, video_path, audio_path FROM shots`)
      .all() as Array<{
      image_path: string | null;
      thumb_path: string | null;
      video_path: string | null;
      audio_path: string | null;
    }>;
    for (const r of shotRows) {
      add(r.image_path);
      add(r.thumb_path);
      add(r.video_path);
      add(r.audio_path);
    }

    const verRows = this.sqlite
      .prepare(`SELECT image_path, thumb_path, video_path, audio_path FROM versions`)
      .all() as Array<{
      image_path: string | null;
      thumb_path: string | null;
      video_path: string | null;
      audio_path: string | null;
    }>;
    for (const r of verRows) {
      add(r.image_path);
      add(r.thumb_path);
      add(r.video_path);
      add(r.audio_path);
    }

    return paths;
  }
}
