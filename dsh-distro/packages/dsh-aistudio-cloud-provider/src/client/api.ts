export type TransportId = 'native' | 'openai-chat'

export interface PublicConfig {
  apiKeyEnv: string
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
  manualModels: ManualModel[]
  modelOverrides: Record<string, ModelOverride>
  modelOrder: readonly string[]
  filterModelsByPlan: boolean
  contextWindow: number | null
  contextWindowOverrides: Readonly<Record<string, number>>
  maxOutputTokens: number | null
  temperature: number | null
  topK: number | null
  topP: number | null
  minP: number | null
  seed: number | null
  repeatPenalty: number | null
  repeatLastN: number | null
  numCtx: number | null
  keepAlive: string
  stop: readonly string[]
  autoRefresh: boolean
  refreshMinutes: number
  accounts: ReadonlyArray<AccountMatrixConfig>
  defaultAccountEnabled: boolean
  defaultAccountTier: AccountTier
  defaultAccountPriority: number
  defaultAccountQuota: AccountQuotaConfig
  modelAccountRules: ReadonlyArray<{ pattern: string; account: string }>
  stickySession: boolean
  activeAccount: string
  showSidebarQuota: boolean
  planLabel: string
  priceOverrides: Readonly<Record<string, { input?: number; output?: number; cacheRead?: number }>>
  userAgent: string
}

export type AccountTier = 'free' | 'tier1' | 'tier2' | 'tier3' | 'custom'

export interface AccountQuotaConfig {
  rpm?: number
  rpd?: number
  tpm?: number
  tpd?: number
  monthlyUsd?: number
}

export interface AccountQuotaSnapshot {
  minuteRequests: number
  minuteTokens: number
  dayRequests: number
  dayTokens: number
  monthRequests: number
  monthTokens: number
  monthUsd: number
  quota: AccountQuotaConfig
  exceeded?: 'rpm' | 'rpd' | 'tpm' | 'tpd' | 'monthlyUsd'
  reason?: string
  resetsAt?: string
}

export interface AccountMatrixConfig {
  label: string
  apiKeyEnv: string
  enabled?: boolean
  tier?: AccountTier
  priority?: number
  quota?: AccountQuotaConfig
}

export interface RoutingTraceRow {
  at: number
  provider: string
  model: string
  account: string
  reason: 'rule' | 'sticky' | 'pinned' | 'default' | 'rotation'
  fallback: boolean
  ok: boolean
  error?: string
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

export interface ModelOverride {
  contextWindow?: number
  image?: boolean
  thinking?: boolean
  reasoningEfforts?: string[]
  defaultEffort?: string
  enabled?: boolean
}

export interface ModelRow {
  id: string
  name: string
  description: string
  transport: TransportId
  contextWindow: number
  maxTokens: number
  free: boolean
  cost: { input: number; output: number; cacheRead: number; free: boolean; priced: boolean }
  available: boolean
  input: readonly string[]
  reasoning: readonly string[]
  defaultReasoning: string | null
  tools: boolean
  visible: boolean
}

export interface UsageWindow {
  percentUsed: number
  resetsAt?: string
  status?: string
}

export interface UsageTotals {
  requests: number
  usd: number
  inputTokens: number
  cachedInputTokens: number
  outputTokens: number
}

export interface CreditBalance {
  includedRemaining: number
  includedAllowance: number
  purchased: number
  periodFrom?: string
  periodUntil?: string
}

export interface UsageReport {
  kind: 'credits' | 'legacy'
  credits?: CreditBalance
  legacy?: { fiveHour?: UsageWindow; weekly?: UsageWindow }
  windows: {
    d24?: UsageTotals
    d7?: UsageTotals
    d30?: UsageTotals
    session?: UsageTotals
    weekly?: UsageTotals
    monthly?: UsageTotals
  }
  byModel: Array<{ model: string } & UsageTotals>
  byWindow?: Partial<Record<'24h' | '7d' | '30d', Array<{ model: string } & UsageTotals>>>
  range: '24h' | '7d' | '30d'
}

export interface UsageState {
  report?: UsageReport
  error?: string
  checkedAt: number
  stale?: boolean
}

export interface AccountRow {
  label: string
  ref: string
  default: boolean
  enabled?: boolean
  tier?: AccountTier
  priority?: number
  quota?: AccountQuotaConfig
  quotaUsage?: AccountQuotaSnapshot | null
  configured: boolean
  source: string
  active: boolean
  coolingUntil: number
  mark: string
  usage: UsageState | null
}

export interface HostState {
  config: PublicConfig
  key: { configured: boolean; writable: boolean; source?: string }
  accounts: AccountRow[]
  models: ModelRow[]
  usage: UsageState | null
  routing: RoutingTraceRow[]
  revision?: number
}

export interface ServiceStatus {
  ok: boolean
  status: number | null
  latencyMs: number
  checkedAt: string
  error?: string
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...init,
    headers: {
      accept: 'application/json',
      ...(init?.body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(init?.headers ?? {}),
    },
  })
  const body = await response.json().catch(() => ({})) as { error?: string }
  if (!response.ok) throw new Error(body.error ?? `HTTP ${response.status}`)
  return body as T
}

