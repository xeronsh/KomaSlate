import { complete, getModel, type BuiltinProvider } from "@earendil-works/pi-ai/compat";
import type { Api, Context, Model, TextContent } from "@earendil-works/pi-ai";
import { getPresetById, type ProviderConfig } from "@komaslate/shared";
import type {
  ProviderTestResult,
  TextAdapter,
  TextGenerateRequest,
  TextGenerateResult,
} from "../contract.js";

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

function resolveProtocol(config: ProviderConfig): string {
  const preset = getPresetById(config.presetId);
  if (preset) return preset.protocol;
  const lower = `${config.presetId} ${config.providerName} ${config.baseUrl}`.toLowerCase();
  if (lower.includes("anthropic")) return "anthropic";
  if (lower.includes("gemini") || lower.includes("generativelanguage.googleapis")) return "gemini";
  if (lower.includes("openai.com")) return "openai";
  return "openai-compatible";
}

function requiresApiKey(config: ProviderConfig): boolean {
  const preset = getPresetById(config.presetId);
  if (preset) return preset.requiresApiKey;
  return !config.baseUrl.includes("127.0.0.1") && !config.baseUrl.includes("localhost");
}

function buildDryRunStoryPlan(prompt: string): string {
  const topic = prompt.replace(/\s+/g, " ").trim().slice(0, 60) || "雨夜霓虹咖啡馆的重逢";
  return JSON.stringify(
    {
      title: topic.length > 24 ? `${topic.slice(0, 24)}…` : topic,
      stylePrompt:
        "35mm cinema lens, neo-noir warm tungsten vs cool rain-soaked cyan reflections, shallow depth of field, Kodak Vision3 500T film grain",
      characters: [
        {
          name: "林雾",
          description: "28岁独立摄影师，性格克制敏感，习惯用镜头观察人群",
          visualPrompt:
            "East Asian woman in her late 20s, damp dark trench coat, shoulder-length black hair, vintage rangefinder camera slung across shoulder, warm amber rim light",
          voiceId: "zh-CN-XiaoxiaoNeural",
        },
        {
          name: "陈屿",
          description: "32岁建筑修复师，离开故乡五年后意外归来",
          visualPrompt:
            "East Asian man in his early 30s, charcoal wool coat, short neat hair, tired thoughtful eyes, holding a folded blueprint envelope, cool streetlamp reflections",
          voiceId: "zh-CN-YunxiNeural",
        },
        {
          name: "阿哲",
          description: "深夜咖啡馆主理人，沉默寡言却记得每位熟客的故事",
          visualPrompt:
            "East Asian man in his 40s, linen apron over dark knitwear, silver-rimmed glasses, warm espresso steam rising around counter",
          voiceId: "zh-CN-YunjianNeural",
        },
      ],
      shots: [
        {
          shotNumber: 1,
          title: "雨夜街角建立镜头",
          sceneDescription: "细雨打湿石板街道，街角独立咖啡馆透出暖黄色灯光，霓虹倒影在积水中轻晃。",
          visualPrompt: "Wide establishing shot of a rain-slicked alley corner cafe at night, warm amber window glow contrasting with cool cyan puddle reflections",
          videoPrompt: "Slow dolly forward toward the glowing cafe window as raindrops ripple in street puddles",
          cameraNote: "24mm 广角缓慢推进",
          dialogue: "五年没回这条老街，灯居然还亮着。",
          characterNames: ["陈屿"],
          durationSec: 4,
        },
        {
          shotNumber: 2,
          title: "橱窗内的胶片取景",
          sceneDescription: "林雾坐在靠窗高脚凳上擦拭相机镜头，玻璃上的雨滴虚化成金色光斑。",
          visualPrompt: "Medium close-up through rain-streaked glass of Lin Wu wiping a vintage camera lens, warm bokeh street lights behind her",
          videoPrompt: "Subtle handheld micro-movement as Lin Wu lowers her camera and glances toward the door",
          cameraNote: "50mm 过肩微晃",
          dialogue: "每次下雨，这条街就像停在旧底片里。",
          characterNames: ["林雾"],
          durationSec: 4,
        },
        {
          shotNumber: 3,
          title: "风铃响起与推门瞬间",
          sceneDescription: "木门推开，黄铜风铃清脆作响，陈屿收起黑伞站在门口水渍之中。",
          visualPrompt: "Medium shot of wooden cafe door opening, Chen Yu folding a wet black umbrella under warm doorway light, brass bell swaying",
          videoPrompt: "Door swings open, brass bell sways gently, Chen Yu steps inside shaking rain from his coat",
          cameraNote: "35mm 固定机位切入",
          dialogue: "阿哲，老样子，黑咖啡不加糖。",
          characterNames: ["陈屿", "阿哲"],
          durationSec: 3,
        },
        {
          shotNumber: 4,
          title: "吧台后的沉默默契",
          sceneDescription: "阿哲没有抬头，只是把刚冲好的咖啡推向木质吧台一角，眼神掠过窗边。",
          visualPrompt: "Close-up of barista hands sliding a steaming ceramic coffee cup across dark walnut counter, warm tungsten side light",
          videoPrompt: "Slow pan following the coffee cup across the counter as steam curls upward",
          cameraNote: "85mm 特写横移",
          dialogue: "位置一直留着，窗户那桌也在。",
          characterNames: ["阿哲"],
          durationSec: 3,
        },
        {
          shotNumber: 5,
          title: "四目相对的停顿",
          sceneDescription: "林雾闻声转头，举到一半的相机缓缓停在胸口，两人隔着暖雾对视。",
          visualPrompt: "Over-the-shoulder reverse shot of Lin Wu turning in surprise, holding vintage camera, Chen Yu blurred in foreground",
          videoPrompt: "Gentle rack focus from Chen Yu's silhouette to Lin Wu's stunned expression",
          cameraNote: "50mm 变焦拉近焦点切换",
          dialogue: "你不是说……那趟船不会再靠岸了吗？",
          characterNames: ["林雾", "陈屿"],
          durationSec: 4,
        },
        {
          shotNumber: 6,
          title: "褪色照片落桌收尾",
          sceneDescription: "陈屿把一张旧拍立得放在桌面，窗外夜雨渐歇，霓虹光影拉长。",
          visualPrompt: "Overhead close-up of a weathered Polaroid photo placed beside a steaming coffee cup on a wooden table, cinematic lighting",
          videoPrompt: "Slow pull-back revealing both hands resting near the Polaroid as rain eases outside",
          cameraNote: "35mm 俯拍缓慢拉远",
          dialogue: "我回来把最后一张底片还给你。",
          characterNames: ["陈屿", "林雾"],
          durationSec: 4,
        },
      ],
    },
    null,
    2,
  );
}

