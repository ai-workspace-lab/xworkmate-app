import type { ResolvedConfig } from './config.ts'
import { safeErrorMessage } from './sanitize.ts'
import { modelsUrlFor } from './routing.ts'

export interface ServiceStatus {
  ok: boolean
  status: number | null
  latencyMs: number
  checkedAt: string
  error?: string
}

const PROBE_TIMEOUT_MS = 5_000

/**
 * Probe the Google AI Studio models endpoint. When an API key is provided, it
 * sends Authorization: Bearer so endpoints requiring auth return 200 instead of 404.
 */
export async function probeService(
  config: ResolvedConfig,
  fetchImpl: typeof fetch = fetch,
  apiKey?: string,
): Promise<ServiceStatus> {
  const started = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS)
  try {
    const response = await fetchImpl(modelsUrlFor(config), {
      method: 'GET',
      signal: controller.signal,
      headers: {
        accept: 'application/json',
        ...(apiKey !== undefined && apiKey !== '' ? { authorization: `Bearer ${apiKey}` } : {}),
      },
    })
    const latencyMs = Date.now() - started
    return {
      ok: response.ok,
      status: response.status,
      latencyMs,
      checkedAt: new Date().toISOString(),
      ...(response.ok ? {} : { error: `HTTP ${response.status}` }),
    }
  } catch (error) {
    return {
      ok: false,
      status: null,
      latencyMs: Date.now() - started,
      checkedAt: new Date().toISOString(),
      error: controller.signal.aborted
        ? 'timeout'
        : safeErrorMessage(error),
    }
  } finally {
    clearTimeout(timer)
  }
}

const STATUS_CACHE_MS = 10_000
let cached: { key: string; at: number; value: ServiceStatus } | undefined

export function clearStatusCache(): void {
  cached = undefined
}

/** Cached probe: repeated UI polls must not fan out external requests. */
export async function probeServiceCached(
  config: ResolvedConfig,
  fetchImpl: typeof fetch = fetch,
  now: () => number = Date.now,
  apiKey?: string,
): Promise<ServiceStatus> {
  const hasKey = apiKey !== undefined && apiKey !== ''
  const key = `${modelsUrlFor(config)}${hasKey ? ':auth' : ''}`
  const at = now()
  if (cached !== undefined && cached.key === key && at - cached.at < STATUS_CACHE_MS) {
    return cached.value
  }
  const value = await probeService(config, fetchImpl, apiKey)
  cached = { key, at, value }
  return value
}
