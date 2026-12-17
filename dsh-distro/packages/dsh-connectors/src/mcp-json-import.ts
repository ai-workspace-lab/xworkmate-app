import { BUILTIN_CONNECTORS } from './catalog.ts'
import { isValidConnectorSlug, normalizeHttpUrl } from './sanitize.ts'
import type { AuthMethod, ConnectorView, CustomMcpConnectorSpec } from './types.ts'

export interface ParsedMcpImportItem {
  readonly spec: CustomMcpConnectorSpec
  readonly token?: string | undefined
  readonly extraHeaders?: Record<string, string> | undefined
}

export interface SkippedMcpImportItem {
  readonly rawName: string
  readonly reason: string
}

export interface ParseMcpJsonResult {
  readonly ok: boolean
  readonly items: readonly ParsedMcpImportItem[]
  readonly skipped: readonly SkippedMcpImportItem[]
  readonly error?: string | undefined
}

const BUILTIN_IDS = new Set(BUILTIN_CONNECTORS.map((item) => item.id))
const NON_AUTH_HEADERS = new Set(['accept-language', 'content-type', 'accept', 'user-agent'])

export function slugifyMcpConnectorId(rawName: string): string {
  const kebab = rawName
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')

  let candidate = kebab
  if (!candidate || !/^[a-z]/.test(candidate)) {
    candidate = `mcp-${candidate || 'server'}`
  }
  if (candidate.length < 2) {
    candidate = `${candidate}-mcp`
  }
  candidate = candidate.slice(0, 48).replace(/-+$/g, '')
  if (BUILTIN_IDS.has(candidate)) {
    candidate = `${candidate}-mcp`.slice(0, 48)
  }
  if (!isValidConnectorSlug(candidate)) {
    return 'custom-mcp'
  }
  return candidate
}

function extractHeaders(rawHeaders: unknown): Record<string, string> {
  if (!rawHeaders || typeof rawHeaders !== 'object' || Array.isArray(rawHeaders)) {
    return {}
  }
  const out: Record<string, string> = {}
  for (const [key, val] of Object.entries(rawHeaders as Record<string, unknown>)) {
    if (typeof val === 'string' && key.trim() !== '' && val.trim() !== '') {
      out[key.trim()] = val.trim()
    }
  }
  return out
}

function resolveAuthFromHeaders(headers: Record<string, string>): {
  authMethod: AuthMethod
  headerName?: string
  token?: string
  extraHeaders?: Record<string, string>
} {
  const entries = Object.entries(headers)
  if (entries.length === 0) {
    return { authMethod: 'none' }
  }

  let authKey: string | undefined
  let authVal: string | undefined

  for (const [k, v] of entries) {
    if (k.toLowerCase() === 'authorization') {
      authKey = k
      authVal = v
      break
    }
  }

  if (!authKey) {
    for (const [k, v] of entries) {
      if (!NON_AUTH_HEADERS.has(k.toLowerCase())) {
        authKey = k
        authVal = v
        break
      }
    }
  }

  const extraHeaders: Record<string, string> = {}
  for (const [k, v] of entries) {
    if (k !== authKey) {
      extraHeaders[k] = v
    }
  }
  const hasExtra = Object.keys(extraHeaders).length > 0

  if (!authKey || !authVal) {
    return {
      authMethod: 'none',
      ...(hasExtra ? { extraHeaders } : {}),
    }
  }

  if (authKey.toLowerCase() === 'authorization') {
    const bearerMatch = /^Bearer\s+(.+)$/i.exec(authVal)
    if (bearerMatch) {
      return {
        authMethod: 'token',
        token: bearerMatch[1]!.trim(),
        ...(hasExtra ? { extraHeaders } : {}),
      }
    }
    return {
      authMethod: 'header',
      headerName: 'Authorization',
      token: authVal,
      ...(hasExtra ? { extraHeaders } : {}),
    }
  }

  return {
    authMethod: 'header',
    headerName: authKey,
    token: authVal,
    ...(hasExtra ? { extraHeaders } : {}),
  }
}

function pickUrl(entry: Record<string, unknown>): string | undefined {
  for (const key of ['url', 'serverUrl', 'mcpUrl', 'httpUrl'] as const) {
    const value = entry[key]
    if (typeof value === 'string' && value.trim() !== '') {
      return value.trim()
    }
  }
  return undefined
}

