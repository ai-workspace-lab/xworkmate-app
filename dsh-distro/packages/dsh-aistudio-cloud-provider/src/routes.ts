import type { IncomingMessage, ServerResponse } from 'node:http'

import type { Context } from '@deepseek-ai/cordis'
import { credentialRef, type CredentialProvider } from '@deepseek-ai/dsh-credentials'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type { WebRoute, WebServer } from '@deepseek-ai/dsh-host-webserver'
import { ReasoningEffortId, type GenerateOptions } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-settings'

import type { OllamaCloudAdapter } from './adapter.ts'
import { bestEffortFailed } from './best-effort.ts'
import { readModelAnalytics, type AnalyticsReport } from './analytics.ts'
import {
  clearCatalogCache,
  effectiveModel,
  modelAvailable,
  modelVisible,
  refreshCatalog,
} from './catalog.ts'
import { accountPolicyFor, NS, type Config, type ResolvedConfig } from './config.ts'
import type { KeyPool } from './credentials.ts'
import { discoverModels } from './discovery.ts'
import { checkEndpoint } from './endpoints.ts'
import { priceFor } from './pricing.ts'
import { authorityHostname, isLocalHostname } from './local-host.ts'
import { PROVIDER } from './provider-ids.ts'
import type { RequestHeatmap } from './request-log.ts'
import { createRouteGuard } from './route-guard.ts'
import { publicConfig } from './routes-public.ts'
import { clearStatusCache, probeService, probeServiceCached } from './status.ts'
import {
  cleanAccountQuota,
  cleanAccounts,
  cleanAccountTier,
  cleanBooleanRecord,
  cleanModelAccountRules,
  cleanManualModels,
  cleanModelOverrides,
  cleanNumberRecord,
  cleanPrices,
  cleanStringArray,
  cleanTransports,
  isCredentialRef,
  normalizeCredentialRef,
} from './routes-values.ts'
import { safeErrorMessage } from './sanitize.ts'
import type { UsageRange, UsageReader } from './usage.ts'

const MAX_BODY_BYTES = 256 * 1024

export interface RouteDeps {
  readonly config: () => ResolvedConfig
  readonly adapter: OllamaCloudAdapter
  readonly pool: KeyPool
  readonly usage: UsageReader
  readonly analytics?: (days: number) => Promise<AnalyticsReport>
  readonly heatmap?: (days: number) => Promise<RequestHeatmap>
  readonly refreshTui?: () => void
  /** Test seam; defaults to verifying the cookie against the host API. */
  readonly verifyDesktop?: (req: IncomingMessage) => Promise<boolean>
  /** Same verifier for private reads; falls back to `verifyDesktop`. */
  readonly verifyHost?: (req: IncomingMessage) => Promise<boolean>
  /** Test seam for unsaved-endpoint discovery. */
  readonly discoveryFetch?: typeof fetch
}

type UsageValue = Awaited<ReturnType<UsageReader['read']>> | null

function json(res: ServerResponse, status: number, value: unknown): void {
  const safe = typeof value === 'object' && value !== null && !Array.isArray(value)
    && typeof (value as { error?: unknown }).error === 'string'
    ? { ...value, error: safeErrorMessage((value as { error: string }).error) }
    : value
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(safe))
}

function sourceHost(value: string | undefined): string | undefined {
  if (value === undefined || value === '') return undefined
  try {
    return new URL(value).host
  } catch {
    return undefined
  }
}

/**
 * The Desktop renderer runs on `dsh-app://app`. Its host fetch has no Origin
 * or Referer, but it carries the host auth cookie and the desktop user agent.
 * The names alone are not proof: verify the cookie against the host's own
 * authenticated API, which rejects forged values with 401/403.
 */
function desktopShellRequest(req: IncomingMessage): boolean {
  const agent = req.headers['user-agent'] ?? ''
  const cookie = req.headers.cookie ?? ''
  return agent.includes('@deepseek-ai/dsh-desktop/') && cookie.includes('dsh-auth-')
}

export function localVerificationOrigin(req: Pick<IncomingMessage, 'socket'>): string | undefined {
  const port = req.socket.localPort
  if (port === undefined || port <= 0) return undefined
  const secure = (req.socket as { encrypted?: boolean }).encrypted === true
  return `${secure ? 'https' : 'http'}://127.0.0.1:${port}`
}

