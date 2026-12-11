import type {
  SnapshotFilesPayload,
  SnapshotPluginEntry,
  XWorkmateProfileSnapshotV1,
} from './types.js'

export const REDACTED_VALUE = '[REDACTED]'

export const FORBIDDEN_SECRET_KEY_NAMES = [
  'apiKey',
  'token',
  'secret',
  'password',
  'authorization',
  'cookie',
  'privateKey',
] as const

const FORBIDDEN_KEY_REGEX =
  /^(?:api[_-]?key|.*(?:token|secret|password|passwd|authorization|cookie|private[_-]?key|credential))$/i

const HIGH_ENTROPY_PATTERNS: readonly RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{8,}/g,
  /\bAIza[0-9A-Za-z_-]{16,}/g,
  /\bghp_[A-Za-z0-9]{12,}/g,
  /\bxoxb-[0-9A-Za-z-]{10,}/g,
  /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi,
]

const FORBIDDEN_PATH_SEGMENTS = new Set([
  '.credentials.yaml',
  '.credentials.yml',
  'sessions',
  'cookies',
  'cookies.json',
  'cookies.sqlite',
  'node_modules',
])

export class SnapshotSecretGateError extends Error {
  readonly path: string

  constructor(message: string, path: string) {
    super(message)
    this.name = 'SnapshotSecretGateError'
    this.path = path
  }
}

export function isForbiddenSecretKey(key: string): boolean {
  const normalized = key.trim()
  if (!normalized) return false
  if (FORBIDDEN_KEY_REGEX.test(normalized)) {
    return true
  }
  const lower = normalized.toLowerCase()
  return FORBIDDEN_SECRET_KEY_NAMES.some((forbidden) => lower === forbidden.toLowerCase())
}

export function isForbiddenSnapshotPath(relPath: string): boolean {
  const normalized = relPath.replace(/\\/g, '/').trim()
  if (!normalized) return false
  const segments = normalized.split('/').filter(Boolean)
  for (const seg of segments) {
    const lower = seg.toLowerCase()
    if (FORBIDDEN_PATH_SEGMENTS.has(lower)) {
      return true
    }
    if (lower.startsWith('.credentials.')) {
      return true
    }
  }
  return false
}

export function containsHighEntropySecret(value: string): boolean {
  for (const pattern of HIGH_ENTROPY_PATTERNS) {
    pattern.lastIndex = 0
    if (pattern.test(value)) {
      return true
    }
  }
  return false
}

export function redactSecretsInText(
  text: string,
  knownSecrets: readonly string[] = [],
): string {
  let result = text
  for (const secret of knownSecrets) {
    if (secret && secret.length >= 4) {
      result = result.split(secret).join(REDACTED_VALUE)
    }
  }
  for (const pattern of HIGH_ENTROPY_PATTERNS) {
    pattern.lastIndex = 0
    result = result.replace(pattern, (match) => {
      if (/^bearer\s+/i.test(match)) {
        return `Bearer ${REDACTED_VALUE}`
      }
      return REDACTED_VALUE
    })
  }
  // Also redact YAML/env style lines like `apiKey: "..."` or `token = ...`
  result = result.replace(
    /^([ \t]*(?:api[_-]?key|token|access_token|refresh_token|secret|password|authorization|cookie|private[_-]?key)[ \t]*[:=][ \t]*)(.+)$/gim,
    (_m, prefix: string, rawVal: string) => {
      const trimmed = rawVal.trim()
      if (!trimmed || trimmed === REDACTED_VALUE || trimmed === '""' || trimmed === "''") {
        return `${prefix}${rawVal}`
      }
      return `${prefix}"${REDACTED_VALUE}"`
    },
  )
  return result
}

export function redactValue(value: unknown, seen = new WeakSet<object>()): unknown {
  if (typeof value === 'string') {
    return redactSecretsInText(value)
  }
  if (value === null || typeof value !== 'object') {
    return value
  }
  if (seen.has(value)) {
    return undefined
  }
  seen.add(value)

  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, seen))
  }

  const record = value as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(record)) {
    if (isForbiddenSecretKey(key)) {
      continue
    }
    const redactedEntry = redactValue(entry, seen)
    if (redactedEntry !== undefined) {
      out[key] = redactedEntry
    }
  }
  return out
}

export function redactSnapshotFiles(files: SnapshotFilesPayload): SnapshotFilesPayload {
  const result: Record<string, unknown> = {}
  if (files.packageJson !== undefined) {
    result.packageJson = redactValue(files.packageJson) as Record<string, unknown>
  }
  if (files.pnpmLockYaml !== undefined) {
    result.pnpmLockYaml = redactSecretsInText(files.pnpmLockYaml)
  }
  if (files.pnpmWorkspaceYaml !== undefined) {
    result.pnpmWorkspaceYaml = redactSecretsInText(files.pnpmWorkspaceYaml)
  }
  if (files.compatibilityJson !== undefined) {
    result.compatibilityJson = redactValue(files.compatibilityJson) as Record<string, unknown>
  }
  if (files.cordisPatchYml !== undefined) {
    result.cordisPatchYml = redactSecretsInText(files.cordisPatchYml)
  }
  if (files.marketStateJson !== undefined) {
    result.marketStateJson = redactValue(files.marketStateJson) as Record<string, unknown>
  }
  return result as SnapshotFilesPayload
}

