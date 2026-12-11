import z from '@deepseek-ai/schemastery'

import { endpointOr } from './endpoints.ts'
import {
  DEFAULT_MONTHLY_USD_QUOTA,
  TIER_QUOTA_PRESETS,
  type AccountQuotaConfig,
  type AccountTier,
} from './quota-presets.ts'

export const NS = 'llm-google-aistudio'
export const DEFAULT_API_KEY_ENV = 'GEMINI_API_KEY'
export const DEFAULT_API_BASE = 'https://generativelanguage.googleapis.com'
export const DEFAULT_OPENAI_BASE = 'https://generativelanguage.googleapis.com/v1beta/openai'
export const DEFAULT_USAGE_URL = ''
export const DEFAULT_BALANCE_URL = ''
export const DEFAULT_USER_AGENT = 'dsh-aistudio-cloud-provider/0.1.0'
export const DEFAULT_CONTEXT_WINDOW = 1_048_576
export const DEFAULT_MAX_TOKENS = 65_536
export const DEFAULT_GENERATE_MAX_TOKENS = 65_536

export type TransportId = 'native' | 'openai-chat'
export { TIER_QUOTA_PRESETS, type AccountQuotaConfig, type AccountTier }

export interface AccountConfig {
  label?: string
  apiKeyEnv?: string
  apiKey?: string
  enabled?: boolean
  tier?: AccountTier
  priority?: number
  quota?: AccountQuotaConfig
}

export interface ResolvedAccountPolicy {
  readonly label: string
  readonly enabled: boolean
  readonly tier: AccountTier
  readonly priority: number
  readonly quota: AccountQuotaConfig
}

export interface ModelAccountRule {
  pattern: string
  account: string
}

export interface ModelPriceOverride {
  input?: number
  output?: number
  cacheRead?: number
}

/**
 * Plugin configuration. Every field except the literal `apiKey` is volatile:
 * the harness projects settings forms from schema fields carrying that marker.
 */
export interface ModelOverride {
  contextWindow?: number
  image?: boolean
  thinking?: boolean
  reasoningEfforts?: string[]
  defaultEffort?: string
  enabled?: boolean
}

export interface ManualModel {
  id: string
  enabled?: boolean
  name?: string
  contextWindow?: number
  maxTokens?: number
  image?: boolean
  thinking?: boolean
  reasoningEfforts?: string[]
  defaultReasoning?: string
  tools?: boolean
}