export async function defaultVerifyHost(req: IncomingMessage): Promise<boolean> {
  const localOrigin = localVerificationOrigin(req)
  const cookie = req.headers.cookie
  if (localOrigin === undefined || cookie === undefined || cookie === '') return false
  try {
    // Never build this URL from the request Host: that turns the verifier into
    // an SSRF/cookie-exfiltration primitive under DNS rebinding.
    const response = await fetch(`${localOrigin}/api/version`, {
      headers: { cookie, accept: 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(2_500),
    })
    await response.body?.cancel()
    if (response.status >= 300 && response.status < 400) return false
    if (response.status === 401 || response.status === 403 || response.status >= 500) return false

    // Anonymous control probe: confirm that the endpoint is actually auth-protected.
    // Both 200 (auth success) and 404 (route absent behind auth) require the anonymous probe
    // to fail with 401 or 403. If a public or synthetic host returns 200 or 404 to anyone,
    // a forged cookie cannot be verified and must fail closed.
    const anonymous = await fetch(`${localOrigin}/api/version`, {
      headers: { accept: 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(2_500),
    })
    await anonymous.body?.cancel()
    if (anonymous.status !== 401 && anonymous.status !== 403) {
      return false
    }

    return (response.status >= 200 && response.status < 300) || response.status === 404
  } catch {
    return false
  }
}

/**
 * Write routes must prove a same-origin browser context. A LAN bridge that
 * rewrites Host and socket to loopback would otherwise let any non-browser
 * client write keys and settings without an Origin. Fail closed when neither
 * Origin nor Referer is present.
 */
function writeSourceError(req: IncomingMessage): string | undefined {
  const host = req.headers.host
  if (host === undefined || host === '') return 'request host required'
  const origin = req.headers.origin
  if (origin !== undefined && origin !== '') {
    return sourceHost(origin) === host ? undefined : 'cross-origin request refused'
  }
  const referer = req.headers.referer
  if (referer === undefined || referer === '') return 'request origin required'
  return sourceHost(referer) === host ? undefined : 'cross-origin request refused'
}

function allowedOrigin(req: IncomingMessage): boolean {
  const source = req.headers.origin ?? req.headers.referer
  if (source === undefined || source === '') return true
  try {
    const parsed = new URL(source)
    const host = req.headers.host
    if (host !== undefined && parsed.host === host) return true
    return parsed.hostname === '127.0.0.1'
      || parsed.hostname === 'localhost'
      || parsed.hostname === '::1'
      || parsed.hostname === '[::1]'
  } catch {
    return false
  }
}

/**
 * DNS rebinding keeps the browser's `Host` pointing at the attacker's name
 * while the socket reaches loopback. Write endpoints accept only a literal
 * loopback Host.
 */
function trustedHost(req: IncomingMessage): boolean {
  const hostname = authorityHostname(req.headers.host)
  return hostname !== undefined && isLocalHostname(hostname)
}

function loopbackHost(req: IncomingMessage): boolean {
  const host = req.headers.host
  if (host === undefined || host === '') return false
  try {
    const hostname = new URL(`http://${host}`).hostname
    return hostname === '127.0.0.1'
      || hostname === 'localhost'
      || hostname === '::1'
      || hostname === '[::1]'
  } catch {
    return false
  }
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > MAX_BODY_BYTES) throw new Error('payload too large')
    chunks.push(buffer)
  }
  if (size === 0) return {}
  const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('body must be a JSON object')
  }
  return parsed as Record<string, unknown>
}

async function requirePost(
  req: IncomingMessage,
  res: ServerResponse,
  verifyHost: (req: IncomingMessage) => Promise<boolean>,
): Promise<boolean> {
  if (req.method !== 'POST') {
    json(res, 405, { error: 'POST required' })
    return false
  }
  if (!loopbackHost(req)) {
    json(res, 403, { error: 'non-loopback Host refused' })
    return false
  }
  const remote = req.socket.remoteAddress ?? ''
  const loopback = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1'
  if (!loopback) {
    json(res, 403, { error: 'write endpoints are restricted to the local machine' })
    return false
  }
  if (!desktopShellRequest(req)) {
    const sourceError = writeSourceError(req)
    if (sourceError !== undefined) {
      json(res, 403, { error: sourceError })
      return false
    }
  }
  if (!(await verifyHost(req))) {
    json(res, 403, { error: 'authentication required' })
    return false
  }
  const type = req.headers['content-type'] ?? ''
  if (!type.includes('application/json')) {
    json(res, 415, { error: 'application/json required' })
    return false
  }
  return true
}

