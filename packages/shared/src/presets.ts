import type { ProviderCapability, ProviderConfig, ProviderSettings } from "./types.js";

export type ProviderProtocol =
  | "openai"
  | "anthropic"
  | "gemini"
  | "bfl"
  | "doubao"
  | "kling"
  | "vidu"
  | "zhipu"
  | "minimax"
  | "dashscope"
  | "veo"
  | "edge"
  | "openai-compatible";

export interface ProviderPreset {
  id: string;
  capability: ProviderCapability;
  name: string;
  protocol: ProviderProtocol;
  baseUrl: string;
  defaultModel: string;
  models: string[];
  requiresApiKey: boolean;
  description: string;
}

export const TEXT_PRESETS: ProviderPreset[] = [
  {
    id: "text-openai",
    capability: "text",
    name: "OpenAI",
    protocol: "openai",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    models: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-4.1"],
    requiresApiKey: true,
    description: "OpenAI Chat Completions & Responses API",
  },
  {
    id: "text-deepseek",
    capability: "text",
    name: "DeepSeek",
    protocol: "openai-compatible",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    models: ["deepseek-chat", "deepseek-reasoner"],
    requiresApiKey: true,
    description: "DeepSeek OpenAI-compatible API",
  },
  {
    id: "text-anthropic",
    capability: "text",
    name: "Anthropic",
    protocol: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    defaultModel: "claude-sonnet-4-20250514",
    models: ["claude-sonnet-4-20250514", "claude-3-5-haiku-latest"],
    requiresApiKey: true,
    description: "Anthropic Messages API",
  },
  {
    id: "text-gemini",
    capability: "text",
    name: "Gemini",
    protocol: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    defaultModel: "gemini-2.5-flash",
    models: ["gemini-2.5-flash", "gemini-2.5-pro"],
    requiresApiKey: true,
    description: "Google Gemini API",
  },
  {
    id: "text-openai-compatible",
    capability: "text",
    name: "OpenAI Compatible",
    protocol: "openai-compatible",
    baseUrl: "http://127.0.0.1:11434/v1",
    defaultModel: "qwen2.5:14b",
    models: ["qwen2.5:14b", "llama3.1:8b"],
    requiresApiKey: false,
    description: "Custom OpenAI-compatible endpoint (Ollama, vLLM, OneAPI, etc.)",
  },
];

export const IMAGE_PRESETS: ProviderPreset[] = [
  {
    id: "image-openai",
    capability: "image",
    name: "OpenAI Images",
    protocol: "openai",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-image-1",
    models: ["gpt-image-1", "dall-e-3"],
    requiresApiKey: true,
    description: "OpenAI Images Generation API",
  },
  {
    id: "image-flux-bfl",
    capability: "image",
    name: "Flux / BFL",
    protocol: "bfl",
    baseUrl: "https://api.bfl.ai/v1",
    defaultModel: "flux-pro-1.1",
    models: ["flux-pro-1.1", "flux-pro-1.1-ultra", "flux-dev"],
    requiresApiKey: true,
    description: "Black Forest Labs Flux API",
  },
  {
    id: "image-doubao",
    capability: "image",
    name: "Doubao Seedream",
    protocol: "doubao",
    baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
    defaultModel: "doubao-seedream-3-0-t2i-250415",
    models: ["doubao-seedream-3-0-t2i-250415"],
    requiresApiKey: true,
    description: "Volcengine Ark Doubao Image API",
  },
  {
    id: "image-gemini",
    capability: "image",
    name: "Gemini / Imagen",
    protocol: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    defaultModel: "imagen-3.0-generate-002",
    models: ["imagen-3.0-generate-002", "gemini-2.5-flash-image-preview"],
    requiresApiKey: true,
    description: "Google Gemini / Imagen API",
  },
  {
    id: "image-openai-compatible",
    capability: "image",
    name: "OpenAI Compatible",
    protocol: "openai-compatible",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-image-1",
    models: ["gpt-image-1"],
    requiresApiKey: true,
    description: "Custom OpenAI-compatible /images/generations endpoint",
  },
];