export interface Config {
  /** Credential reference resolved per request; defaults to `OLLAMA_API_KEY`. */
  apiKeyEnv?: string
  /** Literal key for composition config only; stripped from settings reads. */
  apiKey?: string
  /** Native API root; defaults to `https://ollama.com`. */
  apiBase?: string
  /** OpenAI-compatible root; defaults to `https://ollama.com/v1`. */
  openAiBase?: string
  /** Cloud usage endpoint. */
  usageUrl?: string
  /** Cloud balance endpoint. */
  balanceUrl?: string
  /** Default wire protocol for chat. */
  transport?: TransportId
  /** Per-model transport overrides; wins over `transport`. */
  modelTransports?: Record<string, TransportId>
  /** Milliseconds to wait for response headers; defaults to 300s. */
  requestTimeoutMs?: number
  /** Milliseconds a stream may stall; defaults to 300s. */
  streamIdleTimeoutMs?: number
  /** Whole-attempt budget; 0 disables the independent budget. */
  attemptTimeoutMs?: number
  /** Pre-response retry count; 0 disables internal retries. */
  retryMaxRetries?: number
  retryBaseDelayMs?: number
  retryMaxDelayMs?: number
  /** Jitter fraction, 0..1. */
  retryJitter?: number
  /** Visible-model allowlist; empty with `showAllModels:false` means none. */
  visibleModels?: string[]
  /** Explicit all-models switch; absent means derive from `visibleModels`. */
  showAllModels?: boolean
  /** Per-model visibility overrides; wins over `visibleModels`. */
  modelVisibility?: Record<string, boolean>
  /** Manual catalog entries and overrides; merged over live discovery. */
  manualModels?: ManualModel[]
  /** Per-model capability/thinking overrides; wins over manual entries. */
  modelOverrides?: Record<string, ModelOverride>
  /** Stable picker order; ids not listed follow by name. */
  modelOrder?: string[]
  /** Hide models the cloud marks unsupported in the API; defaults to true. */
  filterModelsByPlan?: boolean
  /** Global context-window override. */
  contextWindow?: number
  /** Per-model context-window overrides. */
  contextWindowOverrides?: Record<string, number>
  /** Per-turn output cap; `0` omits `num_predict`/`max_tokens`. */
  maxOutputTokens?: number
  /** Optional Ollama native generation defaults. */
  temperature?: number
  topK?: number
  topP?: number
  minP?: number
  seed?: number
  repeatPenalty?: number
  repeatLastN?: number
  numCtx?: number
  keepAlive?: string
  stop?: string[]
  /** Refresh the model catalog at mount and on an interval. */
  autoRefresh?: boolean
  /** Catalog refresh interval in minutes; 0 = mount only. */
  refreshMinutes?: number
  /** Extra accounts for matrix rotation. */
  accounts?: AccountConfig[]
  /** Whether the default account is enabled in the matrix; defaults to true. */
  defaultAccountEnabled?: boolean
  /** Tier label for the default account. */
  defaultAccountTier?: AccountTier
  /** Matrix scheduling priority for the default account (lower = higher priority). */
  defaultAccountPriority?: number
  /** Per-account quota limits for the default account. */
  defaultAccountQuota?: AccountQuotaConfig
  /** Preferred account per model glob; others remain fallbacks. */
  modelAccountRules?: ModelAccountRule[]
  /** Prefer the last successful account for a conversation. */
  stickySession?: boolean
  /** Pinned account label; empty means automatic. */
  activeAccount?: string
  /** Show the quota card in the sidebar. */
  showSidebarQuota?: boolean
  /** Optional plan label shown on the sidebar card, for example PRO. */
  planLabel?: string
  /** Per-model price overrides in USD per 1M tokens. */
  priceOverrides?: Record<string, ModelPriceOverride>
  /** Product user agent sent to Ollama Cloud. */
  userAgent?: string
}

function markVolatile<T>(schema: T): T {
  const mark = (schema as { volatile?: () => T }).volatile
  return typeof mark === 'function' ? mark.call(schema) : schema
}