function buildDryRunChatReply(prompt: string): string {
  const snippet = prompt.trim().slice(0, 80);
  return `[Dry-Run 文本响应] 已收到请求：「${snippet}${prompt.length > 80 ? "…" : ""}」。当前处于本地模拟模式，未消耗外部 API 额度；如需真实模型生成，请在设置中关闭「Dry-Run 模拟模式」并填写有效 API Key。`;
}

function extractTextFromAssistantContent(content: Array<{ type: string; text?: string }>): string {
  return content
    .filter((block): block is TextContent => block.type === "text" && typeof block.text === "string")
    .map((block) => block.text)
    .join("");
}

function resolvePiAiBuiltinModel(
  protocol: string,
  modelId: string,
  baseUrl: string,
): Model<Api> | null {
  const providerMap: Record<string, BuiltinProvider> = {
    openai: "openai",
    anthropic: "anthropic",
    gemini: "google",
  };
  const provider = providerMap[protocol];
  if (!provider) return null;
  try {
    const found = getModel(provider, modelId as never) as Model<Api> | undefined;
    if (!found) return null;
    if (baseUrl.trim()) {
      return { ...found, baseUrl: baseUrl.trim().replace(/\/+$/, "") };
    }
    return found;
  } catch {
    return null;
  }
}