export const VIDEO_PRESETS: ProviderPreset[] = [
  {
    id: "video-kling",
    capability: "video",
    name: "Kling",
    protocol: "kling",
    baseUrl: "https://api.klingai.com/v1",
    defaultModel: "kling-v2-master",
    models: ["kling-v2-master", "kling-v1-6"],
    requiresApiKey: true,
    description: "Kuaishou Kling Video API",
  },
  {
    id: "video-vidu",
    capability: "video",
    name: "Vidu",
    protocol: "vidu",
    baseUrl: "https://api.vidu.cn/ent/v2",
    defaultModel: "viduq1",
    models: ["viduq1", "vidu2.0"],
    requiresApiKey: true,
    description: "ShengShu Vidu Video API",
  },
  {
    id: "video-zhipu",
    capability: "video",
    name: "Zhipu CogVideoX",
    protocol: "zhipu",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    defaultModel: "cogvideox-2",
    models: ["cogvideox-2", "cogvideox-flash"],
    requiresApiKey: true,
    description: "Zhipu AI CogVideoX API",
  },
  {
    id: "video-minimax",
    capability: "video",
    name: "MiniMax Hailuo",
    protocol: "minimax",
    baseUrl: "https://api.minimaxi.com/v1",
    defaultModel: "MiniMax-Hailuo-02",
    models: ["MiniMax-Hailuo-02", "T2V-01"],
    requiresApiKey: true,
    description: "MiniMax Hailuo Video Generation API",
  },
  {
    id: "video-dashscope",
    capability: "video",
    name: "DashScope Wan",
    protocol: "dashscope",
    baseUrl: "https://dashscope.aliyuncs.com/api/v1",
    defaultModel: "wan2.1-i2v-turbo",
    models: ["wan2.1-i2v-turbo", "wan2.1-t2v-turbo"],
    requiresApiKey: true,
    description: "Alibaba DashScope Wanx Video API",
  },
  {
    id: "video-veo",
    capability: "video",
    name: "Google Veo",
    protocol: "veo",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    defaultModel: "veo-2.0-generate-001",
    models: ["veo-2.0-generate-001"],
    requiresApiKey: true,
    description: "Google Gemini Veo Video API",
  },
  {
    id: "video-doubao",
    capability: "video",
    name: "Doubao Seedance",
    protocol: "doubao",
    baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
    defaultModel: "doubao-seedance-1-0-pro-250528",
    models: ["doubao-seedance-1-0-pro-250528", "doubao-seedance-1-0-lite-i2v-250428"],
    requiresApiKey: true,
    description: "Volcengine Ark Doubao Seedance Video API",
  },
  {
    id: "video-openai-compatible",
    capability: "video",
    name: "OpenAI Compatible",
    protocol: "openai-compatible",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "sora-2",
    models: ["sora-2"],
    requiresApiKey: true,
    description: "Custom OpenAI-compatible video endpoint",
  },
];

export const TTS_PRESETS: ProviderPreset[] = [
  {
    id: "tts-openai",
    capability: "tts",
    name: "OpenAI TTS",
    protocol: "openai",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini-tts",
    models: ["gpt-4o-mini-tts", "tts-1", "tts-1-hd"],
    requiresApiKey: true,
    description: "OpenAI Audio Speech API",
  },
  {
    id: "tts-minimax",
    capability: "tts",
    name: "MiniMax Speech",
    protocol: "minimax",
    baseUrl: "https://api.minimaxi.com/v1",
    defaultModel: "speech-02-hd",
    models: ["speech-02-hd", "speech-02-turbo"],
    requiresApiKey: true,
    description: "MiniMax T2A Speech API",
  },
  {
    id: "tts-edge-local",
    capability: "tts",
    name: "Edge / Local TTS",
    protocol: "edge",
    baseUrl: "http://127.0.0.1:5050/v1",
    defaultModel: "zh-CN-XiaoxiaoNeural",
    models: ["zh-CN-XiaoxiaoNeural", "zh-CN-YunxiNeural", "en-US-JennyNeural"],
    requiresApiKey: false,
    description: "Local or Edge-TTS compatible speech server",
  },
  {
    id: "tts-openai-compatible",
    capability: "tts",
    name: "OpenAI Compatible",
    protocol: "openai-compatible",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "tts-1",
    models: ["tts-1"],
    requiresApiKey: true,
    description: "Custom OpenAI-compatible /audio/speech endpoint",
  },
];

export const PROVIDER_PRESETS: Record<ProviderCapability, ProviderPreset[]> = {
  text: TEXT_PRESETS,
  image: IMAGE_PRESETS,
  video: VIDEO_PRESETS,
  tts: TTS_PRESETS,
};

export const ALL_PROVIDER_PRESETS: ProviderPreset[] = [
  ...TEXT_PRESETS,
  ...IMAGE_PRESETS,
  ...VIDEO_PRESETS,
  ...TTS_PRESETS,
];

export function getPresetById(id: string): ProviderPreset | undefined {
  return ALL_PROVIDER_PRESETS.find((p) => p.id === id);
}

export function createDefaultProviderConfig(capability: ProviderCapability): ProviderConfig {
  const preset = PROVIDER_PRESETS[capability][0];
  return {
    capability,
    presetId: preset.id,
    providerName: preset.name,
    baseUrl: preset.baseUrl,
    apiKey: "",
    model: preset.defaultModel,
    dryRun: true,
  };
}

export function createDefaultProviderSettings(): ProviderSettings {
  return {
    text: createDefaultProviderConfig("text"),
    image: createDefaultProviderConfig("image"),
    video: createDefaultProviderConfig("video"),
    tts: createDefaultProviderConfig("tts"),
  };
}