export const Config: z<Config> = z.object({
  apiKeyEnv: markVolatile(z.string().role('credential-ref').default(DEFAULT_API_KEY_ENV)),
  apiKey: z.string().role('secret'),
  apiBase: markVolatile(z.string().default(DEFAULT_API_BASE)),
  openAiBase: markVolatile(z.string().default(DEFAULT_OPENAI_BASE)),
  usageUrl: markVolatile(z.string().default(DEFAULT_USAGE_URL)),
  balanceUrl: markVolatile(z.string().default(DEFAULT_BALANCE_URL)),
  transport: markVolatile(z.union(['native', 'openai-chat']).default('openai-chat')),
  modelTransports: markVolatile(z.dict(z.union(['native', 'openai-chat'])).default({})),
  requestTimeoutMs: markVolatile(z.number().min(1).max(2_147_483_647).default(300_000)),
  streamIdleTimeoutMs: markVolatile(z.number().min(1).max(2_147_483_647).default(300_000)),
  attemptTimeoutMs: markVolatile(z.number().min(0).max(3_600_000).step(1).default(0)),
  retryMaxRetries: markVolatile(z.number().min(0).max(10).step(1).default(0)),
  retryBaseDelayMs: markVolatile(z.number().min(0).max(60_000).step(1).default(250)),
  retryMaxDelayMs: markVolatile(z.number().min(0).max(120_000).step(1).default(2000)),
  retryJitter: markVolatile(z.number().min(0).max(1).default(0.2)),
  visibleModels: markVolatile(z.array(z.string()).default([])),
  showAllModels: markVolatile(z.boolean()),
  modelVisibility: markVolatile(z.dict(z.boolean()).default({})),
  manualModels: markVolatile(z.array(z.object({
    id: z.string(),
    enabled: z.boolean().default(true),
    name: z.string(),
    contextWindow: z.number().min(1).max(10_000_000).step(1),
    maxTokens: z.number().min(1).max(10_000_000).step(1),
    image: z.boolean(),
    thinking: z.boolean(),
    reasoningEfforts: z.array(z.string()),
    defaultReasoning: z.string(),
    tools: z.boolean(),
  })).default([])),
  modelOverrides: markVolatile(z.dict(z.object({
    contextWindow: z.number().min(1).max(10_000_000).step(1),
    image: z.boolean(),
    thinking: z.boolean(),
    reasoningEfforts: z.array(z.string()),
    defaultEffort: z.string(),
    enabled: z.boolean(),
  })).default({})),
  modelOrder: markVolatile(z.array(z.string()).default([])),
  filterModelsByPlan: markVolatile(z.boolean().default(true)),
  contextWindow: markVolatile(z.number().min(1).max(10_000_000).step(1)),
  contextWindowOverrides: markVolatile(z.dict(z.number().min(1).max(10_000_000).step(1)).default({})),
  maxOutputTokens: markVolatile(z.number().min(0).max(10_000_000).step(1)),
  temperature: markVolatile(z.number().min(0).max(2)),
  topK: markVolatile(z.number().min(1).max(1_000_000).step(1)),
  topP: markVolatile(z.number().min(0).max(1)),
  minP: markVolatile(z.number().min(0).max(1)),
  seed: markVolatile(z.number().min(0).max(4_294_967_295).step(1)),
  repeatPenalty: markVolatile(z.number().min(0).max(2)),
  repeatLastN: markVolatile(z.number().min(-1).max(1_000_000).step(1)),
  numCtx: markVolatile(z.number().min(1).max(10_000_000).step(1)),
  keepAlive: markVolatile(z.string()),
  stop: markVolatile(z.array(z.string())),
  autoRefresh: markVolatile(z.boolean().default(true)),
  refreshMinutes: markVolatile(z.number().min(0).max(10_080).step(1).default(1440)),
  accounts: markVolatile(z.array(z.object({
    label: z.string(),
    apiKeyEnv: z.string().role('credential-ref'),
    apiKey: z.string().role('secret'),
    enabled: z.boolean().default(true),
    tier: z.union(['free', 'tier1', 'tier2', 'tier3', 'custom']).default('custom'),
    priority: z.number().min(0).max(10_000).step(1).default(0),
    quota: z.object({
      rpm: z.number().min(0).max(1_000_000).step(1),
      rpd: z.number().min(0).max(100_000_000).step(1),
      tpm: z.number().min(0).max(1_000_000_000).step(1),
      tpd: z.number().min(0).max(100_000_000_000).step(1),
      monthlyUsd: z.number().min(0).max(1_000_000).default(DEFAULT_MONTHLY_USD_QUOTA),
    }).default({ monthlyUsd: DEFAULT_MONTHLY_USD_QUOTA }),
  })).default([])),
  defaultAccountEnabled: markVolatile(z.boolean().default(true)),
  defaultAccountTier: markVolatile(z.union(['free', 'tier1', 'tier2', 'tier3', 'custom']).default('custom')),
  defaultAccountPriority: markVolatile(z.number().min(0).max(10_000).step(1).default(0)),
  defaultAccountQuota: markVolatile(z.object({
    rpm: z.number().min(0).max(1_000_000).step(1),
    rpd: z.number().min(0).max(100_000_000).step(1),
    tpm: z.number().min(0).max(1_000_000_000).step(1),
    tpd: z.number().min(0).max(100_000_000_000).step(1),
    monthlyUsd: z.number().min(0).max(1_000_000).default(DEFAULT_MONTHLY_USD_QUOTA),
  }).default({ monthlyUsd: DEFAULT_MONTHLY_USD_QUOTA })),
  modelAccountRules: markVolatile(z.array(z.object({
    pattern: z.string(),
    account: z.string(),
  })).default([])),
  stickySession: markVolatile(z.boolean().default(true)),
  activeAccount: markVolatile(z.string().default('')),
  showSidebarQuota: markVolatile(z.boolean().default(false)),
  planLabel: markVolatile(z.string().default('')),
  priceOverrides: markVolatile(z.dict(z.object({
    input: z.number().min(0),
    output: z.number().min(0),
    cacheRead: z.number().min(0),
  })).default({})),
  userAgent: markVolatile(z.string().default(DEFAULT_USER_AGENT)),
})