interface SettingsService {
  describe?: (options?: { redactSecrets?: boolean }) => Array<{ ns: string; revision?: number }>
  mutate?: (
    ns: string,
    ops: Array<{ op: 'set' | 'unset'; path: string[]; value?: unknown }>,
    revision?: number,
  ) => Promise<void>
  writable?: boolean
}

function getSettings(ctx: Context): SettingsService | undefined {
  return ctx.get('settings') as SettingsService | undefined
}

function getCredentials(ctx: Context): CredentialProvider | undefined {
  return ctx.get('credentials') as CredentialProvider | undefined
}

function settingsRevision(ctx: Context): number | undefined {
  try {
    return getSettings(ctx)?.describe?.({ redactSecrets: true })
      .find((row) => row.ns === NS)?.revision
  } catch {
    return undefined
  }
}

/**
 * Writes are limited to this plugin's credential namespace. Without this
 * allowlist any same-origin caller could overwrite or unset another plugin's
 * key in the shared credential store.
 */
function canWriteCredentialRef(config: ResolvedConfig, ref: string): boolean {
  if (!isCredentialRef(ref)) return false
  if (ref === config.apiKeyEnv) return true
  for (const account of config.accounts) {
    if (typeof account.apiKeyEnv === 'string' && account.apiKeyEnv.trim() === ref) return true
  }
  return false
}

