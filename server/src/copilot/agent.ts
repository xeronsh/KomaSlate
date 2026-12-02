import { Agent, type AgentMessage, type AgentTool, type StreamFn } from "@earendil-works/pi-agent-core";
import {
  createAssistantMessageEventStream,
  type AssistantMessage,
  type AssistantMessageEventStream,
  type Message,
  type Model,
  type TextContent,
  type ToolCall,
} from "@earendil-works/pi-ai";
import { streamSimple as streamAnthropic } from "@earendil-works/pi-ai/api/anthropic-messages";
import { streamSimple as streamGoogle } from "@earendil-works/pi-ai/api/google-generative-ai";
import { streamSimple as streamOpenAi } from "@earendil-works/pi-ai/api/openai-completions";
import { streamSimple as streamOpenAiResponses } from "@earendil-works/pi-ai/api/openai-responses";
import {
  getPresetById,
  type Character,
  type ChatMessage,
  type ProviderConfig,
  type Shot,
  type ToolConfirmation,
} from "@komaslate/shared";
import { newId, nowIso, type KomaDb } from "../db/index.js";
import type { ContactSheetLayout, StudioActions } from "../jobs/actions.js";
import type { WsHub } from "../ws.js";

const MAX_HISTORY_MESSAGES = 24;

export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}

function zeroUsage() {
  return {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    totalTokens: 0,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
  };
}

function withProviderTemperature(baseStreamFn: StreamFn, config: ProviderConfig): StreamFn {
  const temp = config.extra?.temperature;
  if (typeof temp !== "number" || !Number.isFinite(temp)) {
    return baseStreamFn;
  }
  const clamped = Math.max(0, Math.min(2, temp));
  return (model, context, options) =>
    baseStreamFn(model, context, {
      ...options,
      temperature: clamped,
    });
}

function buildModelFromConfig(config: ProviderConfig): { model: Model<any>; streamFn: StreamFn } {
  const preset = getPresetById(config.presetId);
  const protocol = preset?.protocol ?? "openai-compatible";
  const maxTokens =
    typeof config.extra?.maxTokens === "number" && Number.isFinite(config.extra.maxTokens)
      ? Math.max(256, Math.round(config.extra.maxTokens))
      : 4096;

  if (protocol === "anthropic") {
    const model: Model<"anthropic-messages"> = {
      id: config.model,
      name: config.model,
      api: "anthropic-messages",
      provider: "anthropic",
      baseUrl: config.baseUrl,
      reasoning: false,
      input: ["text"],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 200000,
      maxTokens,
    };
    return {
      model,
      streamFn: withProviderTemperature(streamAnthropic as unknown as StreamFn, config),
    };
  }

  if (protocol === "gemini") {
    const model: Model<"google-generative-ai"> = {
      id: config.model,
      name: config.model,
      api: "google-generative-ai",
      provider: "google",
      baseUrl: config.baseUrl,
      reasoning: false,
      input: ["text"],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 200000,
      maxTokens,
    };
    return {
      model,
      streamFn: withProviderTemperature(streamGoogle as unknown as StreamFn, config),
    };
  }

  if (config.extra?.wireApi === "openai-responses") {
    const model: Model<"openai-responses"> = {
      id: config.model,
      name: config.model,
      api: "openai-responses",
      provider: preset?.id ?? "openai",
      baseUrl: config.baseUrl,
      reasoning: false,
      input: ["text"],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 128000,
      maxTokens,
    };
    return {
      model,
      streamFn: withProviderTemperature(streamOpenAiResponses as unknown as StreamFn, config),
    };
  }

  const model: Model<"openai-completions"> = {
    id: config.model,
    name: config.model,
    api: "openai-completions",
    provider: preset?.id ?? "openai",
    baseUrl: config.baseUrl,
    reasoning: false,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 128000,
    maxTokens,
  };
  return {
    model,
    streamFn: withProviderTemperature(streamOpenAi as unknown as StreamFn, config),
  };
}