function buildSyntheticPiAiModel(config: ProviderConfig, protocol: string): Model<Api> | null {
  const baseUrl = config.baseUrl.trim().replace(/\/+$/, "");
  if (protocol === "anthropic") {
    return {
      id: config.model,
      name: config.model,
      api: "anthropic-messages",
      provider: "anthropic",
      baseUrl: baseUrl || "https://api.anthropic.com/v1",
      reasoning: false,
      input: ["text"],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 200000,
      maxTokens: 8192,
      type: "chat",
    };
  }
  if (protocol === "gemini") {
    return {
      id: config.model,
      name: config.model,
      api: "google-generative-ai",
      provider: "google",
      baseUrl: baseUrl || "https://generativelanguage.googleapis.com/v1beta",
      reasoning: false,
      input: ["text"],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 1000000,
      maxTokens: 8192,
      type: "chat",
    };
  }
  return null;
}

export class LocalTextAdapter implements TextAdapter {
  async generateText(config: ProviderConfig, req: TextGenerateRequest): Promise<TextGenerateResult> {
    if (config.dryRun) {
      const looksLikePlan =
        req.jsonMode ||
        /story\s*plan|storyboard|分镜|shots|characters|json/i.test(`${req.systemPrompt ?? ""}\n${req.prompt}`);
      const text = looksLikePlan ? buildDryRunStoryPlan(req.prompt) : buildDryRunChatReply(req.prompt);
      return {
        text,
        model: config.model || "dry-run",
        dryRun: true,
        usage: { inputTokens: 0, outputTokens: 0 },
      };
    }

    const protocol = resolveProtocol(config);
    if (requiresApiKey(config) && !config.apiKey.trim()) {
      throw new Error(`${config.providerName || "Text provider"} requires an API key`);
    }

    const extraTemp =
      typeof config.extra?.temperature === "number" && Number.isFinite(config.extra.temperature)
        ? config.extra.temperature
        : undefined;
    const extraMaxTokens =
      typeof config.extra?.maxTokens === "number" && Number.isFinite(config.extra.maxTokens)
        ? Math.max(1, Math.round(config.extra.maxTokens))
        : undefined;
    const resolvedTemperature = req.temperature ?? extraTemp;
    const resolvedMaxTokens = req.maxTokens ?? extraMaxTokens;

    if (
      (protocol === "openai-compatible" || protocol === "openai") &&
      config.extra?.wireApi === "openai-responses"
    ) {
      return this.callOpenAiResponses(config, {
        ...req,
        temperature: resolvedTemperature,
        maxTokens: resolvedMaxTokens,
      });
    }

    // Use OpenAI-compatible HTTP endpoint directly when protocol is openai-compatible
    // or when jsonMode is requested on OpenAI-style endpoints (guarantees response_format support & custom baseUrl)
    if (
      protocol === "openai-compatible" ||
      (protocol === "openai" && req.jsonMode)
    ) {
      return this.callOpenAiCompatible(config, {
        ...req,
        temperature: resolvedTemperature,
        maxTokens: resolvedMaxTokens,
      });
    }

    const model =
      resolvePiAiBuiltinModel(protocol, config.model, config.baseUrl) ??
      buildSyntheticPiAiModel(config, protocol);

    if (model) {
      const context: Context = {
        ...(req.systemPrompt ? { systemPrompt: req.systemPrompt } : {}),
        messages: [
          {
            role: "user",
            content: req.prompt,
            timestamp: Date.now(),
          },
        ],
      };

      const msg = await complete(model, context, {
        apiKey: config.apiKey || undefined,
        temperature: resolvedTemperature,
        maxTokens: resolvedMaxTokens,
        signal: req.signal,
      });

      if (msg.stopReason === "error") {
        throw new Error(msg.errorMessage || `${config.providerName} text generation failed`);
      }

      const text = extractTextFromAssistantContent(msg.content);
      return {
        text,
        model: msg.responseModel || msg.model || config.model,
        dryRun: false,
        usage: {
          inputTokens: msg.usage?.input,
          outputTokens: msg.usage?.output,
        },
      };
    }

    return this.callOpenAiCompatible(config, req);
  }

