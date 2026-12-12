import type { AccountQuotaConfig, AccountTier, ManualModel, ModelOverride, ModelPriceOverride, TransportId } from './config.ts'

const TRANSPORTS = new Set<TransportId>(['native', 'openai-chat'])

const CREDENTIAL_REF_PATTERN = /^(GEMINI|GOOGLE|AISTUDIO)_[A-Z0-9_]+$/
const ACCOUNT_TIERS = new Set<AccountTier>(['free', 'tier1', 'tier2', 'tier3', 'custom'])

export function cleanAccountTier(value: unknown): AccountTier {
  return typeof value === 'string' && ACCOUNT_TIERS.has(value as AccountTier)
    ? (value as AccountTier)
    : 'custom'
}

export function cleanAccountQuota(value: unknown): AccountQuotaConfig {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  const raw = value as Record<string, unknown>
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

/** The plugin may read and write only its own credential namespace. */
export function normalizeCredentialRef(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const ref = value.trim()
  return CREDENTIAL_REF_PATTERN.test(ref) ? ref : undefined
}

export function isCredentialRef(value: unknown): value is string {
  return normalizeCredentialRef(value) !== undefined
}

export interface CleanAccount {
  label: string
  apiKeyEnv: string
  enabled: boolean
  tier: AccountTier
  priority: number
  quota: AccountQuotaConfig
}

export function cleanAccounts(value: unknown): CleanAccount[] {
  if (!Array.isArray(value)) return []
  const out: CleanAccount[] = []
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue
    const record = entry as Record<string, unknown>
    const label = typeof record.label === 'string' ? record.label.trim() : ''
    const apiKeyEnv = typeof record.apiKeyEnv === 'string' ? record.apiKeyEnv.trim() : ''
    if (label === '' && apiKeyEnv === '') continue
    const priority = typeof record.priority === 'number' && Number.isFinite(record.priority) && record.priority >= 0
      ? Math.trunc(record.priority)
      : 0
    out.push({
      label: label === '' ? `account-${out.length + 2}` : label,
      apiKeyEnv,
      enabled: record.enabled !== false,
      tier: cleanAccountTier(record.tier),
      priority,
      quota: record.quota === undefined ? { monthlyUsd: 10 } : cleanAccountQuota(record.quota),
    })
  }
  return out
}

export function cleanStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string' && entry !== '')
    : []
}

export function cleanModelAccountRules(value: unknown): Array<{ pattern: string; account: string }> {
  if (!Array.isArray(value)) return []
  const out: Array<{ pattern: string; account: string }> = []
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue
    const record = entry as Record<string, unknown>
    const pattern = typeof record.pattern === 'string' ? record.pattern.trim() : ''
    const account = typeof record.account === 'string' ? record.account.trim() : ''
    if (pattern === '' || account === '') continue
    out.push({ pattern, account })
  }
  return out
}

export function cleanManualModels(value: unknown): ManualModel[] {
  if (!Array.isArray(value)) return []
  const out: ManualModel[] = []
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue
    const record = entry as Record<string, unknown>
    const id = typeof record.id === 'string' ? record.id.trim() : ''
    if (id === '' || id.includes('..') || !/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/.test(id)) continue
    const efforts = Array.isArray(record.reasoningEfforts)
      ? record.reasoningEfforts.filter((item): item is string => typeof item === 'string' && item.trim() !== '')
      : undefined
    const thinking = typeof record.thinking === 'boolean' ? record.thinking : undefined
    const normalizedEfforts = thinking === true && (efforts === undefined || efforts.length === 0)
      ? ['off', 'high']
      : thinking === false ? [] : efforts
    out.push({
      id,
      enabled: record.enabled !== false,
      ...(typeof record.name === 'string' && record.name.trim() !== '' ? { name: record.name.trim() } : {}),
      ...(typeof record.contextWindow === 'number' && Number.isInteger(record.contextWindow) && record.contextWindow > 0
        ? { contextWindow: record.contextWindow }
        : {}),
      ...(typeof record.maxTokens === 'number' && Number.isInteger(record.maxTokens) && record.maxTokens > 0
        ? { maxTokens: record.maxTokens }
        : {}),
      ...(typeof record.image === 'boolean' ? { image: record.image } : {}),
      ...(thinking === undefined ? {} : { thinking }),
      ...(normalizedEfforts === undefined ? {} : { reasoningEfforts: normalizedEfforts }),
      ...(typeof record.defaultReasoning === 'string' && record.defaultReasoning.trim() !== ''
        ? { defaultReasoning: record.defaultReasoning.trim() }
        : {}),
      ...(typeof record.tools === 'boolean' ? { tools: record.tools } : {}),
    })
  }
  return out
}

export function cleanModelOverrides(value: unknown): Record<string, ModelOverride> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  const out: Record<string, ModelOverride> = {}
  for (const [id, entry] of Object.entries(value)) {
    if (id === '' || id.includes('..') || typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue
    const record = entry as Record<string, unknown>
    const efforts = Array.isArray(record.reasoningEfforts)
      ? record.reasoningEfforts.filter((item): item is string => typeof item === 'string' && item.trim() !== '')
      : undefined
    const thinking = typeof record.thinking === 'boolean' ? record.thinking : undefined
    const normalizedEfforts = thinking === true && (efforts === undefined || efforts.length === 0)
      ? ['off', 'high']
      : thinking === false ? [] : efforts
    const outEntry: ModelOverride = {
      ...(typeof record.contextWindow === 'number' && Number.isInteger(record.contextWindow) && record.contextWindow > 0
        ? { contextWindow: record.contextWindow }
        : {}),
      ...(typeof record.image === 'boolean' ? { image: record.image } : {}),
      ...(thinking === undefined ? {} : { thinking }),
      ...(normalizedEfforts === undefined ? {} : { reasoningEfforts: normalizedEfforts }),
      ...(typeof record.defaultEffort === 'string' && record.defaultEffort.trim() !== ''
        ? { defaultEffort: record.defaultEffort.trim() }
        : {}),
      ...(typeof record.enabled === 'boolean' ? { enabled: record.enabled } : {}),
    }
    if (Object.keys(outEntry).length > 0) out[id] = outEntry
  }
  return out
}

export function cleanBooleanRecord(value: unknown): Record<string, boolean> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  const out: Record<string, boolean> = {}
  for (const [key, entry] of Object.entries(value)) if (typeof entry === 'boolean') out[key] = entry
  return out
}

export function cleanNumberRecord(value: unknown): Record<string, number> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  const out: Record<string, number> = {}
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'number' && Number.isInteger(entry) && entry > 0) out[key] = entry
  }
  return out
}

export function cleanTransports(value: unknown): Record<string, TransportId> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  const out: Record<string, TransportId> = {}
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string' && TRANSPORTS.has(entry as TransportId)) out[key] = entry as TransportId
  }
  return out
}

export function cleanPrices(value: unknown): Record<string, ModelPriceOverride> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  const out: Record<string, ModelPriceOverride> = {}
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue
    const raw = entry as Record<string, unknown>
    const price: ModelPriceOverride = {}
    if (typeof raw.input === 'number' && raw.input >= 0) price.input = raw.input
    if (typeof raw.output === 'number' && raw.output >= 0) price.output = raw.output
    if (typeof raw.cacheRead === 'number' && raw.cacheRead >= 0) price.cacheRead = raw.cacheRead
    if (Object.keys(price).length > 0) out[key] = price
  }
  return out
}