function configOps(patch: Record<string, unknown>): Array<{ op: 'set' | 'unset'; path: string[]; value?: unknown }> {
  const ops: Array<{ op: 'set' | 'unset'; path: string[]; value?: unknown }> = []
  const set = (field: keyof Config, value: unknown): void => {
    if (value === null || value === undefined) ops.push({ op: 'unset', path: [field] })
    else ops.push({ op: 'set', path: [field], value })
  }
  if ('apiKeyEnv' in patch) {
    if (patch.apiKeyEnv === null || patch.apiKeyEnv === undefined) {
      set('apiKeyEnv', undefined)
    } else if (typeof patch.apiKeyEnv === 'string' && patch.apiKeyEnv.trim() === '') {
      set('apiKeyEnv', '')
    } else {
      const ref = normalizeCredentialRef(patch.apiKeyEnv)
      if (ref === undefined) throw new Error('invalid credential reference')
      set('apiKeyEnv', ref)
    }
  }
  for (const field of ['apiBase', 'openAiBase', 'usageUrl', 'balanceUrl'] as const) {
    if (!(field in patch)) continue
    const raw = patch[field]
    if (raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '')) {
      set(field, undefined)
      continue
    }
    const checked = checkEndpoint(field, raw)
    if (!checked.ok) throw new Error(checked.error)
    set(field, checked.value)
  }
  if ('transport' in patch) set('transport', patch.transport)
  if ('modelTransports' in patch) set('modelTransports', cleanTransports(patch.modelTransports))
  if ('requestTimeoutMs' in patch) set('requestTimeoutMs', patch.requestTimeoutMs)
  if ('streamIdleTimeoutMs' in patch) set('streamIdleTimeoutMs', patch.streamIdleTimeoutMs)
  if ('attemptTimeoutMs' in patch) set('attemptTimeoutMs', patch.attemptTimeoutMs)
  if ('retryMaxRetries' in patch) set('retryMaxRetries', patch.retryMaxRetries)
  if ('retryBaseDelayMs' in patch) set('retryBaseDelayMs', patch.retryBaseDelayMs)
  if ('retryMaxDelayMs' in patch) set('retryMaxDelayMs', patch.retryMaxDelayMs)
  if ('retryJitter' in patch) set('retryJitter', patch.retryJitter)
  if ('visibleModels' in patch) set('visibleModels', cleanStringArray(patch.visibleModels))
  if ('showAllModels' in patch) set('showAllModels', patch.showAllModels === true)
  if ('modelVisibility' in patch) set('modelVisibility', cleanBooleanRecord(patch.modelVisibility))
  if ('manualModels' in patch) set('manualModels', cleanManualModels(patch.manualModels))
  if ('modelOrder' in patch) set('modelOrder', cleanStringArray(patch.modelOrder))
  if ('modelOverrides' in patch) set('modelOverrides', cleanModelOverrides(patch.modelOverrides))
  if ('filterModelsByPlan' in patch) set('filterModelsByPlan', patch.filterModelsByPlan === true)
  if ('contextWindow' in patch) set('contextWindow', patch.contextWindow)
  if ('contextWindowOverrides' in patch) {
    set('contextWindowOverrides', cleanNumberRecord(patch.contextWindowOverrides))
  }
  if ('maxOutputTokens' in patch) set('maxOutputTokens', patch.maxOutputTokens)
  if ('temperature' in patch) set('temperature', patch.temperature)
  if ('topK' in patch) set('topK', patch.topK)
  if ('topP' in patch) set('topP', patch.topP)
  if ('minP' in patch) set('minP', patch.minP)
  if ('seed' in patch) set('seed', patch.seed)
  if ('repeatPenalty' in patch) set('repeatPenalty', patch.repeatPenalty)
  if ('repeatLastN' in patch) set('repeatLastN', patch.repeatLastN)
  if ('numCtx' in patch) set('numCtx', patch.numCtx)
  if ('keepAlive' in patch) set('keepAlive', patch.keepAlive)
  if ('stop' in patch) set('stop', cleanStringArray(patch.stop))
  if ('autoRefresh' in patch) set('autoRefresh', patch.autoRefresh === true)
  if ('refreshMinutes' in patch) set('refreshMinutes', patch.refreshMinutes)
  if ('accounts' in patch) {
    const accounts = cleanAccounts(patch.accounts)
    for (const account of accounts) {
      if (account.apiKeyEnv !== '' && !isCredentialRef(account.apiKeyEnv)) {
        throw new Error('invalid credential reference')
      }
    }
    set('accounts', accounts)
  }
  if ('defaultAccountEnabled' in patch) set('defaultAccountEnabled', patch.defaultAccountEnabled === true)
  if ('defaultAccountTier' in patch) set('defaultAccountTier', cleanAccountTier(patch.defaultAccountTier))
  if ('defaultAccountPriority' in patch) {
    const p = typeof patch.defaultAccountPriority === 'number' && Number.isFinite(patch.defaultAccountPriority)
      ? Math.max(0, Math.trunc(patch.defaultAccountPriority))
      : 0
    set('defaultAccountPriority', p)
  }
  if ('defaultAccountQuota' in patch) set('defaultAccountQuota', cleanAccountQuota(patch.defaultAccountQuota))
  if ('modelAccountRules' in patch) set('modelAccountRules', cleanModelAccountRules(patch.modelAccountRules))
  if ('stickySession' in patch) set('stickySession', patch.stickySession === true)
  if ('activeAccount' in patch) set('activeAccount', patch.activeAccount)
  if ('showSidebarQuota' in patch) set('showSidebarQuota', patch.showSidebarQuota === true)
  if ('planLabel' in patch) set('planLabel', patch.planLabel)
  if ('priceOverrides' in patch) set('priceOverrides', cleanPrices(patch.priceOverrides))
  if ('userAgent' in patch) set('userAgent', patch.userAgent)
  return ops
}