  private async callOpenAiCompatible(
    config: ProviderConfig,
    req: TextGenerateRequest,
  ): Promise<TextGenerateResult> {
    const baseUrl = config.baseUrl.trim() || "https://api.openai.com/v1";
    const endpoint = joinUrl(baseUrl, "chat/completions");
    const messages: Array<{ role: string; content: string }> = [];
    if (req.systemPrompt?.trim()) {
      messages.push({ role: "system", content: req.systemPrompt.trim() });
    }
    messages.push({ role: "user", content: req.prompt });

    let payload: Record<string, unknown> = {
      model: config.model,
      messages,
      ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
      ...(req.maxTokens !== undefined ? { max_tokens: req.maxTokens } : {}),
      ...(req.jsonMode ? { response_format: { type: "json_object" } } : {}),
    };

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (config.apiKey.trim()) {
      headers.Authorization = `Bearer ${config.apiKey.trim()}`;
    }

    let response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: req.signal,
    });

    let rawText = await response.text();
    if (
      !response.ok &&
      response.status === 400 &&
      req.jsonMode &&
      /response_format/i.test(rawText)
    ) {
      const { response_format: _ignored, ...fallbackPayload } = payload;
      payload = fallbackPayload;
      response = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: req.signal,
      });
      rawText = await response.text();
    }
    let parsed: Record<string, unknown> = {};
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
    } catch {
      if (!response.ok) {
        throw new Error(`Text API HTTP ${response.status}: ${rawText.slice(0, 200)}`);
      }
      throw new Error(`Text API returned non-JSON response: ${rawText.slice(0, 200)}`);
    }

    if (!response.ok) {
      const errObj = parsed.error as Record<string, unknown> | undefined;
      const detail = String(errObj?.message ?? parsed.message ?? rawText).slice(0, 200);
      throw new Error(`Text API HTTP ${response.status}: ${detail}`);
    }

    const choices = Array.isArray(parsed.choices) ? parsed.choices : [];
    const first = choices[0] as Record<string, unknown> | undefined;
    const message = first?.message as Record<string, unknown> | undefined;
    const rawContent = typeof message?.content === "string" ? message.content : "";
    const content = rawContent.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
    const usage = parsed.usage as Record<string, unknown> | undefined;

    return {
      text: content,
      model: typeof parsed.model === "string" ? parsed.model : config.model,
      dryRun: false,
      usage: usage
        ? {
            inputTokens: typeof usage.prompt_tokens === "number" ? usage.prompt_tokens : undefined,
            outputTokens: typeof usage.completion_tokens === "number" ? usage.completion_tokens : undefined,
          }
        : undefined,
    };
  }

  private async callOpenAiResponses(
    config: ProviderConfig,
    req: TextGenerateRequest,
  ): Promise<TextGenerateResult> {
    const baseUrl = config.baseUrl.trim() || "https://api.openai.com/v1";
    const endpoint = joinUrl(baseUrl, "responses");

    let payload: Record<string, unknown> = {
      model: config.model,
      ...(req.systemPrompt?.trim() ? { instructions: req.systemPrompt.trim() } : {}),
      input: req.prompt,
      ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
      ...(req.maxTokens !== undefined ? { max_output_tokens: req.maxTokens } : {}),
      ...(req.jsonMode ? { text: { format: { type: "json_object" } } } : {}),
    };

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (config.apiKey.trim()) {
      headers.Authorization = `Bearer ${config.apiKey.trim()}`;
    }

    let response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: req.signal,
    });
    let rawText = await response.text();
    if (
      !response.ok &&
      response.status === 400 &&
      req.jsonMode &&
      /format|json_object|text/i.test(rawText)
    ) {
      const { text: _ignored, ...fallbackPayload } = payload;
      payload = fallbackPayload;
      response = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: req.signal,
      });
      rawText = await response.text();
    }

    let parsed: Record<string, unknown> = {};
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
    } catch {
      if (!response.ok) {
        throw new Error(`Responses API HTTP ${response.status}: ${rawText.slice(0, 200)}`);
      }
      throw new Error(`Responses API returned non-JSON response: ${rawText.slice(0, 200)}`);
    }

    if (!response.ok) {
      const errObj = parsed.error as Record<string, unknown> | undefined;
      const detail = String(errObj?.message ?? parsed.message ?? rawText).slice(0, 200);
      throw new Error(`Responses API HTTP ${response.status}: ${detail}`);
    }

    let rawContent = typeof parsed.output_text === "string" ? parsed.output_text : "";
    if (!rawContent && Array.isArray(parsed.output)) {
      const parts: string[] = [];
      for (const item of parsed.output) {
        const obj = item as Record<string, unknown> | undefined;
        const blocks = Array.isArray(obj?.content) ? obj.content : [];
        for (const blk of blocks) {
          const b = blk as Record<string, unknown> | undefined;
          if (typeof b?.text === "string") parts.push(b.text);
        }
      }
      rawContent = parts.join("");
    }
    const content = rawContent.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
    const usage = parsed.usage as Record<string, unknown> | undefined;

    return {
      text: content,
      model: typeof parsed.model === "string" ? parsed.model : config.model,
      dryRun: false,
      usage: usage
        ? {
            inputTokens: typeof usage.input_tokens === "number" ? usage.input_tokens : undefined,
            outputTokens: typeof usage.output_tokens === "number" ? usage.output_tokens : undefined,
          }
        : undefined,
    };
  }

  async testConnection(config: ProviderConfig, signal?: AbortSignal): Promise<ProviderTestResult> {
    if (config.dryRun) {
      return {
        ok: true,
        latencyMs: 1,
        message: "Dry-Run mode active (local mock text)",
        dryRun: true,
      };
    }

    const protocol = resolveProtocol(config);
    if (requiresApiKey(config) && !config.apiKey.trim()) {
      return {
        ok: false,
        latencyMs: 0,
        message: "Missing API Key",
        dryRun: false,
      };
    }

    const start = Date.now();
    const timeoutSignal = AbortSignal.timeout(12_000);
    const mergedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

    try {
      const baseUrl = config.baseUrl.trim();
      if (protocol === "gemini") {
        const url = `${joinUrl(baseUrl, "models")}?key=${encodeURIComponent(config.apiKey.trim())}`;
        const res = await fetch(url, { signal: mergedSignal });
        const latencyMs = Date.now() - start;
        if (!res.ok) {
          const text = (await res.text()).slice(0, 160);
          return { ok: false, latencyMs, message: `HTTP ${res.status}: ${text}`, dryRun: false };
        }
        return { ok: true, latencyMs, message: `Connected (${config.model})`, dryRun: false };
      }

      if (protocol === "anthropic") {
        const url = joinUrl(baseUrl || "https://api.anthropic.com/v1", "models");
        const res = await fetch(url, {
          headers: {
            "x-api-key": config.apiKey.trim(),
            "anthropic-version": "2023-06-01",
          },
          signal: mergedSignal,
        });
        const latencyMs = Date.now() - start;
        if (!res.ok) {
          const text = (await res.text()).slice(0, 160);
          return { ok: false, latencyMs, message: `HTTP ${res.status}: ${text}`, dryRun: false };
        }
        return { ok: true, latencyMs, message: `Connected (${config.model})`, dryRun: false };
      }

      const url = joinUrl(baseUrl, "models");
      const headers: Record<string, string> = {};
      if (config.apiKey.trim()) {
        headers.Authorization = `Bearer ${config.apiKey.trim()}`;
      }
      const res = await fetch(url, { headers, signal: mergedSignal });
      const latencyMs = Date.now() - start;
      if (!res.ok) {
        const text = (await res.text()).slice(0, 160);
        return { ok: false, latencyMs, message: `HTTP ${res.status}: ${text}`, dryRun: false };
      }
      return { ok: true, latencyMs, message: `Connected (${config.model})`, dryRun: false };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        message: err instanceof Error ? err.message : String(err),
        dryRun: false,
      };
    }
  }
}