export function redactSnapshot(
  snapshot: XWorkmateProfileSnapshotV1,
): XWorkmateProfileSnapshotV1 {
  const plugins: SnapshotPluginEntry[] = snapshot.plugins.map((plugin) => ({
    ...plugin,
    ...(plugin.config !== undefined
      ? { config: redactValue(plugin.config) as Record<string, unknown> }
      : {}),
  }))

  return {
    ...snapshot,
    plugins,
    files: redactSnapshotFiles(snapshot.files),
  }
}

function scanObjectForSecrets(value: unknown, path: string, seen = new WeakSet<object>()): void {
  if (typeof value === 'string') {
    if (isForbiddenSnapshotPath(value)) {
      throw new SnapshotSecretGateError(
        `Snapshot rejected: forbidden path reference at "${path}"`,
        path,
      )
    }
    if (containsHighEntropySecret(value)) {
      throw new SnapshotSecretGateError(
        `Snapshot rejected: high-entropy secret pattern detected at "${path}"`,
        path,
      )
    }
    return
  }

  if (value === null || typeof value !== 'object') {
    return
  }
  if (seen.has(value)) {
    return
  }
  seen.add(value)

  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      scanObjectForSecrets(item, `${path}[${index}]`, seen)
    })
    return
  }

  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const nextPath = `${path}.${key}`
    if (isForbiddenSecretKey(key)) {
      if (
        entry !== undefined
        && entry !== null
        && entry !== ''
        && entry !== REDACTED_VALUE
      ) {
        throw new SnapshotSecretGateError(
          `Snapshot rejected: forbidden secret key "${key}" at "${nextPath}"`,
          nextPath,
        )
      }
    }
    if (isForbiddenSnapshotPath(key)) {
      throw new SnapshotSecretGateError(
        `Snapshot rejected: forbidden file/directory key "${key}" at "${nextPath}"`,
        nextPath,
      )
    }
    scanObjectForSecrets(entry, nextPath, seen)
  }
}

function scanYamlTextForSecrets(text: string, path: string): void {
  if (containsHighEntropySecret(text)) {
    throw new SnapshotSecretGateError(
      `Snapshot rejected: high-entropy secret pattern detected in "${path}"`,
      path,
    )
  }
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    const match = /^[ \t]*([A-Za-z0-9_.-]+)[ \t]*[:=][ \t]*(.+)$/.exec(line)
    if (!match) continue
    const key = match[1] ?? ''
    const rawVal = (match[2] ?? '').trim().replace(/^["']|["']$/g, '')
    if (
      isForbiddenSecretKey(key)
      && rawVal.length > 0
      && rawVal !== REDACTED_VALUE
    ) {
      throw new SnapshotSecretGateError(
        `Snapshot rejected: forbidden secret key "${key}" at "${path}:${i + 1}"`,
        `${path}:${i + 1}`,
      )
    }
  }
}

/**
 * Strict v1 Zero-Secret Gate: throws SnapshotSecretGateError if any secret
 * material, forbidden credential key, or forbidden artifact path exists.
 */
export function assertNoSecretsInSnapshot(snapshot: XWorkmateProfileSnapshotV1): void {
  scanObjectForSecrets(snapshot.plugins, 'plugins')

  const files = snapshot.files
  if (files.packageJson !== undefined) {
    scanObjectForSecrets(files.packageJson, 'files.packageJson')
  }
  if (files.compatibilityJson !== undefined) {
    scanObjectForSecrets(files.compatibilityJson, 'files.compatibilityJson')
  }
  if (files.marketStateJson !== undefined) {
    scanObjectForSecrets(files.marketStateJson, 'files.marketStateJson')
  }
  if (files.cordisPatchYml !== undefined) {
    scanYamlTextForSecrets(files.cordisPatchYml, 'files.cordisPatchYml')
  }
  if (files.pnpmLockYaml !== undefined) {
    if (containsHighEntropySecret(files.pnpmLockYaml)) {
      throw new SnapshotSecretGateError(
        'Snapshot rejected: high-entropy secret pattern detected in "files.pnpmLockYaml"',
        'files.pnpmLockYaml',
      )
    }
  }
  if (files.pnpmWorkspaceYaml !== undefined) {
    scanYamlTextForSecrets(files.pnpmWorkspaceYaml, 'files.pnpmWorkspaceYaml')
  }
}