async function buildState(ctx: Context, deps: RouteDeps): Promise<Record<string, unknown>> {
  const config = deps.config()
  const credentials = getCredentials(ctx)
  let keyInfo: { configured: boolean; writable: boolean; source?: string } = {
    configured: false,
    writable: false,
  }
  if (credentials !== undefined) {
    try {
      const info = await credentials.describe(credentialRef(config.apiKeyEnv))
      keyInfo = {
        configured: info.configured,
        writable: info.writable,
        ...(info.source === undefined ? {} : { source: info.source }),
      }
    } catch (error) {
      // An invalid reference is reported as unconfigured.
      bestEffortFailed('primary credential describe failed', error)
    }
  }

  const resolved = await deps.pool.resolveAll(PROVIDER).catch((err: unknown) => { bestEffortFailed('pool.resolveAll', err); return [] })
  if (!keyInfo.configured) keyInfo = { ...keyInfo, configured: resolved.length > 0 }

  const usageByKey = new Map<string, UsageValue>()
  await Promise.all([...new Set(resolved.map((entry) => entry.key))].map(async (key) => {
    usageByKey.set(key, (await deps.usage.read(key)) ?? null)
  }))
  const usageByLabel = new Map<string, UsageValue>()
  for (const entry of resolved) usageByLabel.set(entry.label ?? 'default', usageByKey.get(entry.key) ?? null)

  const slots = [
    { label: 'default', ref: config.apiKeyEnv, default: true },
    ...config.accounts.map((account, index) => ({
      label: typeof account.label === 'string' && account.label.trim() !== ''
        ? account.label.trim()
        : `account-${index + 2}`,
      ref: typeof account.apiKeyEnv === 'string' ? account.apiKeyEnv.trim() : '',
      default: false,
    })),
  ]
  let activeLabel = ''
  for (const entry of resolved) {
    const label = entry.label ?? 'default'
    const policy = accountPolicyFor(label, config)
    if (!policy.enabled) continue
    if (deps.adapter.accountHealth(entry.key) !== undefined) continue
    const snap = deps.adapter.accountQuota(entry.key, policy.quota)
    if (snap.exceeded !== undefined) continue
    activeLabel = label
    break
  }
  const keyByLabel = new Map(resolved.map((entry) => [entry.label ?? 'default', entry]))
  const accounts: Array<Record<string, unknown>> = []
  for (const slot of slots) {
    let configured = false
    let source = ''
    if (slot.ref !== '' && credentials !== undefined) {
      try {
        const info = await credentials.describe(credentialRef(slot.ref))
        configured = info.configured
        source = info.source ?? ''
      } catch (error) {
        // An invalid reference is reported as unconfigured.
        bestEffortFailed('account credential describe failed', error)
      }
    }
    const hit = keyByLabel.get(slot.label)
    if (!configured && hit !== undefined) {
      configured = true
      source = hit.source
    }
    const policy = accountPolicyFor(slot.label, config)
    const health = hit === undefined ? undefined : deps.adapter.accountHealth(hit.key)
    const quotaUsage = hit === undefined ? null : deps.adapter.accountQuota(hit.key, policy.quota)
    accounts.push({
      ...slot,
      enabled: policy.enabled,
      tier: policy.tier,
      priority: policy.priority,
      quota: policy.quota,
      quotaUsage,
      configured,
      source,
      active: activeLabel === slot.label,
      coolingUntil: health?.coolingUntil ?? 0,
      mark: health?.reason ?? (quotaUsage?.reason ?? ''),
      usage: hit === undefined ? null : usageByLabel.get(slot.label) ?? null,
    })
  }

  let models: Array<Record<string, unknown>> = []
  try {
    const listed = await deps.adapter.listModels(PROVIDER, { unfiltered: true })
    models = listed.map((model) => {
      const meta = effectiveModel(model.id, config)
      return {
        id: model.id,
        name: model.name,
        description: model.description ?? '',
        transport: meta.transport,
        contextWindow: meta.contextWindow,
        maxTokens: meta.maxTokens,
        free: meta.free,
        cost: priceFor(model.id, config.priceOverrides),
        available: modelAvailable(model.id, config),
        input: meta.input,
        reasoning: meta.reasoning,
        defaultReasoning: meta.defaultReasoning ?? null,
        tools: meta.tools,
        visible: modelVisible(model.id, config),
      }
    })
  } catch {
    models = []
  }

  const displayEntry = resolved.find((entry) => (entry.label ?? 'default') === activeLabel) ?? resolved[0]
  const usage = displayEntry === undefined
    ? null
    : usageByLabel.get(displayEntry.label ?? 'default') ?? null
  return {
    config: publicConfig(config),
    key: keyInfo,
    accounts,
    models,
    usage: usage ?? null,
    routing: deps.adapter.routingTrace(),
    revision: settingsRevision(ctx),
  }
}