function parseSingleEntry(
  rawKey: string,
  rawEntry: unknown,
  usedIds: Set<string>,
): { item?: ParsedMcpImportItem; skipped?: SkippedMcpImportItem } {
  if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
    return { skipped: { rawName: rawKey, reason: 'Entry must be a JSON object' } }
  }
  const entry = rawEntry as Record<string, unknown>
  const displayName =
    (typeof entry.name === 'string' && entry.name.trim()) ||
    (typeof entry.label === 'string' && entry.label.trim()) ||
    rawKey.trim() ||
    'custom-mcp'

  const rawUrl = pickUrl(entry)
  if (!rawUrl) {
    const reason =
      typeof entry.command === 'string'
        ? 'stdio command servers are skipped; only remote HTTP/SSE MCP URLs are supported'
        : 'Missing url / serverUrl / mcpUrl'
    return { skipped: { rawName: displayName, reason } }
  }

  let normalizedUrl: string | undefined
  try {
    normalizedUrl = normalizeHttpUrl(rawUrl)
  } catch (err) {
    return {
      skipped: {
        rawName: displayName,
        reason: err instanceof Error ? err.message : String(err),
      },
    }
  }
  if (!normalizedUrl) {
    return { skipped: { rawName: displayName, reason: 'Empty MCP URL' } }
  }

  const preferredId = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : displayName
  let id = slugifyMcpConnectorId(preferredId)
  if (usedIds.has(id)) {
    let suffix = 2
    while (usedIds.has(`${id.slice(0, 44)}-${suffix}`)) {
      suffix += 1
    }
    id = `${id.slice(0, 44)}-${suffix}`
  }
  usedIds.add(id)

  const headers = extractHeaders(entry.headers)
  const resolvedAuth = resolveAuthFromHeaders(headers)
  const explicitAuth =
    entry.authMethod === 'token' ||
    entry.authMethod === 'header' ||
    entry.authMethod === 'oauth' ||
    entry.authMethod === 'none'
      ? entry.authMethod
      : resolvedAuth.authMethod

  const spec: CustomMcpConnectorSpec = {
    id,
    name: displayName,
    mcpUrl: normalizedUrl,
    authMethod: explicitAuth,
    ...(resolvedAuth.headerName ? { headerName: resolvedAuth.headerName } : {}),
    ...(typeof entry.headerName === 'string' && entry.headerName.trim()
      ? { headerName: entry.headerName.trim() }
      : {}),
    ...(typeof entry.envRef === 'string' && entry.envRef.trim() ? { envRef: entry.envRef.trim() } : {}),
    enabled: typeof entry.enabled === 'boolean' ? entry.enabled : true,
  }

  return {
    item: {
      spec,
      ...(resolvedAuth.token ? { token: resolvedAuth.token } : {}),
      ...(resolvedAuth.extraHeaders ? { extraHeaders: resolvedAuth.extraHeaders } : {}),
    },
  }
}

/**
 * Parses standard `mcpServers` JSON objects, server arrays, or `{ servers: [...] }` lists
 * into normalized custom HTTP/SSE MCP connector specifications.
 */
export function parseMcpJsonImport(rawText: string): ParseMcpJsonResult {
  const trimmed = rawText.trim()
  if (!trimmed) {
    return { ok: false, items: [], skipped: [], error: 'JSON input is empty' }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch (err) {
    return {
      ok: false,
      items: [],
      skipped: [],
      error: err instanceof Error ? err.message : 'Invalid JSON syntax',
    }
  }

  const entries: Array<[string, unknown]> = []
  if (Array.isArray(parsed)) {
    parsed.forEach((item, index) => {
      const obj = item && typeof item === 'object' ? (item as Record<string, unknown>) : null
      const name =
        (obj && typeof obj.id === 'string' && obj.id.trim()) ||
        (obj && typeof obj.name === 'string' && obj.name.trim()) ||
        `mcp-${index + 1}`
      entries.push([name, item])
    })
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>
    if (obj.mcpServers && typeof obj.mcpServers === 'object' && !Array.isArray(obj.mcpServers)) {
      for (const [k, v] of Object.entries(obj.mcpServers as Record<string, unknown>)) {
        entries.push([k, v])
      }
    } else if (Array.isArray(obj.servers)) {
      obj.servers.forEach((item, index) => {
        const rec = item && typeof item === 'object' ? (item as Record<string, unknown>) : null
        const name =
          (rec && typeof rec.id === 'string' && rec.id.trim()) ||
          (rec && typeof rec.name === 'string' && rec.name.trim()) ||
          `mcp-${index + 1}`
        entries.push([name, item])
      })
    } else if (pickUrl(obj) || typeof obj.command === 'string') {
      const name =
        (typeof obj.id === 'string' && obj.id.trim()) ||
        (typeof obj.name === 'string' && obj.name.trim()) ||
        'custom-mcp'
      entries.push([name, obj])
    } else {
      for (const [k, v] of Object.entries(obj)) {
        entries.push([k, v])
      }
    }
  } else {
    return { ok: false, items: [], skipped: [], error: 'Expected JSON object or array' }
  }

  const items: ParsedMcpImportItem[] = []
  const skipped: SkippedMcpImportItem[] = []
  const usedIds = new Set<string>()

  for (const [rawKey, rawVal] of entries) {
    const outcome = parseSingleEntry(rawKey, rawVal, usedIds)
    if (outcome.item) items.push(outcome.item)
    if (outcome.skipped) skipped.push(outcome.skipped)
  }

  return {
    ok: items.length > 0,
    items,
    skipped,
    ...(items.length === 0 ? { error: 'No valid remote HTTP/SSE MCP servers found in JSON' } : {}),
  }
}

/**
 * Exports configured custom MCP connectors in standard `{ mcpServers: { ... } }` format
 * with credentials redacted so secrets are never leaked back to UI or logs.
 */
export function exportCustomConnectorsJson(connectors: readonly ConnectorView[]): string {
  const mcpServers: Record<string, Record<string, unknown>> = {}
  for (const view of connectors) {
    if (view.definition.source !== 'custom') continue
    const url = view.settings.mcpUrl || view.definition.defaultMcpUrl
    if (!url) continue
    const method = view.settings.authMethod ?? view.definition.authMethods[0] ?? 'none'
    const entry: Record<string, unknown> = {
      type: 'http',
      url,
    }
    if (method === 'token') {
      entry.headers = { Authorization: 'Bearer <REDACTED>' }
    } else if (method === 'header') {
      const headerName = view.settings.headerName || view.definition.defaultAuthHeader || 'Authorization'
      entry.headers = {
        [headerName]: headerName.toLowerCase() === 'authorization' ? 'Basic <REDACTED>' : '<REDACTED>',
      }
    }
    mcpServers[view.definition.id] = entry
  }
  return JSON.stringify({ mcpServers }, null, 2)
}
