// Generated for Google AI Studio provider (https://generativelanguage.googleapis.com/v1beta/openai/models)
// Curated baseline catalog verified against live Google AI Studio OpenAI-compatible API.

export type AiStudioTransport = 'native' | 'openai-chat'
export type NvidiaCloudTransport = AiStudioTransport

export interface ModelCost {
  readonly input: number
  readonly output: number
  readonly cacheRead: number
  readonly offPeakInput?: number
  readonly offPeakOutput?: number
  readonly offPeakCacheRead?: number
}

export interface AiStudioModelMeta {
  readonly id: string
  readonly name: string
  readonly transport: AiStudioTransport
  readonly contextWindow: number
  readonly maxTokens: number
  readonly input: readonly ('text' | 'image')[]
  readonly reasoning: readonly string[]
  readonly reasoningToggle: boolean
  readonly tools: boolean
  readonly free: boolean
  readonly available: boolean
  readonly defaultReasoning?: string
  readonly cost: ModelCost
}

export type OllamaCloudModelMeta = AiStudioModelMeta

export const GENERATED_MODELS: Record<string, AiStudioModelMeta> = {
  'gemini-flash-lite-latest': {
    id: 'gemini-flash-lite-latest',
    name: 'Gemini Flash-Lite (Latest)',
    transport: 'openai-chat',
    contextWindow: 1_048_576,
    maxTokens: 65_536,
    input: ['text', 'image'],
    reasoning: ['low', 'medium', 'high'],
    reasoningToggle: false,
    tools: true,
    free: false,
    available: true,
    defaultReasoning: 'low',
    cost: { input: 0.1, output: 0.4, cacheRead: 0.025 },
  },
  'gemini-flash-latest': {
    id: 'gemini-flash-latest',
    name: 'Gemini Flash (Latest)',
    transport: 'openai-chat',
    contextWindow: 1_048_576,
    maxTokens: 65_536,
    input: ['text', 'image'],
    reasoning: ['off', 'low', 'medium', 'high'],
    reasoningToggle: true,
    tools: true,
    free: false,
    available: true,
    defaultReasoning: 'low',
    cost: { input: 0.3, output: 2.5, cacheRead: 0.075 },
  },
  'gemini-3.5-flash-lite': {
    id: 'gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash-Lite',
    transport: 'openai-chat',
    contextWindow: 1_048_576,
    maxTokens: 65_536,
    input: ['text', 'image'],
    reasoning: ['low', 'medium', 'high'],
    reasoningToggle: false,
    tools: true,
    free: false,
    available: true,
    defaultReasoning: 'low',
    cost: { input: 0.1, output: 0.4, cacheRead: 0.025 },
  },
  'gemini-4-hydrogen': {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    transport: 'openai-chat',
    contextWindow: 1_048_576,
    maxTokens: 65_536,
    input: ['text', 'image'],
    reasoning: ['off', 'low', 'medium', 'high'],
    reasoningToggle: true,
    tools: true,
    free: false,
    available: true,
    defaultReasoning: 'medium',
    cost: { input: 0.3, output: 2.5, cacheRead: 0.075 },
  },
  'gemini-4-neon': {
    id: 'gemini-4-neon',
    name: 'Gemini 4 Neon',
    transport: 'openai-chat',
    contextWindow: 1_048_576,
    maxTokens: 65_536,
    input: ['text', 'image'],
    reasoning: ['off', 'low', 'medium', 'high'],
    reasoningToggle: true,
    tools: true,
    free: false,
    available: true,
    defaultReasoning: 'medium',
    cost: { input: 1.25, output: 10.0, cacheRead: 0.3125 },
  },
  'gemini-4-carbon': {
    id: 'gemini-4-carbon',
    name: 'Gemini 4 Carbon',
    transport: 'openai-chat',
    contextWindow: 1_048_576,
    maxTokens: 65_536,
    input: ['text', 'image'],
    reasoning: ['off', 'low', 'medium', 'high'],
    reasoningToggle: true,
    tools: true,
    free: false,
    available: true,
    defaultReasoning: 'medium',
    cost: { input: 1.25, output: 10.0, cacheRead: 0.3125 },
  },
  'gemini-pro-latest': {
    id: 'gemini-pro-latest',
    name: 'Gemini Pro (Latest)',
    transport: 'openai-chat',
    contextWindow: 1_048_576,
    maxTokens: 65_536,
    input: ['text', 'image'],
    reasoning: ['low', 'medium', 'high'],
    reasoningToggle: false,
    tools: true,
    free: false,
    available: true,
    defaultReasoning: 'medium',
    cost: { input: 1.25, output: 10.0, cacheRead: 0.3125 },
  },
  'gemini-3.1-pro-preview': {
    id: 'gemini-3.1-pro-preview',
    name: 'Gemini 3.1 Pro Preview',
    transport: 'openai-chat',
    contextWindow: 1_048_576,
    maxTokens: 65_536,
    input: ['text', 'image'],
    reasoning: ['low', 'medium', 'high'],
    reasoningToggle: false,
    tools: true,
    free: false,
    available: true,
    defaultReasoning: 'medium',
    cost: { input: 1.25, output: 10.0, cacheRead: 0.3125 },
  },
  'gemini-3.5-flash': {
    id: 'gemini-3.5-flash',
    name: 'Gemini 3.5 Flash',
    transport: 'openai-chat',
    contextWindow: 1_048_576,
    maxTokens: 65_536,
    input: ['text', 'image'],
    reasoning: ['off', 'low', 'medium', 'high'],
    reasoningToggle: true,
    tools: true,
    free: false,
    available: true,
    defaultReasoning: 'low',
    cost: { input: 0.3, output: 2.5, cacheRead: 0.075 },
  },
  'gemini-3.6-flash': {
    id: 'gemini-3.6-flash',
    name: 'Gemini 3.6 Flash',
    transport: 'openai-chat',
    contextWindow: 1_048_576,
    maxTokens: 65_536,
    input: ['text', 'image'],
    reasoning: ['off', 'low', 'medium', 'high'],
    reasoningToggle: true,
    tools: true,
    free: false,
    available: true,
    defaultReasoning: 'low',
    cost: { input: 0.3, output: 2.5, cacheRead: 0.075 },
  },
  'gemini-3.7-flash': {
    id: 'gemini-3.7-flash',
    name: 'Gemini 3.7 Flash',
    transport: 'openai-chat',
    contextWindow: 1_048_576,
    maxTokens: 65_536,
    input: ['text', 'image'],
    reasoning: ['off', 'low', 'medium', 'high'],
    reasoningToggle: true,
    tools: true,
    free: false,
    available: true,
    defaultReasoning: 'low',
    cost: { input: 0.3, output: 2.5, cacheRead: 0.075 },
  },
  'gemini-3.8-flash': {
    id: 'gemini-3.8-flash',
    name: 'Gemini 3.8 Flash',
    transport: 'openai-chat',
    contextWindow: 1_048_576,
    maxTokens: 65_536,
    input: ['text', 'image'],
    reasoning: ['off', 'low', 'medium', 'high'],
    reasoningToggle: true,
    tools: true,
    free: false,
    available: true,
    defaultReasoning: 'low',
    cost: { input: 0.3, output: 2.5, cacheRead: 0.075 },
  },
  'gemma-4-31b-it': {
    id: 'gemma-4-31b-it',
    name: 'Gemma 4 31B IT',
    transport: 'openai-chat',
    contextWindow: 131_072,
    maxTokens: 8_192,
    input: ['text', 'image'],
    reasoning: [],
    reasoningToggle: false,
    tools: false,
    free: true,
    available: true,
    cost: { input: 0, output: 0, cacheRead: 0 },
  },
  'gemma-4-26b-a4b-it': {
    id: 'gemma-4-26b-a4b-it',
    name: 'Gemma 4 26B A4B IT',
    transport: 'openai-chat',
    contextWindow: 131_072,
    maxTokens: 8_192,
    input: ['text', 'image'],
    reasoning: [],
    reasoningToggle: false,
    tools: false,
    free: true,
    available: true,
    cost: { input: 0, output: 0, cacheRead: 0 },
  },
}