async function refreshAndState(ctx: Context, deps: RouteDeps, res: ServerResponse): Promise<void> {
  try {
    json(res, 200, await buildState(ctx, deps))
  } catch (error) {
    json(res, 500, { error: error instanceof Error ? error.message : 'state failed' })
  }
}

/** Register the Host HTTP surface consumed by the browser settings page. */
export function applyRoutes(ctx: Context, web: WebServer, deps: RouteDeps): void {
  const disposers: Array<() => void> = []
  const verifyHost = deps.verifyHost ?? deps.verifyDesktop ?? defaultVerifyHost
  const route = (path: string, handler: WebRoute['handler']): void => {
    disposers.push(web.register({ kind: 'exact', path, handler }))
  }
  const refreshGuard = createRouteGuard(2_000)
  const modelsGuard = createRouteGuard(2_000)
  const discoverGuard = createRouteGuard(1_000)
  const testGuard = createRouteGuard(2_000)
  const readOnly = (req: IncomingMessage, res: ServerResponse): boolean => {
    if (req.method !== 'GET') {
      json(res, 405, { error: 'GET required' })
      return false
    }
    if (!trustedHost(req)) {
      json(res, 403, { error: 'non-local Host refused' })
      return false
    }
    if (!allowedOrigin(req)) {
      json(res, 403, { error: 'cross-origin request refused' })
      return false
    }
    return true
  }
  const privateRead = async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    if (!readOnly(req, res)) return false
    if (!(await verifyHost(req))) {
      json(res, 403, { error: 'authentication required' })
      return false
    }
    return true
  }

  route('/dsh-aistudio/state', async (req, res) => {
    if (!(await privateRead(req, res))) return
    await refreshAndState(ctx, deps, res)
  })

  route('/dsh-aistudio/health', async (req, res) => {
    if (!readOnly(req, res)) return
    try {
      const config = deps.config()
      let providerError: string | undefined
      const models = await deps.adapter.listModels(PROVIDER, { unfiltered: true }).catch((err: unknown) => {
        providerError = err instanceof Error ? err.message : String(err)
        bestEffortFailed('health:listModels', err)
        return []
      })
      json(res, 200, {
        ok: !providerError,
        providers: [PROVIDER],
        accounts: config.accounts.length + 1,
        models: models.length,
        ...(providerError ? { providerError } : {}),
      })
    } catch (error) {
      json(res, 500, { error: error instanceof Error ? error.message : 'health failed' })
    }
  })

  route('/dsh-aistudio/status', async (req, res) => {
    if (!readOnly(req, res)) return
    try {
      const apiKey = await deps.pool.resolve(PROVIDER).then((entry) => entry.key).catch(() => undefined)
      json(res, 200, await probeServiceCached(deps.config(), fetch, Date.now, apiKey))
    } catch (error) {
      json(res, 200, {
        ok: false,
        status: null,
        latencyMs: 0,
        checkedAt: new Date().toISOString(),
        error: error instanceof Error ? error.message : 'status failed',
      })
    }
  })

  route('/dsh-aistudio/analytics', async (req, res) => {
    if (!(await privateRead(req, res))) return
    const url = new URL(req.url ?? '/', 'http://localhost')
    const requested = Number(url.searchParams.get('days') ?? '30')
    const days = Number.isFinite(requested) ? Math.max(1, Math.min(365, Math.trunc(requested))) : 30
    try {
      const report = deps.analytics === undefined
        ? await readModelAnalytics(days, deps.config().priceOverrides)
        : await deps.analytics(days)
      const heatmap = deps.heatmap === undefined ? undefined : await deps.heatmap(days)
      json(res, 200, heatmap === undefined ? report : { ...report, heatmap })
    } catch (error) {
      json(res, 500, { error: error instanceof Error ? error.message : 'analytics failed' })
    }
  })

  route('/dsh-aistudio/usage', async (req, res) => {
    if (!(await privateRead(req, res))) return
    const url = new URL(req.url ?? '/', 'http://localhost')
    const raw = url.searchParams.get('range') ?? '7d'
    const range: UsageRange = raw === '24h' || raw === '30d' ? raw : '7d'
    try {
      const result = await deps.usage.usage(range)
      json(res, 200, result ?? { error: 'usage unavailable', checkedAt: Date.now() })
    } catch (error) {
      json(res, 500, { error: error instanceof Error ? error.message : 'usage failed' })
    }
  })

  route('/dsh-aistudio/balance', async (req, res) => {
    if (!(await privateRead(req, res))) return
    try {
      const result = await deps.usage.read()
      json(res, 200, result ?? { error: 'balance unavailable', checkedAt: Date.now() })
    } catch (error) {
      json(res, 500, { error: error instanceof Error ? error.message : 'balance failed' })
    }
  })

  route('/dsh-aistudio/cooldowns/reset', async (req, res) => {
    if (!(await requirePost(req, res, verifyHost))) return
    deps.adapter.clearCooldowns?.()
    json(res, 200, { ok: true })
  })

  route('/dsh-aistudio/quotas/reset', async (req, res) => {
    if (!(await requirePost(req, res, verifyHost))) return
    deps.adapter.resetQuotas?.()
    json(res, 200, { ok: true })
  })

  route('/dsh-aistudio/config', async (req, res) => {
    if (!(await requirePost(req, res, verifyHost))) return
    const settings = getSettings(ctx)
    if (settings?.mutate === undefined) {
      json(res, 503, { error: 'settings service unavailable' })
      return
    }
    if (settings.writable === false) {
      json(res, 403, { error: 'settings are read-only' })
      return
    }
    try {
      const body = await readJson(req)
      const patch = typeof body.patch === 'object' && body.patch !== null && !Array.isArray(body.patch)
        ? body.patch as Record<string, unknown>
        : body
      let ops: ReturnType<typeof configOps>
      try {
        ops = configOps(patch)
      } catch (error) {
        json(res, 400, { error: error instanceof Error ? error.message : 'invalid patch' })
        return
      }
      if (ops.length === 0) {
        json(res, 400, { error: 'no known fields in patch' })
        return
      }
      await settings.mutate(NS, ops, settingsRevision(ctx))
      deps.usage.clear()
      deps.refreshTui?.()
      json(res, 200, { ok: true })
    } catch (error) {
      json(res, 500, { error: error instanceof Error ? error.message : 'config write failed' })
    }
  })

  route('/dsh-aistudio/key', async (req, res) => {
    if (!(await requirePost(req, res, verifyHost))) return
    const credentials = getCredentials(ctx)
    if (credentials === undefined) {
      json(res, 503, { error: 'credentials service unavailable' })
      return
    }
    try {
      const body = await readJson(req)
      const refName = typeof body.ref === 'string' && body.ref.trim() !== ''
        ? body.ref.trim()
        : deps.config().apiKeyEnv
      if (!canWriteCredentialRef(deps.config(), refName)) {
        json(res, 400, { error: 'unknown credential reference' })
        return
      }
      const key = typeof body.key === 'string' ? body.key.trim() : ''
      if (key === '') {
        json(res, 400, { error: 'key is required' })
        return
      }
      await credentials.set(credentialRef(refName), key)
      json(res, 200, { ok: true, ref: refName })
    } catch (error) {
      json(res, 500, { error: error instanceof Error ? error.message : 'key write failed' })
    }
  })

  route('/dsh-aistudio/key/clear', async (req, res) => {
    if (!(await requirePost(req, res, verifyHost))) return
    const credentials = getCredentials(ctx)
    if (credentials === undefined) {
      json(res, 503, { error: 'credentials service unavailable' })
      return
    }
    try {
      const body = await readJson(req)
      const refName = typeof body.ref === 'string' && body.ref.trim() !== ''
        ? body.ref.trim()
        : deps.config().apiKeyEnv
      if (!canWriteCredentialRef(deps.config(), refName)) {
        json(res, 400, { error: 'unknown credential reference' })
        return
      }
      await credentials.unset(credentialRef(refName))
      json(res, 200, { ok: true, ref: refName })
    } catch (error) {
      json(res, 500, { error: error instanceof Error ? error.message : 'key clear failed' })
    }
  })

  route('/dsh-aistudio/refresh', async (req, res) => {
    if (!(await requirePost(req, res, verifyHost))) return
    const gate = refreshGuard.begin()
    if (gate !== 'ok') {
      json(res, 429, { error: gate === 'busy' ? 'request already in progress' : 'rate limited; retry shortly' })
      return
    }
    try {
      clearStatusCache()
      deps.usage.clear()
      await refreshAndState(ctx, deps, res)
    } finally {
      refreshGuard.end()
    }
  })

  route('/dsh-aistudio/models/refresh', async (req, res) => {
    if (!(await requirePost(req, res, verifyHost))) return
    const gate = modelsGuard.begin()
    if (gate !== 'ok') {
      json(res, 429, { error: gate === 'busy' ? 'request already in progress' : 'rate limited; retry shortly' })
      return
    }
    try {
      clearCatalogCache()
      clearStatusCache()
      deps.usage.clear()
      try {
        await refreshCatalog(deps.config(), fetch, true)
      } catch (error) {
        // The state call below reports the fallback catalog.
        bestEffortFailed('catalog refresh failed', error)
      }
      await refreshAndState(ctx, deps, res)
    } finally {
      modelsGuard.end()
    }
  })

  route('/dsh-aistudio/discover', async (req, res) => {
    if (!(await requirePost(req, res, verifyHost))) return
    const gate = discoverGuard.begin()
    if (gate !== 'ok') {
      json(res, 429, { error: gate === 'busy' ? 'request already in progress' : 'rate limited; retry shortly' })
      return
    }
    try {
      let body: Record<string, unknown>
      try {
        body = await readJson(req)
      } catch (error) {
        json(res, 400, { error: error instanceof Error ? error.message : 'invalid body' })
        return
      }
      const apiBase = typeof body.apiBase === 'string' ? body.apiBase : ''
      const apiKey = typeof body.apiKey === 'string' ? body.apiKey : ''
      try {
        const result = await discoverModels(apiBase, apiKey, deps.discoveryFetch)
        json(res, 200, result)
      } catch (error) {
        json(res, 400, { error: error instanceof Error ? error.message : 'discovery failed' })
      }
    } finally {
      discoverGuard.end()
    }
  })

  route('/dsh-aistudio/test', async (req, res) => {
    if (!(await requirePost(req, res, verifyHost))) return
    const gate = testGuard.begin()
    if (gate !== 'ok') {
      json(res, 429, { error: gate === 'busy' ? 'request already in progress' : 'rate limited; retry shortly' })
      return
    }
    try {
      let body: Record<string, unknown>
      try {
        body = await readJson(req)
      } catch (error) {
        json(res, 400, { error: error instanceof Error ? error.message : 'invalid body' })
        return
      }
      const model = typeof body.model === 'string' && body.model !== '' ? body.model : 'gemini-flash-lite-latest'
      const started = Date.now()
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 60_000)
      let text = ''
      let finish: unknown
      try {
        const options: GenerateOptions = {
          provider: PROVIDER,
          model,
          messages: [{ role: 'user', content: [{ type: 'text', text: 'Reply with exactly: OK' }] }],
          reasoningEffort: ReasoningEffortId('off'),
          maxTokens: 64,
          signal: controller.signal,
        }
        let reasoning = ''
        for await (const chunk of deps.adapter.stream(options)) {
          if (chunk.type === 'text-delta') text += chunk.text
          else if (chunk.type === 'reasoning-delta') reasoning += chunk.text
          else if (chunk.type === 'finish') finish = chunk.reason
        }
        const reply = text === '' ? reasoning : text
        json(res, 200, {
          ok: true,
          model,
          provider: PROVIDER,
          latencyMs: Date.now() - started,
          text: reply.slice(0, 200),
          finish,
        })
      } catch (error) {
        json(res, 200, {
          ok: false,
          model,
          provider: PROVIDER,
          latencyMs: Date.now() - started,
          error: controller.signal.aborted
            ? 'timeout'
            : error instanceof Error ? error.message : 'test failed',
        })
      } finally {
        clearTimeout(timer)
      }
    } finally {
      testGuard.end()
    }
  })

  ctx.effect(() => () => {
    for (const dispose of disposers.splice(0)) dispose()
  }, 'dsh-aistudio-cloud-provider: HTTP routes')
}