export interface ResolvedConfig {
  apiKeyEnv: string
  apiKey?: string
  apiBase: string
  openAiBase: string
  usageUrl: string
  balanceUrl: string
  transport: TransportId
  modelTransports: Readonly<Record<string, TransportId>>
  requestTimeoutMs: number
  streamIdleTimeoutMs: number
  attemptTimeoutMs: number
  retryMaxRetries: number
  retryBaseDelayMs: number
  retryMaxDelayMs: number
  retryJitter: number
  visibleModels: readonly string[]
  showAllModels: boolean
  modelVisibility: Readonly<Record<string, boolean>>
  manualModels: readonly ManualModel[]
  modelOverrides: Readonly<Record<string, ModelOverride>>
  modelOrder: readonly string[]
  filterModelsByPlan: boolean
  contextWindow?: number
  contextWindowOverrides: Readonly<Record<string, number>>
  maxOutputTokens?: number
  temperature?: number
  topK?: number
  topP?: number
  minP?: number
  seed?: number
  repeatPenalty?: number
  repeatLastN?: number
  numCtx?: number
  keepAlive?: string
  stop?: readonly string[]
  autoRefresh: boolean
  refreshMinutes: number
  accounts: readonly AccountConfig[]
  defaultAccountEnabled: boolean
  defaultAccountTier: AccountTier
  defaultAccountPriority: number
  defaultAccountQuota: AccountQuotaConfig
  modelAccountRules: readonly ModelAccountRule[]
  stickySession: boolean
  activeAccount: string
  showSidebarQuota: boolean
  planLabel: string
  priceOverrides: Readonly<Record<string, ModelPriceOverride>>
  userAgent: string
}

/** Read each volatile field through its live reference, if the loader installed one. */
export function unwrapVolatileConfig(config: Config): Config {
  const source = config as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(source)) {
    const value = source[key]
    out[key] = value !== null
      && typeof value === 'object'
      && typeof (value as { get?: unknown }).get === 'function'
      ? (value as { get: () => unknown }).get()
      : value
  }
  return out as Config
}

function positiveInt(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.trunc(value) : fallback
}

function numberInRange(value: unknown, min: number, max: number): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    ? value
    : undefined
}

function integerInRange(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) return undefined
  return value
}

function nonEmptyStrings(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const out = value.filter((entry): entry is string => typeof entry === 'string' && entry.trim() !== '')
  return out.length === 0 ? undefined : out
}

function modelOverrideRecord(value: unknown): Record<string, ModelOverride> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  const out: Record<string, ModelOverride> = {}
  for (const [id, entry] of Object.entries(value)) {
    if (id === '' || id.includes('..') || typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue
    const record = entry as Record<string, unknown>
    const contextWindow = integerInRange(record.contextWindow, 1, 10_000_000)
    const efforts = Array.isArray(record.reasoningEfforts)
      ? record.reasoningEfforts.filter((item): item is string => typeof item === 'string' && item.trim() !== '')
      : undefined
    const thinking = typeof record.thinking === 'boolean' ? record.thinking : undefined
    const normalizedEfforts = thinking === true && (efforts === undefined || efforts.length === 0)
      ? ['off', 'high']
      : thinking === false ? [] : efforts
    const defaultEffort = typeof record.defaultEffort === 'string' && record.defaultEffort.trim() !== ''
      ? record.defaultEffort.trim()
      : undefined
    if (contextWindow === undefined
      && typeof record.image !== 'boolean'
      && thinking === undefined
      && efforts === undefined
      && defaultEffort === undefined
      && typeof record.enabled !== 'boolean') continue
    out[id] = {
      ...(contextWindow === undefined ? {} : { contextWindow }),
      ...(typeof record.image === 'boolean' ? { image: record.image } : {}),
      ...(thinking === undefined ? {} : { thinking }),
      ...(normalizedEfforts === undefined ? {} : { reasoningEfforts: normalizedEfforts }),
      ...(defaultEffort === undefined ? {} : { defaultEffort }),
      ...(typeof record.enabled === 'boolean' ? { enabled: record.enabled } : {}),
    }
  }
  return out
}

