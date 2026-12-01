export class ServiceUrlValidationError extends Error {
  readonly code = 'invalid_service_url'

  constructor(message: string) {
    super(message)
    this.name = 'ServiceUrlValidationError'
  }
}

export interface ValidateServiceUrlOptions {
  readonly label?: string
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost'])
const EXPLICIT_PORT_IN_AUTHORITY = /^https?:\/\/[^/?#]+:(\d{1,5})(?:[/?#]|$)/i

export function isLoopbackHttpUrl(parsed: URL, rawUrl: string): boolean {
  if (parsed.protocol !== 'http:') return false
  const hostname = parsed.hostname.toLowerCase()
  if (!LOOPBACK_HOSTS.has(hostname)) return false
  const portMatch = EXPLICIT_PORT_IN_AUTHORITY.exec(rawUrl.trim())
  if (!portMatch) return false
  const portNum = Number(portMatch[1])
  return Number.isInteger(portNum) && portNum >= 1 && portNum <= 65535
}

/**
 * Validates service base URLs:
 * - Remote endpoints MUST use `https://`.
 * - Loopback `http://` is permitted ONLY for `http://127.0.0.1:<port>` or `http://localhost:<port>`.
 * - Rejects embedded credentials, query strings, fragments, and downgraded remote `http://` URLs.
 */
export function validateServiceUrl(
  rawUrl: string,
  options: ValidateServiceUrlOptions = {},
): string {
  const label = options.label ?? 'Service'
  const trimmed = rawUrl.trim()
  if (!trimmed) {
    throw new ServiceUrlValidationError(`${label} URL is required`)
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new ServiceUrlValidationError(`${label} URL must be a valid URL`)
  }

  if (!parsed.hostname) {
    throw new ServiceUrlValidationError(`${label} URL must include a host`)
  }

  if (parsed.username || parsed.password) {
    throw new ServiceUrlValidationError(`${label} URL must not contain embedded credentials`)
  }

  if (parsed.search || parsed.hash) {
    throw new ServiceUrlValidationError(`${label} URL must not contain query parameters or fragments`)
  }

  const protocol = parsed.protocol.toLowerCase()
  if (protocol === 'https:') {
    const cleanPath = parsed.pathname.replace(/\/+$/, '')
    return `${parsed.origin}${cleanPath}`
  }

  if (protocol === 'http:') {
    if (isLoopbackHttpUrl(parsed, trimmed)) {
      const cleanPath = parsed.pathname.replace(/\/+$/, '')
      return `${parsed.origin}${cleanPath}`
    }
    throw new ServiceUrlValidationError(
      `${label} URL must use https:// for remote endpoints (http:// is allowed only for http://127.0.0.1:<port> or http://localhost:<port>)`,
    )
  }

  throw new ServiceUrlValidationError(`${label} URL must use https:// (or loopback http://)`)
}

export function validateOptionalServiceUrl(
  rawUrl: unknown,
  options: ValidateServiceUrlOptions = {},
): string | null {
  if (typeof rawUrl !== 'string') return null
  const trimmed = rawUrl.trim()
  if (!trimmed) return null
  return validateServiceUrl(trimmed, options)
}

const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi
const TOKEN_KV_PATTERN = /("(?:token|access_token|bridgeToken|BRIDGE_AUTH_TOKEN|mfaToken|mfaTicket|password)"\s*:\s*")[^"]*(")/gi

export function redactSecrets(
  input: string,
  knownSecrets: readonly (string | null | undefined)[] = [],
): string {
  let sanitized = input
  for (const secret of knownSecrets) {
    const trimmed = secret?.trim()
    if (trimmed && trimmed.length >= 4) {
      sanitized = sanitized.split(trimmed).join('[REDACTED]')
    }
  }
  sanitized = sanitized.replace(BEARER_PATTERN, 'Bearer [REDACTED]')
  sanitized = sanitized.replace(TOKEN_KV_PATTERN, '$1[REDACTED]$2')
  return sanitized
}