export function fetchState(): Promise<HostState> {
  return call<HostState>('/dsh-aistudio/state')
}

export function fetchServiceStatus(): Promise<ServiceStatus> {
  return call<ServiceStatus>('/dsh-aistudio/status')
}

export function refreshState(): Promise<HostState> {
  return call<HostState>('/dsh-aistudio/refresh', { method: 'POST', body: '{}' })
}

export function refreshModels(): Promise<HostState> {
  return call<HostState>('/dsh-aistudio/models/refresh', { method: 'POST', body: '{}' })
}

export interface DiscoveryResult {
  base: string
  models: string[]
}

export function discoverModels(apiBase: string, apiKey: string): Promise<DiscoveryResult> {
  return call<DiscoveryResult>('/dsh-aistudio/discover', {
    method: 'POST',
    body: JSON.stringify({ apiBase, apiKey }),
  })
}

export function resetCooldowns(): Promise<{ ok: true }> {
  return call('/dsh-aistudio/cooldowns/reset', { method: 'POST', body: '{}' })
}

export function resetQuotas(): Promise<{ ok: true }> {
  return call('/dsh-aistudio/quotas/reset', { method: 'POST', body: '{}' })
}

export function saveConfig(patch: Record<string, unknown>): Promise<{ ok: true }> {
  return call('/dsh-aistudio/config', { method: 'POST', body: JSON.stringify({ patch }) })
}

export function fetchUsage(range: '24h' | '7d' | '30d'): Promise<UsageState> {
  return call(`/dsh-aistudio/usage?range=${encodeURIComponent(range)}`)
}

export interface UpdateStatus {
  packageName: string
  currentVersion: string
  latestVersion?: string
  latestCheckFailed: boolean
  updateAvailable: boolean
  profileName: string
  canAutoUpdate: boolean
  updatedVersion?: string
  restartRequired?: boolean
}

export function fetchUpdate(): Promise<UpdateStatus> {
  return call<UpdateStatus>('/dsh-aistudio/update')
}

export function installUpdate(): Promise<UpdateStatus> {
  return call<UpdateStatus>('/dsh-aistudio/update', {
    method: 'POST',
    headers: { 'x-dsh-plugin-update': '1' },
    body: '{}',
  })
}

export function saveKey(ref: string, key: string): Promise<{ ok: true }> {
  return call('/dsh-aistudio/key', { method: 'POST', body: JSON.stringify({ ref, key }) })
}

export function clearKey(ref: string): Promise<{ ok: true }> {
  return call('/dsh-aistudio/key/clear', { method: 'POST', body: JSON.stringify({ ref }) })
}

export interface TestResult {
  ok: boolean
  model: string
  provider: string
  latencyMs: number
  text?: string
  finish?: unknown
  error?: string
}

export interface ModelUsageRow {
  provider: string
  model: string
  sessions: number
  turns: number
  steps: number
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  cost: number
  priced: boolean
  partial: boolean
  free: boolean
  llmMs: number
  ttftMs: number
  ttftSteps: number
  decodeMs: number
}

export interface AnalyticsSummary {
  sessions: number
  requests: number
  tokens: number
  inputTokens: number
  outputTokens: number
  reasoningTokens: number | null
  cacheReadTokens: number
  cacheWriteTokens: number
  cost: number
  priced: boolean
  partial: boolean
  free: boolean
  avgTtftMs: number | null
  avgLatencyMs: number | null
  errors: number | null
  successRate: number | null
}

export interface DayUsageRow {
  date: string
  sessions: number
  requests: number
  tokens: number
  cost: number
  priced: boolean
  partial: boolean
  free: boolean
  avgTtftMs: number | null
}

export interface SessionUsageRow {
  id: string
  provider: string
  model: string
  at: number
  requests: number
  tokens: number
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  cost: number
  priced: boolean
  partial: boolean
  free: boolean
  avgTtftMs: number | null
  avgLatencyMs: number | null
}

export interface ModelRequestHeatmap {
  provider: string
  model: string
  total: number
  hours: number[]
  grid: number[][]
}

export interface AccountRequestHeatmap {
  account: string
  total: number
  errors: number
  avgLatencyMs: number | null
  avgTtftMs: number | null
  hours: number[]
  grid: number[][]
}

export interface RequestHeatmap {
  since: number
  total: number
  hours: number[]
  grid: number[][]
  firstAt: number | null
  lastAt: number | null
  models: ModelRequestHeatmap[]
  accounts: AccountRequestHeatmap[]
}

export interface AnalyticsReport {
  since: number
  scannedSessions: number
  matchedSessions: number
  models: ModelUsageRow[]
  summary: AnalyticsSummary
  days: DayUsageRow[]
  sessions: SessionUsageRow[]
  truncated?: boolean
  totalFiles?: number
  heatmap?: RequestHeatmap
}

export function fetchAnalytics(days = 30): Promise<AnalyticsReport> {
  return call(`/dsh-aistudio/analytics?days=${encodeURIComponent(String(days))}`)
}

export function testConnection(model: string): Promise<TestResult> {
  return call('/dsh-aistudio/test', { method: 'POST', body: JSON.stringify({ model }) })
}