function manualModelList(value: unknown): ManualModel[] {
  if (!Array.isArray(value)) return []
  const out: ManualModel[] = []
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue
    const record = entry as Record<string, unknown>
    const id = typeof record.id === 'string' ? record.id.trim() : ''
    if (id === '' || id.includes('..') || !/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/.test(id)) continue
    const name = typeof record.name === 'string' ? record.name.trim() : ''
    const contextWindow = integerInRange(record.contextWindow, 1, 10_000_000)
    const maxTokens = integerInRange(record.maxTokens, 1, 10_000_000)
    const efforts = Array.isArray(record.reasoningEfforts)
      ? record.reasoningEfforts.filter((item): item is string => typeof item === 'string' && item.trim() !== '')
      : undefined
    const thinking = typeof record.thinking === 'boolean' ? record.thinking : undefined
    const normalizedEfforts = thinking === true && (efforts === undefined || efforts.length === 0)
      ? ['off', 'high']
      : thinking === false ? [] : efforts
    const defaultReasoning = typeof record.defaultReasoning === 'string' && record.defaultReasoning.trim() !== ''
      ? record.defaultReasoning.trim()
      : undefined
    out.push({
      id,
      enabled: record.enabled !== false,
      ...(name === '' ? {} : { name }),
      ...(contextWindow === undefined ? {} : { contextWindow }),
      ...(maxTokens === undefined ? {} : { maxTokens }),
      ...(typeof record.image === 'boolean' ? { image: record.image } : {}),
      ...(thinking === undefined ? {} : { thinking }),
      ...(normalizedEfforts === undefined ? {} : { reasoningEfforts: normalizedEfforts }),
      ...(defaultReasoning === undefined ? {} : { defaultReasoning }),
      ...(typeof record.tools === 'boolean' ? { tools: record.tools } : {}),
    })
  }
  return out
}

function recordOf(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

function numberRecord(value: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [key, entry] of Object.entries(recordOf(value))) {
    if (typeof entry === 'number' && Number.isInteger(entry) && entry > 0) out[key] = entry
  }
  return out
}

function booleanRecord(value: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {}
  for (const [key, entry] of Object.entries(recordOf(value))) {
    if (typeof entry === 'boolean') out[key] = entry
  }
  return out
}

function priceRecord(value: unknown): Record<string, ModelPriceOverride> {
  const out: Record<string, ModelPriceOverride> = {}
  for (const [key, entry] of Object.entries(recordOf(value))) {
    const raw = recordOf(entry)
    const price: ModelPriceOverride = {}
    if (typeof raw.input === 'number' && raw.input >= 0) price.input = raw.input
    if (typeof raw.output === 'number' && raw.output >= 0) price.output = raw.output
    if (typeof raw.cacheRead === 'number' && raw.cacheRead >= 0) price.cacheRead = raw.cacheRead
    if (Object.keys(price).length > 0) out[key] = price
  }
  return out
}

const TRANSPORTS = new Set<TransportId>(['native', 'openai-chat'])

function transportRecord(value: unknown): Record<string, TransportId> {
  const out: Record<string, TransportId> = {}
  for (const [key, entry] of Object.entries(recordOf(value))) {
    if (typeof entry === 'string' && TRANSPORTS.has(entry as TransportId)) {
      out[key] = entry as TransportId
    }
  }
  return out
}

function ruleList(value: unknown): ModelAccountRule[] {
  if (!Array.isArray(value)) return []
  const out: ModelAccountRule[] = []
  for (const entry of value) {
    const raw = recordOf(entry)
    const pattern = typeof raw.pattern === 'string' ? raw.pattern.trim() : ''
    const account = typeof raw.account === 'string' ? raw.account.trim() : ''
    if (pattern !== '' && account !== '') out.push({ pattern, account })
  }
  return out
}

const ACCOUNT_TIERS = new Set<AccountTier>(['free', 'tier1', 'tier2', 'tier3', 'custom'])

function cleanTier(value: unknown): AccountTier {
  return typeof value === 'string' && ACCOUNT_TIERS.has(value as AccountTier)
    ? (value as AccountTier)
    : 'custom'
}

function nonNegInt(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : fallback
}

function cleanQuotaConfig(value: unknown): AccountQuotaConfig {
  const raw = recordOf(value)
  const out: AccountQuotaConfig = {}
  if (typeof raw.rpm === 'number' && Number.isFinite(raw.rpm) && raw.rpm >= 0) out.rpm = Math.trunc(raw.rpm)
  if (typeof raw.rpd === 'number' && Number.isFinite(raw.rpd) && raw.rpd >= 0) out.rpd = Math.trunc(raw.rpd)
  if (typeof raw.tpm === 'number' && Number.isFinite(raw.tpm) && raw.tpm >= 0) out.tpm = Math.trunc(raw.tpm)
  if (typeof raw.tpd === 'number' && Number.isFinite(raw.tpd) && raw.tpd >= 0) out.tpd = Math.trunc(raw.tpd)
  if (typeof raw.monthlyUsd === 'number' && Number.isFinite(raw.monthlyUsd) && raw.monthlyUsd >= 0) {
    out.monthlyUsd = raw.monthlyUsd
  }
  return out
}

