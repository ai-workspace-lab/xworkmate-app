import {
  DEFAULT_ACCOUNTS_BASE_URL,
  type SvcPlusAuthenticatedResult,
  type SvcPlusLoginResult,
  type SvcPlusSessionPayload,
  type SvcPlusSyncedProfileResult,
  type SvcPlusUserProfile,
} from './types.js'
import {
  redactSecrets,
  validateOptionalServiceUrl,
  validateServiceUrl,
} from './url-policy.js'

export class AccountsSvcPlusError extends Error {
  readonly statusCode: number
  readonly errorCode: string

  constructor(options: {
    statusCode: number
    errorCode: string
    message: string
    knownSecrets?: readonly (string | null | undefined)[]
  }) {
    const safeMessage = redactSecrets(options.message, options.knownSecrets)
    super(safeMessage)
    this.name = 'AccountsSvcPlusError'
    this.statusCode = options.statusCode
    this.errorCode = options.errorCode
  }

  toJSON(): { name: string; statusCode: number; errorCode: string; message: string } {
    return {
      name: this.name,
      statusCode: this.statusCode,
      errorCode: this.errorCode,
      message: this.message,
    }
  }
}

export interface AccountsSvcPlusClientOptions {
  readonly baseUrl?: string
  readonly fetchFn?: typeof fetch
  readonly timeoutMs?: number
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return {}
}

function asString(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' || typeof value === 'boolean') return String(value).trim()
  return ''
}

function parseExpiresAtMs(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.trunc(value)
  }
  const raw = asString(value)
  if (!raw) return null
  const numeric = Number(raw)
  if (Number.isFinite(numeric) && /^\d+$/.test(raw)) {
    return Math.trunc(numeric)
  }
  const parsedDate = Date.parse(raw)
  return Number.isFinite(parsedDate) ? parsedDate : null
}

function parseUserProfile(rawUser: unknown): SvcPlusUserProfile {
  const user = asRecord(rawUser)
  const mfa = asRecord(user.mfa)
  const totpEnabled = Boolean(mfa.totpEnabled ?? user.totpEnabled ?? false)
  const totpPending = Boolean(mfa.totpPending ?? user.totpPending ?? false)
  const mfaEnabled = Boolean(user.mfaEnabled ?? totpEnabled)
  const name = asString(user.name) || asString(user.username)
  return {
    userId: asString(user.id || user.userId),
    email: asString(user.email),
    name,
    role: asString(user.role),
    mfaEnabled,
    totpEnabled,
    totpPending,
  }
}

function extractMfaMethods(payload: Record<string, unknown>): string[] {
  const raw = payload.methods ?? payload.mfaMethods
  if (Array.isArray(raw)) {
    return raw.map((item) => asString(item)).filter(Boolean)
  }
  return ['totp']
}

function firstNonEmptyString(values: readonly unknown[]): string {
  for (const value of values) {
    const str = asString(value)
    if (str) return str
  }
  return ''
}

/**
 * HTTP client for accounts.svc.plus REST endpoints.
 * Enforces HTTPS for remote endpoints (loopback HTTP allowed only for 127.0.0.1:<port> / localhost:<port>).
 */
export class AccountsSvcPlusClient {
  readonly baseUrl: string
  readonly #fetchFn: typeof fetch
  readonly #timeoutMs: number

  constructor(options: AccountsSvcPlusClientOptions = {}) {
    this.baseUrl = validateServiceUrl(options.baseUrl ?? DEFAULT_ACCOUNTS_BASE_URL, {
      label: 'Accounts',
    })
    this.#fetchFn = options.fetchFn ?? globalThis.fetch
    if (typeof this.#fetchFn !== 'function') {
      throw new Error('Global fetch is unavailable; supply fetchFn explicitly')
    }
    this.#timeoutMs = options.timeoutMs ?? 10_000
  }

