import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

import type { Context } from '@deepseek-ai/cordis'

import { saveTokenCredential } from './credentials.ts'
import { normalizeHttpUrl, safeErrorMessage } from './sanitize.ts'

export const DEFAULT_VAULT_BASE_URL = 'https://127.0.0.1:8200'

export interface LocalVaultTokenResult {
  readonly token: string
  readonly source: 'env' | 'vault-token-file'
}

export interface ImportedVaultLocalResult {
  readonly accountLabel: string
  readonly source: 'env' | 'vault-token-file'
  readonly baseUrl: string
}

function isLoopbackHostname(hostname: string): boolean {
  const normalized = hostname.replace(/^\[|\]$/g, '').toLowerCase()
  return normalized === '127.0.0.1' || normalized === 'localhost' || normalized === '::1'
}

function scrubToken(message: string, token: string): string {
  const withoutRaw = token.length >= 4 ? message.split(token).join('[REDACTED]') : message
  return safeErrorMessage(withoutRaw)
}

/**
 * Validates Vault server URL. Enforces HTTPS for remote hosts and allows HTTP only on loopback.
 */
export function validateVaultBaseUrl(rawUrl: string): string {
  const normalized = normalizeHttpUrl(rawUrl)
  if (!normalized) {
    throw new Error('Vault baseUrl is required')
  }
  const parsed = new URL(normalized)
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLoopbackHostname(parsed.hostname))) {
    throw new Error('Vault baseUrl must use HTTPS (http:// is allowed only for 127.0.0.1 / localhost)')
  }
  return normalized
}

/**
 * Reads a Vault token from VAULT_TOKEN env or ~/.vault-token only when explicitly requested by the user.
 */
export async function readLocalVaultToken(options: {
  readonly tokenFilePath?: string | undefined
  readonly env?: Readonly<Record<string, string | undefined>> | undefined
} = {}): Promise<LocalVaultTokenResult | undefined> {
  const env = options.env ?? process.env
  const envToken = env.VAULT_TOKEN?.trim()
  if (envToken) {
    return { token: envToken, source: 'env' }
  }

  const filePath = options.tokenFilePath?.trim()
    || env.VAULT_TOKEN_PATH?.trim()
    || path.join(homedir(), '.vault-token')

  try {
    const raw = await readFile(filePath, 'utf8')
    const token = raw.trim()
    if (!token) return undefined
    return { token, source: 'vault-token-file' }
  } catch {
    return undefined
  }
}

/**
 * Verifies the local Vault token against `/v1/auth/token/lookup-self` and stores it in DSH Credential Store.
 */
export async function importLocalVaultToken(
  ctx: Context,
  options: {
    readonly baseUrl?: string | undefined
    readonly namespace?: string | undefined
    readonly tokenFilePath?: string | undefined
    readonly fetchFn?: typeof fetch | undefined
    readonly timeoutMs?: number | undefined
    readonly readToken?: (() => Promise<LocalVaultTokenResult | undefined>) | undefined
  } = {},
): Promise<ImportedVaultLocalResult> {
  const baseUrl = validateVaultBaseUrl(options.baseUrl?.trim() || DEFAULT_VAULT_BASE_URL)
  const local = options.readToken
    ? await options.readToken()
    : await readLocalVaultToken({ tokenFilePath: options.tokenFilePath })

  if (!local?.token?.trim()) {
    throw new Error('No local Vault token found in VAULT_TOKEN or ~/.vault-token')
  }

  const token = local.token.trim()
  const fetchFn = options.fetchFn ?? fetch
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 12_000)
  timer.unref?.()

  try {
    const headers: Record<string, string> = {
      accept: 'application/json',
      'X-Vault-Token': token,
      ...(options.namespace?.trim() ? { 'X-Vault-Namespace': options.namespace.trim() } : {}),
    }

    const res = await fetchFn(`${baseUrl}/v1/auth/token/lookup-self`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    })

    if (!res.ok) {
      throw new Error(`Vault returned HTTP ${res.status}`)
    }

    const body = await res.json() as { data?: { display_name?: string } }
    const accountLabel = body.data?.display_name?.trim() || 'Vault Token'

    await saveTokenCredential(ctx, 'vault-server', token)
    return {
      accountLabel,
      source: local.source,
      baseUrl,
    }
  } catch (err) {
    throw new Error(scrubToken(err instanceof Error ? err.message : String(err), token))
  } finally {
    clearTimeout(timer)
  }
}