function cleanAccountList(value: unknown): AccountConfig[] {
  if (!Array.isArray(value)) return []
  const out: AccountConfig[] = []
  for (const entry of value) {
    const raw = recordOf(entry)
    const label = typeof raw.label === 'string' ? raw.label.trim() : undefined
    const apiKeyEnv = typeof raw.apiKeyEnv === 'string' ? raw.apiKeyEnv.trim() : undefined
    const apiKey = typeof raw.apiKey === 'string' ? raw.apiKey.trim() : undefined
    const quota = raw.quota === undefined
      ? { monthlyUsd: DEFAULT_MONTHLY_USD_QUOTA }
      : cleanQuotaConfig(raw.quota)
    out.push({
      ...(label === undefined ? {} : { label }),
      ...(apiKeyEnv === undefined ? {} : { apiKeyEnv }),
      ...(apiKey === undefined ? {} : { apiKey }),
      enabled: raw.enabled !== false,
      tier: cleanTier(raw.tier),
      priority: nonNegInt(raw.priority, 0),
      quota,
    })
  }
  return out
}

/** Resolve the effective matrix policy (enabled, tier, priority, quota) for an account label. */
export function accountPolicyFor(label: string, config: ResolvedConfig): ResolvedAccountPolicy {
  const clean = label.trim() || 'default'
  if (clean === 'default') {
    return {
      label: 'default',
      enabled: config.defaultAccountEnabled,
      tier: config.defaultAccountTier,
      priority: config.defaultAccountPriority,
      quota: config.defaultAccountQuota,
    }
  }
  const index = config.accounts.findIndex((account, i) => {
    const entryLabel = typeof account.label === 'string' && account.label.trim() !== ''
      ? account.label.trim()
      : `account-${i + 2}`
    return entryLabel === clean
  })
  if (index < 0) {
    return { label: clean, enabled: true, tier: 'custom', priority: 0, quota: {} }
  }
  const account = config.accounts[index]!
  return {
    label: clean,
    enabled: account.enabled !== false,
    tier: cleanTier(account.tier),
    priority: nonNegInt(account.priority, 0),
    quota: account.quota ?? {},
  }
}