function createDryRunStreamFn(projectId: string, db: KomaDb): StreamFn {
  return (model, context) => {
    const stream = createAssistantMessageEventStream();

    queueMicrotask(() => {
      const lastMsg = context.messages[context.messages.length - 1];
      const userMessages = context.messages.filter((m) => m.role === "user");
      const lastUser = userMessages[userMessages.length - 1];
      const userText =
        typeof lastUser?.content === "string"
          ? lastUser.content
          : Array.isArray(lastUser?.content)
            ? lastUser.content
                .filter((b): b is TextContent => b.type === "text")
                .map((b) => b.text)
                .join(" ")
            : "";

      const project = db.getProject(projectId);
      const shots = db.listShots(projectId);
      const characters = db.listCharacters(projectId);

      if (lastMsg?.role === "toolResult") {
        const resultText = lastMsg.content
          .filter((b): b is TextContent => b.type === "text")
          .map((b) => b.text)
          .join("\n");
        const reply = `[模拟助手] 已查询项目状态：\n${resultText.slice(0, 600)}\n\n如需调整分镜提示词、锁镜、重绘首帧、合成配音或生成视频，请直接告诉我镜头编号（如 S01）。`;
        emitTextResponse(stream, model, reply);
        return;
      }

      const lower = userText.toLowerCase();
      const shotMatch = userText.match(/(?:s0*|镜头\s*|第\s*)(\d+)/i);
      const shotIdx = shotMatch ? Number(shotMatch[1]) - 1 : 0;
      const targetShot = shots[shotIdx] ?? shots[0];

      if (
        (lower.includes("重绘") || lower.includes("首帧") || lower.includes("keyframe")) &&
        targetShot
      ) {
        emitToolCallResponse(stream, model, {
          type: "toolCall",
          id: newId("tc"),
          name: "regenerate_shot_keyframe",
          arguments: { shotId: targetShot.id, note: userText },
        });
        return;
      }

      if ((lower.includes("配音") || lower.includes("tts")) && targetShot) {
        emitToolCallResponse(stream, model, {
          type: "toolCall",
          id: newId("tc"),
          name: "generate_shot_tts",
          arguments: { shotId: targetShot.id },
        });
        return;
      }

      if ((lower.includes("视频") || lower.includes("video")) && targetShot) {
        emitToolCallResponse(stream, model, {
          type: "toolCall",
          id: newId("tc"),
          name: "regenerate_shot_video",
          arguments: { shotId: targetShot.id, note: userText },
        });
        return;
      }

      if (
        (lower.includes("提示词") || lower.includes("prompt") || lower.includes("改") || lower.includes("台词")) &&
        targetShot
      ) {
        emitToolCallResponse(stream, model, {
          type: "toolCall",
          id: newId("tc"),
          name: "update_shot_prompt",
          arguments: {
            shotId: targetShot.id,
            visualPrompt: `${targetShot.visualPrompt || targetShot.sceneDescription}（根据建议优化：${userText.slice(0, 60)}）`,
          },
        });
        return;
      }

      if (lower.includes("策划") || lower.includes("生成分镜") || lower.includes("plan")) {
        emitToolCallResponse(stream, model, {
          type: "toolCall",
          id: newId("tc"),
          name: "generate_project_plan",
          arguments: { prompt: userText },
        });
        return;
      }

      if (
        lower.includes("查看") ||
        lower.includes("列出") ||
        lower.includes("多少") ||
        lower.includes("status") ||
        lower.includes("list")
      ) {
        emitToolCallResponse(stream, model, {
          type: "toolCall",
          id: newId("tc"),
          name: "inspect_project",
          arguments: {},
        });
        return;
      }

      const summary = `[模拟助手] 当前项目「${project?.title ?? projectId}」共有 ${characters.length} 位角色、${shots.length} 个镜头（画幅 ${project?.aspectRatio ?? "16:9"}）。\n我可以帮你：\n1. 查看角色圣经与全部分镜详情\n2. 修改指定镜头提示词、新增分镜或切换锁镜状态\n3. 发起重绘首帧 / 合成配音 / 联络表生图 / 多镜直出视频（均需你点击确认后执行）。`;
      emitTextResponse(stream, model, summary);
    });

    return stream;
  };
}

function emitTextResponse(stream: AssistantMessageEventStream, model: Model<any>, text: string): void {
  const msg: AssistantMessage = {
    role: "assistant",
    content: [{ type: "text", text }],
    api: model.api,
    provider: model.provider,
    model: model.id,
    usage: zeroUsage(),
    stopReason: "stop",
    timestamp: Date.now(),
  };

  stream.push({ type: "start", partial: { ...msg, content: [], stopReason: "pending" } });
  stream.push({ type: "text_start", contentIndex: 0, partial: { ...msg, content: [{ type: "text", text: "" }], stopReason: "pending" } });
  stream.push({ type: "text_delta", contentIndex: 0, delta: text, partial: { ...msg, stopReason: "pending" } });
  stream.push({ type: "text_end", contentIndex: 0, content: text, partial: { ...msg, stopReason: "pending" } });
  stream.push({ type: "done", reason: "stop", message: msg });
  stream.end(msg);
}