  async login(input: {
    readonly identifier: string
    readonly password: string
  }): Promise<SvcPlusLoginResult> {
    const identifier = input.identifier.trim()
    if (!identifier || !input.password) {
      throw new AccountsSvcPlusError({
        statusCode: 400,
        errorCode: 'invalid_input',
        message: 'Identifier and password are required',
      })
    }

    const payload = await this.#requestJson({
      method: 'POST',
      path: '/api/auth/login',
      body: {
        identifier,
        password: input.password,
      },
      knownSecrets: [input.password],
    })

    const requiresMfa = payload.mfaRequired === true || payload.mfa_required === true
    if (requiresMfa) {
      const mfaToken = firstNonEmptyString([payload.mfaToken, payload.mfaTicket])
      if (!mfaToken) {
        throw new AccountsSvcPlusError({
          statusCode: 502,
          errorCode: 'missing_mfa_token',
          message: 'Accounts server requested MFA without providing an mfaToken',
        })
      }
      return {
        status: 'mfa_required',
        mfaToken,
        methods: extractMfaMethods(payload),
      }
    }

    const token = firstNonEmptyString([payload.token, payload.access_token])
    if (!token) {
      throw new AccountsSvcPlusError({
        statusCode: 502,
        errorCode: 'missing_session_token',
        message: 'Accounts server did not return a session token',
      })
    }

    return {
      status: 'authenticated',
      token,
      user: parseUserProfile(payload.user),
      expiresAtMs: parseExpiresAtMs(payload.expiresAt),
    }
  }

  async verifyMfa(input: {
    readonly mfaToken: string
    readonly code: string
  }): Promise<SvcPlusAuthenticatedResult> {
    const mfaToken = input.mfaToken.trim()
    const code = input.code.trim()
    if (!mfaToken) {
      throw new AccountsSvcPlusError({
        statusCode: 400,
        errorCode: 'missing_mfa_token',
        message: 'MFA token is required',
      })
    }
    if (!code) {
      throw new AccountsSvcPlusError({
        statusCode: 400,
        errorCode: 'invalid_mfa_code',
        message: 'TOTP verification code is required',
      })
    }

    const payload = await this.#requestJson({
      method: 'POST',
      path: '/api/auth/mfa/verify',
      body: {
        mfaToken,
        method: 'totp',
        totpCode: code,
        code,
      },
      knownSecrets: [mfaToken],
    })

    const token = firstNonEmptyString([payload.token, payload.access_token])
    if (!token) {
      throw new AccountsSvcPlusError({
        statusCode: 502,
        errorCode: 'missing_session_token',
        message: 'MFA verification succeeded without returning a session token',
      })
    }

    return {
      status: 'authenticated',
      token,
      user: parseUserProfile(payload.user),
      expiresAtMs: parseExpiresAtMs(payload.expiresAt),
    }
  }

  async loadSession(token: string): Promise<SvcPlusSessionPayload> {
    const trimmed = token.trim()
    if (!trimmed) {
      throw new AccountsSvcPlusError({
        statusCode: 401,
        errorCode: 'missing_session_token',
        message: 'Session token is required',
      })
    }

    const payload = await this.#requestJson({
      method: 'GET',
      path: '/api/auth/session',
      bearerToken: trimmed,
      knownSecrets: [trimmed],
    })

    return {
      user: parseUserProfile(payload.user ?? payload),
      expiresAtMs: parseExpiresAtMs(payload.expiresAt),
    }
  }

  async syncProfile(token: string): Promise<SvcPlusSyncedProfileResult> {
    const trimmed = token.trim()
    if (!trimmed) {
      throw new AccountsSvcPlusError({
        statusCode: 401,
        errorCode: 'missing_session_token',
        message: 'Session token is required to sync profile',
      })
    }

    const payload = await this.#requestJson({
      method: 'POST',
      path: '/api/auth/xworkmate/profile/sync',
      bearerToken: trimmed,
      body: {},
      knownSecrets: [trimmed],
    })

    const services = asRecord(payload.services)
    const endpoints = asRecord(payload.endpoints)
    const profile = asRecord(payload.profile)
    const bridgeCredential = asRecord(payload.bridgeCredential)
    const credentials = asRecord(payload.credentials)

    // Support both canonical camelCase fields and legacy Accounts sync keys.
    const rawBridgeUrl = firstNonEmptyString([
      payload.bridgeServerUrl,
      payload.BRIDGE_SERVER_URL,
      services.bridge,
      endpoints.bridge,
      profile.bridgeServerUrl,
    ])
    const rawAiDesktopUrl = firstNonEmptyString([
      payload.aiDesktopUrl,
      payload.AI_DESKTOP_URL,
      services.aiDesktop,
      endpoints.aiDesktop,
      profile.aiDesktopUrl,
    ])
    const rawMausbotUrl = firstNonEmptyString([
      payload.mausbotUrl,
      payload.MAUSBOT_URL,
      services.mausbot,
      endpoints.mausbot,
      profile.mausbotUrl,
    ])

    const bridgeToken = firstNonEmptyString([
      bridgeCredential.token,
      payload.bridgeToken,
      payload.BRIDGE_AUTH_TOKEN,
      credentials.bridgeToken,
    ])

    return {
      bridgeServerUrl: validateOptionalServiceUrl(rawBridgeUrl, { label: 'Bridge' }),
      bridgeToken: bridgeToken || null,
      aiDesktopUrl: validateOptionalServiceUrl(rawAiDesktopUrl, { label: 'AI Desktop' }),
      mausbotUrl: validateOptionalServiceUrl(rawMausbotUrl, { label: 'Mausbot' }),
      syncedAtMs: Date.now(),
    }
  }

  async #requestJson(options: {
    readonly method: 'GET' | 'POST'
    readonly path: string
    readonly bearerToken?: string
    readonly body?: Record<string, unknown>
    readonly knownSecrets?: readonly (string | null | undefined)[]
  }): Promise<Record<string, unknown>> {
    const url = `${this.baseUrl}${options.path}`
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), this.#timeoutMs)
    timeout.unref?.()

    try {
      const headers: Record<string, string> = {
        accept: 'application/json',
      }
      if (options.bearerToken) {
        headers.authorization = `Bearer ${options.bearerToken}`
      }
      if (options.body !== undefined) {
        headers['content-type'] = 'application/json'
      }

      const response = await this.#fetchFn(url, {
        method: options.method,
        headers,
        ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
        signal: controller.signal,
      })

      const rawText = await response.text()
      let decoded: Record<string, unknown> = {}
      if (rawText.trim()) {
        try {
          const parsed = JSON.parse(rawText) as unknown
          decoded = asRecord(parsed)
        } catch {
          throw new AccountsSvcPlusError({
            statusCode: response.status,
            errorCode: 'invalid_response',
            message: response.ok
              ? 'The accounts service returned a non-JSON response'
              : `The accounts service returned a non-JSON error response (HTTP ${response.status})`,
            knownSecrets: options.knownSecrets,
          })
        }
      }

      if (!response.ok) {
        const message = firstNonEmptyString([
          decoded.message,
          decoded.detail,
          decoded.error_description,
          rawText,
          `Request failed with HTTP ${response.status}`,
        ])
        const errorCode = firstNonEmptyString([decoded.error, decoded.code, 'request_failed'])
        throw new AccountsSvcPlusError({
          statusCode: response.status,
          errorCode,
          message,
          knownSecrets: options.knownSecrets,
        })
      }

      return decoded
    } catch (error) {
      if (error instanceof AccountsSvcPlusError) {
        throw error
      }
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new AccountsSvcPlusError({
          statusCode: 504,
          errorCode: 'timeout',
          message: `Accounts request timed out after ${this.#timeoutMs}ms`,
          knownSecrets: options.knownSecrets,
        })
      }
      const message = error instanceof Error ? error.message : String(error)
      throw new AccountsSvcPlusError({
        statusCode: 503,
        errorCode: 'network_error',
        message: `Accounts request failed: ${message}`,
        knownSecrets: options.knownSecrets,
      })
    } finally {
      clearTimeout(timeout)
    }
  }
}