/** Normalize a raw config (possibly bypassing schemastery) into request facts. */
export function resolveConfig(config: Config): ResolvedConfig {
  const apiKey = typeof config.apiKey === 'string' && config.apiKey.trim() !== ''
    ? config.apiKey.trim()
    : undefined
  const visibleModels = Array.isArray(config.visibleModels)
    ? config.visibleModels.filter((id): id is string => typeof id === 'string' && id !== '')
    : []
  const temperature = numberInRange(config.temperature, 0, 2)
  const topK = integerInRange(config.topK, 1, 1_000_000)
  const topP = numberInRange(config.topP, 0, 1)
  const minP = numberInRange(config.minP, 0, 1)
  const seed = integerInRange(config.seed, 0, 4_294_967_295)
  const repeatPenalty = numberInRange(config.repeatPenalty, 0, 2)
  const repeatLastN = integerInRange(config.repeatLastN, -1, 1_000_000)
  const numCtx = integerInRange(config.numCtx, 1, 10_000_000)
  const stop = nonEmptyStrings(config.stop)
  return {
    apiKeyEnv: typeof config.apiKeyEnv === 'string' && config.apiKeyEnv.trim() !== ''
      ? config.apiKeyEnv.trim()
      : DEFAULT_API_KEY_ENV,
    ...(apiKey === undefined ? {} : { apiKey }),
    apiBase: endpointOr(config.apiBase, 'apiBase', DEFAULT_API_BASE),
    openAiBase: endpointOr(config.openAiBase, 'openAiBase', DEFAULT_OPENAI_BASE),
    usageUrl: endpointOr(config.usageUrl, 'usageUrl', DEFAULT_USAGE_URL),
    balanceUrl: endpointOr(config.balanceUrl, 'balanceUrl', DEFAULT_BALANCE_URL),
    transport: config.transport === 'native' ? 'native' : 'openai-chat',
    modelTransports: transportRecord(config.modelTransports),
    requestTimeoutMs: positiveInt(config.requestTimeoutMs, 300_000),
    streamIdleTimeoutMs: positiveInt(config.streamIdleTimeoutMs, 300_000),
    attemptTimeoutMs: typeof config.attemptTimeoutMs === 'number'
      && Number.isInteger(config.attemptTimeoutMs)
      && config.attemptTimeoutMs >= 0
      && config.attemptTimeoutMs <= 3_600_000
      ? config.attemptTimeoutMs
      : 0,
    retryMaxRetries: typeof config.retryMaxRetries === 'number'
      && Number.isInteger(config.retryMaxRetries)
      && config.retryMaxRetries >= 0
      && config.retryMaxRetries <= 10
      ? config.retryMaxRetries
      : 0,
    retryBaseDelayMs: positiveInt(config.retryBaseDelayMs, 250),
    retryMaxDelayMs: positiveInt(config.retryMaxDelayMs, 2000),
    retryJitter: typeof config.retryJitter === 'number' && config.retryJitter >= 0 && config.retryJitter <= 1
      ? config.retryJitter
      : 0.2,
    visibleModels,
    showAllModels: config.showAllModels === true
      ? true
      : config.showAllModels === false ? false : visibleModels.length === 0,
    modelVisibility: booleanRecord(config.modelVisibility),
    manualModels: manualModelList(config.manualModels),
    modelOverrides: modelOverrideRecord(config.modelOverrides),
    modelOrder: Array.isArray(config.modelOrder)
      ? config.modelOrder.filter((id): id is string => typeof id === 'string' && id !== '')
      : [],
    filterModelsByPlan: config.filterModelsByPlan !== false,
    ...(typeof config.contextWindow === 'number'
      && Number.isInteger(config.contextWindow)
      && config.contextWindow > 0
      ? { contextWindow: config.contextWindow }
      : {}),
    contextWindowOverrides: numberRecord(config.contextWindowOverrides),
    ...(typeof config.maxOutputTokens === 'number'
      && Number.isInteger(config.maxOutputTokens)
      && config.maxOutputTokens >= 0
      ? { maxOutputTokens: config.maxOutputTokens }
      : {}),
    ...(temperature === undefined ? {} : { temperature }),
    ...(topK === undefined ? {} : { topK }),
    ...(topP === undefined ? {} : { topP }),
    ...(minP === undefined ? {} : { minP }),
    ...(seed === undefined ? {} : { seed }),
    ...(repeatPenalty === undefined ? {} : { repeatPenalty }),
    ...(repeatLastN === undefined ? {} : { repeatLastN }),
    ...(numCtx === undefined ? {} : { numCtx }),
    ...(typeof config.keepAlive === 'string' && config.keepAlive.trim() !== '' ? { keepAlive: config.keepAlive.trim() } : {}),
    ...(stop === undefined ? {} : { stop }),
    autoRefresh: config.autoRefresh !== false,
    refreshMinutes: typeof config.refreshMinutes === 'number'
      && Number.isInteger(config.refreshMinutes)
      && config.refreshMinutes >= 0
      && config.refreshMinutes <= 10_080
      ? config.refreshMinutes
      : 1440,
    accounts: cleanAccountList(config.accounts),
    defaultAccountEnabled: config.defaultAccountEnabled !== false,
    defaultAccountTier: cleanTier(config.defaultAccountTier),
    defaultAccountPriority: nonNegInt(config.defaultAccountPriority, 0),
    defaultAccountQuota: config.defaultAccountQuota === undefined
      ? { monthlyUsd: DEFAULT_MONTHLY_USD_QUOTA }
      : cleanQuotaConfig(config.defaultAccountQuota),
    modelAccountRules: ruleList(config.modelAccountRules),
    stickySession: config.stickySession !== false,
    activeAccount: typeof config.activeAccount === 'string' ? config.activeAccount : '',
    showSidebarQuota: config.showSidebarQuota === true,
    planLabel: typeof config.planLabel === 'string' ? config.planLabel.trim() : '',
    priceOverrides: priceRecord(config.priceOverrides),
    userAgent: typeof config.userAgent === 'string' && config.userAgent !== ''
      ? config.userAgent
      : DEFAULT_USER_AGENT,
  }
}