function emitToolCallResponse(
  stream: AssistantMessageEventStream,
  model: Model<any>,
  toolCall: ToolCall,
): void {
  const msg: AssistantMessage = {
    role: "assistant",
    content: [toolCall],
    api: model.api,
    provider: model.provider,
    model: model.id,
    usage: zeroUsage(),
    stopReason: "toolUse",
    timestamp: Date.now(),
  };

  stream.push({ type: "start", partial: { ...msg, content: [], stopReason: "pending" } });
  stream.push({ type: "toolcall_start", contentIndex: 0, partial: msg });
  stream.push({ type: "toolcall_end", contentIndex: 0, toolCall, partial: msg });
  stream.push({ type: "done", reason: "toolUse", message: msg });
  stream.end(msg);
}

function formatShotLabel(shot: Shot | null | undefined, fallbackId?: unknown): string {
  if (!shot) return String(fallbackId ?? "未指定镜头");
  return `S${String(shot.shotNumber).padStart(2, "0")} (${shot.title || shot.id})`;
}

export class CopilotService {
  private readonly activeRuns = new Map<string, { agent: Agent; aborted: boolean }>();

  constructor(
    private readonly db: KomaDb,
    private readonly actions: StudioActions,
    private readonly wsHub: WsHub,
  ) {}

  private broadcastStatus(
    projectId: string,
    phase: "thinking" | "tool" | "streaming" | "idle",
    extra?: { toolName?: string; label?: string },
  ): void {
    this.wsHub.broadcast(projectId, {
      type: "chat:status",
      projectId,
      phase,
      ...(extra?.toolName ? { toolName: extra.toolName } : {}),
      ...(extra?.label ? { label: extra.label } : {}),
    });
  }

  private persistAndBroadcastMessage(input: Parameters<KomaDb["addChatMessage"]>[0]): ChatMessage {
    const saved = this.db.addChatMessage(input);
    this.wsHub.broadcast(input.projectId, {
      type: "chat:message",
      projectId: input.projectId,
      message: saved,
    });
    return saved;
  }

  private resolveShot(projectId: string, args: Record<string, unknown>): Shot | null {
    const rawId = typeof args.shotId === "string" ? args.shotId.trim() : "";
    if (rawId) {
      const found = this.db.getShot(rawId);
      if (found && found.projectId === projectId) return found;
    }
    const rawNum =
      typeof args.shotNumber === "number"
        ? args.shotNumber
        : typeof args.shotNumber === "string" && /^\d+$/.test(args.shotNumber.trim())
          ? Number.parseInt(args.shotNumber.trim(), 10)
          : null;
    if (rawNum !== null && Number.isFinite(rawNum)) {
      return this.db.listShots(projectId).find((s) => s.shotNumber === rawNum) ?? null;
    }
    return null;
  }

  private resolveCharacter(projectId: string, args: Record<string, unknown>): Character | null {
    const rawId = typeof args.characterId === "string" ? args.characterId.trim() : "";
    if (rawId) {
      const found = this.db.getCharacter(rawId);
      if (found && found.projectId === projectId) return found;
    }
    const rawName = typeof args.name === "string" ? args.name.trim() : "";
    if (rawName) {
      return (
        this.db.listCharacters(projectId).find((c) => c.name.trim() === rawName) ?? null
      );
    }
    return null;
  }

  abort(projectId: string): boolean {
    const active = this.activeRuns.get(projectId);
    if (!active) return false;
    active.aborted = true;
    active.agent.abort();
    this.broadcastStatus(projectId, "idle");
    return true;
  }

  clearHistory(projectId: string): number {
    this.abort(projectId);
    const deleted = this.db.clearChatMessages(projectId);
    this.wsHub.broadcast(projectId, {
      type: "chat:cleared",
      projectId,
    });
    return deleted;
  }

