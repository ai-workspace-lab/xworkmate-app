import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { chmod, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type {
  SvcPlusSyncedServices,
  SvcPlusTokenPresence,
  SvcPlusUserProfile,
} from './types.js'

const ENCRYPTION_ALGO = 'aes-256-gcm'
const KEYCHAIN_ACCOUNT_KEY = 'svcplus-account-bundle'

export interface SvcPlusNativeKeychain {
  getSecret(account: string): Promise<string | null>
  setSecret(account: string, value: string): Promise<void>
  deleteSecret(account: string): Promise<void>
}

export interface SvcPlusCredentialStoreOptions {
  /** Directory under DSH home used to store the encrypted credential envelope. */
  readonly storageDir?: string
  /** Optional native OS keychain adapter (Keychain/Credential Manager/libsecret). */
  readonly nativeKeychain?: SvcPlusNativeKeychain
  /** Disable disk persistence (for isolated ephemeral unit tests). */
  readonly inMemoryOnly?: boolean
  /** Optional 32-byte master key for encrypted file storage. */
  readonly masterKey?: Buffer
}

interface PersistedCredentialEnvelope {
  readonly v: 1
  readonly sessionToken: string | null
  readonly bridgeToken: string | null
  readonly expiresAtMs: number | null
  readonly accountsBaseUrl: string | null
  readonly user: SvcPlusUserProfile | null
  readonly services: SvcPlusSyncedServices | null
  readonly lastSyncAtMs: number | null
}

interface EncryptedDiskPayload {
  readonly v: 1
  readonly alg: 'aes-256-gcm'
  readonly iv: string
  readonly tag: string
  readonly ciphertext: string
}

function defaultStorageDir(): string {
  const dshHome = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh')
  return join(dshHome, 'svcplus-account')
}

async function writeSecureFile(filePath: string, content: string | Buffer): Promise<void> {
  const dir = dirname(filePath)
  await mkdir(dir, { recursive: true, mode: 0o700 })
  try {
    await chmod(dir, 0o700)
  } catch {
    // Best-effort directory permission hardening on platforms that support POSIX modes.
  }
  const tmpPath = `${filePath}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`
  await writeFile(tmpPath, content, { mode: 0o600 })
  await rename(tmpPath, filePath)
  try {
    await chmod(filePath, 0o600)
  } catch {
    // Best-effort file permission hardening.
  }
}

/**
 * Host-only credential store holding the accounts.svc.plus session token
 * and synced BRIDGE_AUTH_TOKEN inside ES private fields (never enumerable,
 * never serialized via JSON.stringify, and never returned in public state).
 */
export class SvcPlusCredentialStore {
  readonly #storageDir: string
  readonly #nativeKeychain: SvcPlusNativeKeychain | undefined
  readonly #inMemoryOnly: boolean
  #masterKey: Buffer | undefined

  #sessionToken: string | null = null
  #bridgeToken: string | null = null
  #expiresAtMs: number | null = null
  #accountsBaseUrl: string | null = null
  #user: SvcPlusUserProfile | null = null
  #services: SvcPlusSyncedServices | null = null
  #lastSyncAtMs: number | null = null
  #loaded = false

  constructor(options: SvcPlusCredentialStoreOptions = {}) {
    this.#storageDir = options.storageDir ?? defaultStorageDir()
    this.#nativeKeychain = options.nativeKeychain
    this.#inMemoryOnly = options.inMemoryOnly === true
    if (options.masterKey) {
      if (options.masterKey.byteLength !== 32) {
        throw new Error('masterKey must be 32 bytes for aes-256-gcm')
      }
      this.#masterKey = Buffer.from(options.masterKey)
    }
  }

  get #credentialsFilePath(): string {
    return join(this.#storageDir, 'credentials.enc.json')
  }

  get #masterKeyFilePath(): string {
    return join(this.#storageDir, '.master.key')
  }

  /** Prevents accidental token leakage if store instance is ever logged or JSON-encoded. */
  toJSON(): { tokenConfigured: SvcPlusTokenPresence; accountsBaseUrl: string | null } {
    return {
      tokenConfigured: this.getTokenPresence(),
      accountsBaseUrl: this.#accountsBaseUrl,
    }
  }

  getTokenPresence(): SvcPlusTokenPresence {
    return {
      session: Boolean(this.#sessionToken),
      bridge: Boolean(this.#bridgeToken),
    }
  }

  /** Host-only accessor: never pass to renderer RPC, DOM, or logs. */
  getSessionToken(): string | null {
    return this.#sessionToken
  }

  /** Host-only accessor: never pass to renderer RPC, DOM, or logs. */
  getBridgeToken(): string | null {
    return this.#bridgeToken
  }

  getKnownSecrets(): readonly string[] {
    return [this.#sessionToken, this.#bridgeToken].filter(
      (item): item is string => typeof item === 'string' && item.length > 0,
    )
  }

  getAccountsBaseUrl(): string | null {
    return this.#accountsBaseUrl
  }

  getUserProfile(): SvcPlusUserProfile | null {
    return this.#user
  }

  getSyncedServices(): SvcPlusSyncedServices | null {
    return this.#services
  }

  getExpiresAtMs(): number | null {
    return this.#expiresAtMs
  }

  getLastSyncAtMs(): number | null {
    return this.#lastSyncAtMs
  }

  async load(): Promise<void> {
    if (this.#loaded) return
    this.#loaded = true

    if (this.#nativeKeychain) {
      const raw = await this.#nativeKeychain.getSecret(KEYCHAIN_ACCOUNT_KEY)
      if (raw) {
        this.#applyEnvelope(JSON.parse(raw) as Partial<PersistedCredentialEnvelope>)
        return
      }
    }

    if (this.#inMemoryOnly) return

    let rawDisk: string
    try {
      rawDisk = await readFile(this.#credentialsFilePath, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
      throw error
    }

    const encrypted = JSON.parse(rawDisk) as EncryptedDiskPayload
    const key = await this.#resolveOrCreateMasterKey(false)
    if (!key) return

    const decipher = createDecipheriv(
      ENCRYPTION_ALGO,
      key,
      Buffer.from(encrypted.iv, 'base64'),
    )
    decipher.setAuthTag(Buffer.from(encrypted.tag, 'base64'))
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(encrypted.ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf8')
    this.#applyEnvelope(JSON.parse(plaintext) as Partial<PersistedCredentialEnvelope>)
  }

  async saveSession(input: {
    readonly sessionToken: string
    readonly accountsBaseUrl: string
    readonly user: SvcPlusUserProfile
    readonly expiresAtMs?: number | null
  }): Promise<void> {
    const trimmed = input.sessionToken.trim()
    if (!trimmed) {
      throw new Error('Cannot store empty session token')
    }
    this.#sessionToken = trimmed
    this.#accountsBaseUrl = input.accountsBaseUrl
    this.#user = input.user
    this.#expiresAtMs = input.expiresAtMs ?? null
    this.#loaded = true
    await this.#persist()
  }

  async saveUserProfile(user: SvcPlusUserProfile): Promise<void> {
    this.#user = user
    this.#loaded = true
    await this.#persist()
  }

  async saveBridgeSync(input: {
    readonly bridgeToken: string | null
    readonly services: SvcPlusSyncedServices
    readonly syncedAtMs: number
  }): Promise<void> {
    this.#bridgeToken = input.bridgeToken?.trim() ? input.bridgeToken.trim() : null
    this.#services = input.services
    this.#lastSyncAtMs = input.syncedAtMs
    this.#loaded = true
    await this.#persist()
  }

  async clearBridgeToken(): Promise<void> {
    this.#bridgeToken = null
    this.#loaded = true
    await this.#persist()
  }

  async clearAll(): Promise<void> {
    this.#sessionToken = null
    this.#bridgeToken = null
    this.#expiresAtMs = null
    this.#accountsBaseUrl = null
    this.#user = null
    this.#services = null
    this.#lastSyncAtMs = null
    this.#loaded = true

    if (this.#nativeKeychain) {
      await this.#nativeKeychain.deleteSecret(KEYCHAIN_ACCOUNT_KEY)
    }

    if (!this.#inMemoryOnly) {
      await rm(this.#credentialsFilePath, { force: true })
    }
  }

  #applyEnvelope(envelope: Partial<PersistedCredentialEnvelope>): void {
    this.#sessionToken = typeof envelope.sessionToken === 'string' && envelope.sessionToken.trim()
      ? envelope.sessionToken.trim()
      : null
    this.#bridgeToken = typeof envelope.bridgeToken === 'string' && envelope.bridgeToken.trim()
      ? envelope.bridgeToken.trim()
      : null
    this.#expiresAtMs = typeof envelope.expiresAtMs === 'number' ? envelope.expiresAtMs : null
    this.#accountsBaseUrl = typeof envelope.accountsBaseUrl === 'string' ? envelope.accountsBaseUrl : null
    this.#user = envelope.user ?? null
    this.#services = envelope.services ?? null
    this.#lastSyncAtMs = typeof envelope.lastSyncAtMs === 'number' ? envelope.lastSyncAtMs : null
  }

  async #persist(): Promise<void> {
    const envelope: PersistedCredentialEnvelope = {
      v: 1,
      sessionToken: this.#sessionToken,
      bridgeToken: this.#bridgeToken,
      expiresAtMs: this.#expiresAtMs,
      accountsBaseUrl: this.#accountsBaseUrl,
      user: this.#user,
      services: this.#services,
      lastSyncAtMs: this.#lastSyncAtMs,
    }
    const serialized = JSON.stringify(envelope)

    if (this.#nativeKeychain) {
      await this.#nativeKeychain.setSecret(KEYCHAIN_ACCOUNT_KEY, serialized)
      return
    }

    if (this.#inMemoryOnly) return

    const key = await this.#resolveOrCreateMasterKey(true)
    if (!key) return

    const iv = randomBytes(12)
    const cipher = createCipheriv(ENCRYPTION_ALGO, key, iv)
    const ciphertext = Buffer.concat([cipher.update(serialized, 'utf8'), cipher.final()])
    const tag = cipher.getAuthTag()

    const payload: EncryptedDiskPayload = {
      v: 1,
      alg: ENCRYPTION_ALGO,
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      ciphertext: ciphertext.toString('base64'),
    }
    await writeSecureFile(this.#credentialsFilePath, JSON.stringify(payload))
  }

  async #resolveOrCreateMasterKey(createIfMissing: boolean): Promise<Buffer | null> {
    if (this.#masterKey) return this.#masterKey
    try {
      const hex = (await readFile(this.#masterKeyFilePath, 'utf8')).trim()
      const decoded = Buffer.from(hex, 'hex')
      if (decoded.byteLength === 32) {
        this.#masterKey = decoded
        return decoded
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
    if (!createIfMissing) return null
    const generated = randomBytes(32)
    await writeSecureFile(this.#masterKeyFilePath, generated.toString('hex'))
    this.#masterKey = generated
    return generated
  }
}