  private createTools(projectId: string, createdMessages: ChatMessage[]): AgentTool<any>[] {
    const inspectProjectTool: AgentTool<any> = {
      name: "inspect_project",
      label: "查看项目概览",
      description: "Read current project metadata, stylePrompt, character count, and shot count.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
      execute: async () => {
        const project = this.db.getProject(projectId);
        const characters = this.db.listCharacters(projectId);
        const shots = this.db.listShots(projectId);
        const payload = {
          project: project
            ? {
                id: project.id,
                title: project.title,
                aspectRatio: project.aspectRatio,
                stylePrompt: project.stylePrompt,
                status: project.status,
              }
            : null,
          characterCount: characters.length,
          shotCount: shots.length,
          lockedShots: shots.filter((s) => s.locked).length,
        };
        return {
          content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
          details: payload,
        };
      },
    };

    const listShotsTool: AgentTool<any> = {
      name: "list_shots",
      label: "列出分镜列表",
      description: "List all shots in the current project with shotNumber, title, dialogue, prompts, and lock state.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
      execute: async () => {
        const shots = this.db.listShots(projectId).map((s) => ({
          id: s.id,
          shotNumber: s.shotNumber,
          title: s.title,
          sceneDescription: s.sceneDescription,
          dialogue: s.dialogue,
          visualPrompt: s.visualPrompt,
          videoPrompt: s.videoPrompt,
          cameraNote: s.cameraNote,
          durationSec: s.durationSec,
          locked: s.locked,
          stale: s.stale,
          hasImage: Boolean(s.imagePath),
          hasVideo: Boolean(s.videoPath),
          hasAudio: Boolean(s.audioPath),
        }));
        return {
          content: [{ type: "text", text: JSON.stringify(shots, null, 2) }],
          details: { count: shots.length },
        };
      },
    };

    const listCharactersTool: AgentTool<any> = {
      name: "list_characters",
      label: "列出角色圣经",
      description: "List all characters in the current project.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
      execute: async () => {
        const characters = this.db.listCharacters(projectId).map((c) => ({
          id: c.id,
          name: c.name,
          description: c.description,
          visualPrompt: c.visualPrompt,
          voiceId: c.voiceId,
          locked: c.locked,
          hasPortrait: Boolean(c.imagePath),
        }));
        return {
          content: [{ type: "text", text: JSON.stringify(characters, null, 2) }],
          details: { count: characters.length },
        };
      },
    };

    const createConfirmationTool = (
      name: string,
      label: string,
      description: string,
      parameters: Record<string, unknown>,
      summarize: (params: Record<string, unknown>) => string,
    ): AgentTool<any> => ({
      name,
      label,
      description: `${description} Requires explicit user confirmation before executing.`,
      parameters,
      execute: async (toolCallId, params: Record<string, unknown>) => {
        const summary = summarize(params);
        const confirmationId = newId("conf");
        const confirmation: ToolConfirmation = {
          id: confirmationId,
          projectId,
          toolName: name,
          args: params,
          summary,
          status: "pending",
          createdAt: nowIso(),
        };

        const msg = this.persistAndBroadcastMessage({
          projectId,
          role: "tool",
          content: summary,
          toolCallId,
          toolName: name,
          confirmation,
        });
        createdMessages.push(msg);

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                status: "pending_confirmation",
                confirmationId,
                summary,
              }),
            },
          ],
          details: confirmation,
        };
      },
    });

    const updateShotPromptTool = createConfirmationTool(
      "update_shot_prompt",
      "修改镜头参数",
      "Update a shot's title, sceneDescription, visualPrompt, videoPrompt, cameraNote, dialogue, or durationSec. Identify shot via shotId or shotNumber.",
      {
        type: "object",
        properties: {
          shotId: { type: "string" },
          shotNumber: { type: "number" },
          title: { type: "string" },
          sceneDescription: { type: "string" },
          visualPrompt: { type: "string" },
          videoPrompt: { type: "string" },
          cameraNote: { type: "string" },
          dialogue: { type: "string" },
          durationSec: { type: "number" },
        },
      },
      (params) => {
        const shot = this.resolveShot(projectId, params);
        return `修改镜头 ${formatShotLabel(shot, params.shotId ?? params.shotNumber)} 的提示词/台词设定`;
      },
    );

    const createShotTool = createConfirmationTool(
      "create_shot",
      "新增分镜镜头",
      "Append a new storyboard shot to the project.",
      {
        type: "object",
        properties: {
          title: { type: "string" },
          sceneDescription: { type: "string" },
          visualPrompt: { type: "string" },
          videoPrompt: { type: "string" },
          cameraNote: { type: "string" },
          dialogue: { type: "string" },
          durationSec: { type: "number" },
        },
        required: ["sceneDescription"],
      },
      (params) => `新增镜头「${String(params.title || "新分镜")}」`,
    );

    const toggleShotLockTool = createConfirmationTool(
      "toggle_shot_lock",
      "切换锁镜状态",
      "Lock or unlock a shot to protect it during re-planning or contact sheet generation.",
      {
        type: "object",
        properties: {
          shotId: { type: "string" },
          shotNumber: { type: "number" },
          locked: { type: "boolean" },
        },
        required: ["locked"],
      },
      (params) => {
        const shot = this.resolveShot(projectId, params);
        const verb = params.locked ? "锁定" : "解锁";
        return `${verb}镜头 ${formatShotLabel(shot, params.shotId ?? params.shotNumber)}`;
      },
    );

    const updateCharacterTool = createConfirmationTool(
      "update_character",
      "修改角色圣经",
      "Update character description, visualPrompt, or voiceId. Identify via characterId or name.",
      {
        type: "object",
        properties: {
          characterId: { type: "string" },
          name: { type: "string" },
          description: { type: "string" },
          visualPrompt: { type: "string" },
          voiceId: { type: "string" },
        },
      },
      (params) => {
        const char = this.resolveCharacter(projectId, params);
        return `更新角色「${char?.name ?? String(params.name ?? params.characterId ?? "未知角色")}」设定`;
      },
    );

    const regenerateKeyframeTool = createConfirmationTool(
      "regenerate_shot_keyframe",
      "重绘镜头首帧",
      "Enqueue keyframe image generation for a specific shot (by shotId or shotNumber).",
      {
        type: "object",
        properties: {
          shotId: { type: "string" },
          shotNumber: { type: "number" },
          note: { type: "string" },
        },
      },
      (params) => {
        const shot = this.resolveShot(projectId, params);
        return `重新生成镜头 ${formatShotLabel(shot, params.shotId ?? params.shotNumber)} 的首帧画面`;
      },
    );

    const generateTtsTool = createConfirmationTool(
      "generate_shot_tts",
      "合成镜头配音",
      "Enqueue dialogue TTS audio synthesis for a specific shot (by shotId or shotNumber).",
      {
        type: "object",
        properties: {
          shotId: { type: "string" },
          shotNumber: { type: "number" },
        },
      },
      (params) => {
        const shot = this.resolveShot(projectId, params);
        return `为镜头 ${formatShotLabel(shot, params.shotId ?? params.shotNumber)} 合成对白配音`;
      },
    );

    const regenerateVideoTool = createConfirmationTool(
      "regenerate_shot_video",
      "生成镜头视频",
      "Enqueue video generation for a specific shot (by shotId or shotNumber).",
      {
        type: "object",
        properties: {
          shotId: { type: "string" },
          shotNumber: { type: "number" },
          note: { type: "string" },
        },
      },
      (params) => {
        const shot = this.resolveShot(projectId, params);
        return `为镜头 ${formatShotLabel(shot, params.shotId ?? params.shotNumber)} 生成视频片段`;
      },
    );

    const contactSheetTool = createConfirmationTool(
      "generate_contact_sheet",
      "一图生分镜网格",
      "Generate a cohesive storyboard contact sheet grid (2x2, 2x3, or 3x3) and slice unlocked shots automatically.",
      {
        type: "object",
        properties: {
          layout: { type: "string", enum: ["2x2", "2x3", "3x3"] },
          shotIds: { type: "array", items: { type: "string" } },
          note: { type: "string" },
        },
      },
      (params) => {
        const layout = typeof params.layout === "string" ? params.layout : "2x2";
        return `生成 ${layout} 分镜网格联络表并自动切分写入未锁镜头`;
      },
    );

    const multiShotVideoTool = createConfirmationTool(
      "generate_multishot_video",
      "多镜合批直出视频",
      "Generate a single continuous multi-shot video clip across 2-6 ordered shots.",
      {
        type: "object",
        properties: {
          shotIds: { type: "array", items: { type: "string" } },
          durationSec: { type: "number" },
          useContactSheet: { type: "boolean" },
          note: { type: "string" },
        },
      },
      (params) => {
        const count = Array.isArray(params.shotIds) ? params.shotIds.length : "多个";
        return `合并 ${count} 镜连续直出一条视频成片`;
      },
    );

    const generatePlanTool = createConfirmationTool(
      "generate_project_plan",
      "生成分镜策划",
      "Regenerate project outline, characters, and unlocked shots from story concept.",
      {
        type: "object",
        properties: {
          prompt: { type: "string" },
        },
      },
      () => `重新生成项目分镜策划（将保留所有已锁定的角色和镜头）`,
    );

    return [
      inspectProjectTool,
      listShotsTool,
      listCharactersTool,
      updateShotPromptTool,
      createShotTool,
      toggleShotLockTool,
      updateCharacterTool,
      regenerateKeyframeTool,
      generateTtsTool,
      regenerateVideoTool,
      contactSheetTool,
      multiShotVideoTool,
      generatePlanTool,
    ];
  }

  async chat(projectId: string, content: string): Promise<ChatMessage[]> {
    const project = this.db.getProject(projectId);
    if (!project) throw new Error(`Project not found: ${projectId}`);
    if (this.activeRuns.has(projectId)) {
      throw new ConflictError("该工程已有正在进行的对话，请等待或点击停止");
    }

    const userMsg = this.persistAndBroadcastMessage({
      projectId,
      role: "user",
      content,
    });

    const createdMessages: ChatMessage[] = [userMsg];
    const textConfig = this.db.getCapabilityConfig("text");
    const { model, streamFn } = textConfig.dryRun
      ? {
          model: buildModelFromConfig(textConfig).model,
          streamFn: createDryRunStreamFn(projectId, this.db),
        }
      : buildModelFromConfig(textConfig);

    const history = this.db.listChatMessages(projectId)
      .filter((m) => m.id !== userMsg.id)
      .slice(-MAX_HISTORY_MESSAGES);

    const priorLlmMessages: AgentMessage[] = [];
    for (const m of history) {
      if (m.role === "user") {
        priorLlmMessages.push({
          role: "user",
          content: m.content,
          timestamp: Date.parse(m.createdAt) || Date.now(),
        });
      } else if (m.role === "assistant" && m.content.trim()) {
        priorLlmMessages.push({
          role: "assistant",
          content: [{ type: "text", text: m.content }],
          api: model.api,
          provider: model.provider,
          model: model.id,
          usage: zeroUsage(),
          stopReason: "stop",
          timestamp: Date.parse(m.createdAt) || Date.now(),
        });
      } else if (m.role === "tool" && m.confirmation) {
        const c = m.confirmation;
        const statusText =
          c.status === "approved" ? "已批准执行" : c.status === "rejected" ? "已拒绝" : "待确认";
        const errSuffix = c.error ? `，失败原因: ${c.error}` : "";
        priorLlmMessages.push({
          role: "user",
          content: `[确认操作记录] 工具 ${c.toolName}（${c.summary}）当前状态：${statusText}${errSuffix}`,
          timestamp: Date.parse(m.createdAt) || Date.now(),
        });
      }
    }

    const systemPrompt = [
      "你是 KomaSlate 影视分镜制作导演助手，请用简洁专业中文回复。",
      "读取工程概况、分镜与角色请直接调用只读工具（inspect_project / list_shots / list_characters）。",
      "修改剧本或触发媒体任务可使用：update_shot_prompt、create_shot、toggle_shot_lock、update_character、regenerate_shot_keyframe、generate_shot_tts、regenerate_shot_video、generate_contact_sheet、generate_multishot_video、generate_project_plan。",
      "所有写入或生成工具都会弹出确认卡片由导演拍板；调用后请简短说明改动要点并提示确认。",
    ].join("\n");

    const tools = this.createTools(projectId, createdMessages);
    const toolLabelMap = new Map(tools.map((t) => [t.name, t.label]));

    const agent = new Agent({
      initialState: {
        systemPrompt,
        model,
        tools,
        messages: priorLlmMessages,
      },
      streamFn,
      getApiKey: () => textConfig.apiKey || undefined,
      convertToLlm: (msgs) => msgs as Message[],
    });

    const runState = { agent, aborted: false };
    this.activeRuns.set(projectId, runState);

    let streamMsgId = newId("msg");
    let hasStreamedDelta = false;

    agent.subscribe((event) => {
      if (event.type === "tool_execution_start") {
        this.broadcastStatus(projectId, "tool", {
          toolName: event.toolName,
          label: toolLabelMap.get(event.toolName) ?? event.toolName,
        });
      } else if (event.type === "message_start" && event.message.role === "assistant") {
        streamMsgId = newId("msg");
        hasStreamedDelta = false;
      } else if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
        if (!hasStreamedDelta) {
          hasStreamedDelta = true;
          this.broadcastStatus(projectId, "streaming");
        }
        this.wsHub.broadcast(projectId, {
          type: "chat:delta",
          projectId,
          messageId: streamMsgId,
          delta: event.assistantMessageEvent.delta,
          done: false,
        });
      } else if (event.type === "message_end" && event.message.role === "assistant") {
        const text = event.message.content
          .filter((b): b is TextContent => b.type === "text")
          .map((b) => b.text)
          .join("");

        if (runState.aborted || event.message.stopReason === "aborted") {
          this.wsHub.broadcast(projectId, {
            type: "chat:delta",
            projectId,
            messageId: streamMsgId,
            delta: "",
            done: true,
          });
          const partialText = text.trim();
          if (partialText.length > 0) {
            const stoppedMsg = this.persistAndBroadcastMessage({
              id: streamMsgId,
              projectId,
              role: "assistant",
              content: `${partialText}\n\n[已停止生成]`,
            });
            createdMessages.push(stoppedMsg);
          }
          return;
        }

        if (event.message.stopReason === "error" && event.message.errorMessage) {
          this.wsHub.broadcast(projectId, {
            type: "chat:delta",
            projectId,
            messageId: streamMsgId,
            delta: "",
            done: true,
          });
          const errReply = this.persistAndBroadcastMessage({
            id: streamMsgId,
            projectId,
            role: "assistant",
            content: `模型调用失败：${event.message.errorMessage}`,
          });
          createdMessages.push(errReply);
          return;
        }

        const cleanText = text.trim();
        if (cleanText.length > 0) {
          this.wsHub.broadcast(projectId, {
            type: "chat:delta",
            projectId,
            messageId: streamMsgId,
            delta: "",
            done: true,
          });
          const saved = this.persistAndBroadcastMessage({
            id: streamMsgId,
            projectId,
            role: "assistant",
            content: cleanText,
          });
          createdMessages.push(saved);
        }
      }
    });

    this.broadcastStatus(projectId, "thinking");
    try {
      await agent.prompt(content);
      await agent.waitForIdle();
    } finally {
      this.activeRuns.delete(projectId);
      this.broadcastStatus(projectId, "idle");
    }

    return createdMessages;
  }

  async resolveConfirmation(confirmationId: string, approved: boolean): Promise<ChatMessage | null> {
    const msg = this.db.getChatMessageByConfirmationId(confirmationId);
    if (!msg || !msg.confirmation) return null;

    const conf = msg.confirmation;
    if (conf.status !== "pending") {
      return msg;
    }

    if (!approved) {
      const updatedConf: ToolConfirmation = {
        ...conf,
        status: "rejected",
        resolvedAt: nowIso(),
      };
      const updated = this.db.updateChatMessage(msg.id, { confirmation: updatedConf })!;
      this.wsHub.broadcast(msg.projectId, {
        type: "chat:message",
        projectId: msg.projectId,
        message: updated,
      });
      return updated;
    }

    try {
      const args = conf.args ?? {};
      let result: unknown;

      if (conf.toolName === "update_shot_prompt") {
        const existingShot = this.resolveShot(conf.projectId, args);
        if (!existingShot) {
          throw new Error(`Shot not found: ${String(args.shotId ?? args.shotNumber ?? "")}`);
        }
        const hasRenderedMedia = Boolean(
          existingShot.imagePath || existingShot.videoPath || existingShot.audioPath,
        );
        const promptChanged =
          (typeof args.sceneDescription === "string" &&
            args.sceneDescription !== existingShot.sceneDescription) ||
          (typeof args.visualPrompt === "string" &&
            args.visualPrompt !== existingShot.visualPrompt) ||
          (typeof args.videoPrompt === "string" &&
            args.videoPrompt !== existingShot.videoPrompt) ||
          (typeof args.dialogue === "string" && args.dialogue !== existingShot.dialogue);
        const updatedShot = this.db.updateShot(existingShot.id, {
          ...(typeof args.title === "string" ? { title: args.title } : {}),
          ...(typeof args.sceneDescription === "string"
            ? { sceneDescription: args.sceneDescription }
            : {}),
          ...(typeof args.visualPrompt === "string" ? { visualPrompt: args.visualPrompt } : {}),
          ...(typeof args.videoPrompt === "string" ? { videoPrompt: args.videoPrompt } : {}),
          ...(typeof args.cameraNote === "string" ? { cameraNote: args.cameraNote } : {}),
          ...(typeof args.dialogue === "string" ? { dialogue: args.dialogue } : {}),
          ...(typeof args.durationSec === "number" && Number.isFinite(args.durationSec)
            ? { durationSec: Math.max(0.5, Math.min(30, args.durationSec)) }
            : {}),
          ...(hasRenderedMedia && promptChanged ? { stale: true } : {}),
        });
        if (!updatedShot) throw new Error(`Shot not found: ${existingShot.id}`);
        this.wsHub.broadcast(updatedShot.projectId, {
          type: "shot:updated",
          projectId: updatedShot.projectId,
          shot: updatedShot,
        });
        result = { shot: updatedShot };
      } else if (conf.toolName === "create_shot") {
        const created = this.db.createShot({
          projectId: conf.projectId,
          title: typeof args.title === "string" ? args.title : "新分镜",
          sceneDescription: typeof args.sceneDescription === "string" ? args.sceneDescription : "",
          visualPrompt: typeof args.visualPrompt === "string" ? args.visualPrompt : "",
          videoPrompt: typeof args.videoPrompt === "string" ? args.videoPrompt : "",
          cameraNote: typeof args.cameraNote === "string" ? args.cameraNote : "",
          dialogue: typeof args.dialogue === "string" ? args.dialogue : "",
          durationSec:
            typeof args.durationSec === "number" && Number.isFinite(args.durationSec)
              ? Math.max(0.5, Math.min(30, args.durationSec))
              : 3.5,
        });
        this.wsHub.broadcast(created.projectId, {
          type: "shot:updated",
          projectId: created.projectId,
          shot: created,
        });
        result = { shot: created };
      } else if (conf.toolName === "toggle_shot_lock") {
        const existingShot = this.resolveShot(conf.projectId, args);
        if (!existingShot) {
          throw new Error(`Shot not found: ${String(args.shotId ?? args.shotNumber ?? "")}`);
        }
        const nextLocked = typeof args.locked === "boolean" ? args.locked : !existingShot.locked;
        const updatedShot = this.db.updateShot(existingShot.id, { locked: nextLocked });
        if (!updatedShot) throw new Error(`Shot not found: ${existingShot.id}`);
        this.wsHub.broadcast(updatedShot.projectId, {
          type: "shot:updated",
          projectId: updatedShot.projectId,
          shot: updatedShot,
        });
        result = { shot: updatedShot };
      } else if (conf.toolName === "update_character") {
        const existingChar = this.resolveCharacter(conf.projectId, args);
        if (!existingChar) {
          throw new Error(`Character not found: ${String(args.characterId ?? args.name ?? "")}`);
        }
        const updatedChar = this.db.updateCharacter(existingChar.id, {
          ...(typeof args.description === "string" ? { description: args.description } : {}),
          ...(typeof args.visualPrompt === "string" ? { visualPrompt: args.visualPrompt } : {}),
          ...(typeof args.voiceId === "string" ? { voiceId: args.voiceId } : {}),
        });
        if (!updatedChar) throw new Error(`Character not found: ${existingChar.id}`);
        this.wsHub.broadcast(updatedChar.projectId, {
          type: "character:updated",
          projectId: updatedChar.projectId,
          character: updatedChar,
        });
        result = { character: updatedChar };
      } else if (conf.toolName === "regenerate_shot_keyframe") {
        const existingShot = this.resolveShot(conf.projectId, args);
        const shotId = existingShot?.id ?? String(args.shotId ?? "");
        const note = typeof args.note === "string" ? args.note : undefined;
        const job = this.actions.enqueueShotKeyframe(shotId, note);
        result = { job };
      } else if (conf.toolName === "generate_shot_tts") {
        const existingShot = this.resolveShot(conf.projectId, args);
        const shotId = existingShot?.id ?? String(args.shotId ?? "");
        const job = this.actions.enqueueShotTts(shotId);
        result = { job };
      } else if (conf.toolName === "regenerate_shot_video") {
        const existingShot = this.resolveShot(conf.projectId, args);
        const shotId = existingShot?.id ?? String(args.shotId ?? "");
        const note = typeof args.note === "string" ? args.note : undefined;
        const job = this.actions.enqueueShotVideo(shotId, note);
        result = { job };
      } else if (conf.toolName === "generate_contact_sheet") {
        const rawLayout = String(args.layout ?? "2x2");
        const layout: ContactSheetLayout =
          rawLayout === "2x3" || rawLayout === "3x3" ? rawLayout : "2x2";
        const shotIds = Array.isArray(args.shotIds)
          ? args.shotIds.map((id) => String(id))
          : undefined;
        const note = typeof args.note === "string" ? args.note : undefined;
        const job = this.actions.enqueueContactSheet(conf.projectId, { layout, shotIds, note });
        result = { job };
      } else if (conf.toolName === "generate_multishot_video") {
        const allUnlockedOrOrdered = this.db.listShots(conf.projectId);
        const requestedIds = Array.isArray(args.shotIds) && args.shotIds.length > 0
          ? args.shotIds.map((id) => String(id))
          : allUnlockedOrOrdered.slice(0, 4).map((s) => s.id);
        const job = this.actions.enqueueMultiShotVideo(conf.projectId, {
          shotIds: requestedIds,
          ...(typeof args.durationSec === "number" ? { durationSec: args.durationSec } : {}),
          ...(typeof args.useContactSheet === "boolean"
            ? { useContactSheetRef: args.useContactSheet }
            : {}),
          ...(typeof args.note === "string" ? { note: args.note } : {}),
        });
        result = { job };
      } else if (conf.toolName === "generate_project_plan") {
        const prompt = typeof args.prompt === "string" ? args.prompt : undefined;
        const job = this.actions.enqueuePlan(conf.projectId, prompt);
        result = { job };
      } else {
        throw new Error(`Unsupported confirmation tool: ${conf.toolName}`);
      }

      const updatedConf: ToolConfirmation = {
        ...conf,
        status: "approved",
        result,
        resolvedAt: nowIso(),
      };
      const updated = this.db.updateChatMessage(msg.id, { confirmation: updatedConf })!;
      this.wsHub.broadcast(msg.projectId, {
        type: "chat:message",
        projectId: msg.projectId,
        message: updated,
      });
      return updated;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const updatedConf: ToolConfirmation = {
        ...conf,
        status: "rejected",
        error: errMsg,
        resolvedAt: nowIso(),
      };
      const updated = this.db.updateChatMessage(msg.id, { confirmation: updatedConf })!;
      this.wsHub.broadcast(msg.projectId, {
        type: "chat:message",
        projectId: msg.projectId,
        message: updated,
      });
      return updated;
    }
  }
}
