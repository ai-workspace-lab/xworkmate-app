import { Context, Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { AccountsSvcPlusClient, AccountsSvcPlusError } from './accounts-client.js'
import { SvcPlusCredentialStore, type SvcPlusNativeKeychain } from './credential-store.js'
import { applyAccountRoutes } from './routes.js'
import {
  DEFAULT_ACCOUNTS_BASE_URL,
  type ManagedBridgeAuth,
  type SvcPlusAccountPublicState,
  type SvcPlusAccountStatus,
  type SvcPlusLoginInput,
  type SvcPlusSyncStatus,
  type SvcPlusUserProfile,
  type SvcPlusVerifyMfaInput,
} from './types.js'
import { redactSecrets, validateServiceUrl } from './url-policy.js'

export { AccountsSvcPlusClient, AccountsSvcPlusError } from './accounts-client.js'
export { SvcPlusCredentialStore, type SvcPlusNativeKeychain, type SvcPlusCredentialStoreOptions } from './credential-store.js'
export { applyAccountRoutes } from './routes.js'
export {
  ServiceUrlValidationError,
  isLoopbackHttpUrl,
  redactSecrets,
  validateOptionalServiceUrl,
  validateServiceUrl,
} from './url-policy.js'
export * from './types.js'

declare module '@deepseek-ai/cordis' {
  interface Context {
    svcplusAccount: SvcPlusAccountService
  }

  interface Events {
    'svcplus-account/state-changed'(state: SvcPlusAccountPublicState): void
    'svcplus-account/signed-out'(): void
    'svcplus-account/session-expired'(): void
  }
}

export interface SvcPlusAccountConfig {
  readonly accountsBaseUrl: string
  readonly storageDir?: string
  readonly requestTimeoutMs: number
  readonly restoreOnStartup: boolean
}

export const Config = z.object({
  accountsBaseUrl: z.string().default(DEFAULT_ACCOUNTS_BASE_URL),
  storageDir: z.string(),
  requestTimeoutMs: z.number().default(10_000),
  restoreOnStartup: z.boolean().default(true),
})

export interface SvcPlusAccountServiceDeps {
  readonly store?: SvcPlusCredentialStore
  readonly nativeKeychain?: SvcPlusNativeKeychain
  readonly fetchFn?: typeof fetch
  readonly clientFactory?: (baseUrl: string) => AccountsSvcPlusClient
}

export const name = '@ai-workspace-lab/dsh-xworkmate-account'
export const inject: string[] = []

function onServiceAvailable(
  ctx: Context,
  serviceName: string,
  callback: (serviceCtx: Context) => () => void,
): void {
  const injectFn = (ctx as unknown as {
    inject?: (deps: string[], cb: (c: Context) => void) => void
  }).inject
  if (typeof injectFn === 'function') {
    injectFn.call(ctx, [serviceName], (serviceCtx: Context) => {
      const dispose = callback(serviceCtx)
      serviceCtx.effect(() => dispose, `dsh-xworkmate-account: ${serviceName}`)
    })
  }
}

interface AccountServiceInternals {
  readonly store: SvcPlusCredentialStore
  readonly fetchFn: typeof fetch | undefined
  readonly clientFactory: ((baseUrl: string) => AccountsSvcPlusClient) | undefined
  readonly requestTimeoutMs: number
  readonly listeners: Set<(state: SvcPlusAccountPublicState) => void>
  accountsBaseUrl: string
  status: SvcPlusAccountStatus
  syncStatus: SvcPlusSyncStatus
  lastError: string | null
  pendingMfaToken: string | null
  pendingMfaBaseUrl: string | null
  disposed: boolean
}

// Stored in a module-private WeakMap keyed by the real service instance so
// Cordis service Proxies cannot break private state access and raw tokens
// are never exposed as enumerable/inspectable properties on the service object.
const kSelf = Symbol('svcplusAccountSelf')
const accountInternals = new WeakMap<object, AccountServiceInternals>()

function getInternals(instance: SvcPlusAccountService): AccountServiceInternals {
  const target = (instance as unknown as { [kSelf]?: object })[kSelf] ?? instance
  const state = accountInternals.get(target)
  if (!state) {
    throw new Error('SvcPlusAccountService internal state is uninitialized')
  }
  return state
}

export class SvcPlusAccountService extends Service {
  constructor(
    ctx: Context,
    config: Partial<SvcPlusAccountConfig> = {},
    deps: SvcPlusAccountServiceDeps = {},
  ) {
    super(ctx, 'svcplusAccount')
    Object.defineProperty(this, kSelf, {
      value: this,
      enumerable: false,
      configurable: false,
      writable: false,
    })

    const store = deps.store ?? new SvcPlusCredentialStore({
      ...(config.storageDir ? { storageDir: config.storageDir } : {}),
      ...(deps.nativeKeychain ? { nativeKeychain: deps.nativeKeychain } : {}),
    })

    const internals: AccountServiceInternals = {
      store,
      fetchFn: deps.fetchFn,
      clientFactory: deps.clientFactory,
      requestTimeoutMs: config.requestTimeoutMs ?? 10_000,
      listeners: new Set(),
      accountsBaseUrl: validateServiceUrl(
        config.accountsBaseUrl ?? DEFAULT_ACCOUNTS_BASE_URL,
        { label: 'Accounts' },
      ),
      status: 'signed-out',
      syncStatus: 'idle',
      lastError: null,
      pendingMfaToken: null,
      pendingMfaBaseUrl: null,
      disposed: false,
    }
    accountInternals.set(this, internals)

    ctx.effect(() => () => {
      internals.disposed = true
      internals.pendingMfaToken = null
      internals.pendingMfaBaseUrl = null
      internals.listeners.clear()
    }, 'dsh-xworkmate-account: dispose')
  }

  /** Prevents accidental token exposure via JSON.stringify(service). */
  toJSON(): SvcPlusAccountPublicState {
    return this.getState()
  }

  /** Safe public projection; never contains sessionToken, MFA ticket, or BRIDGE_AUTH_TOKEN. */
  getState(): SvcPlusAccountPublicState {
    const s = getInternals(this)
    const tokenPresence = s.store.getTokenPresence()
    const services = s.status === 'signed-in'
      ? (s.store.getSyncedServices() ?? {
          bridgeServerUrl: null,
          aiDesktopUrl: null,
          mausbotUrl: null,
        })
      : {
          bridgeServerUrl: null,
          aiDesktopUrl: null,
          mausbotUrl: null,
        }

    return {
      status: s.status,
      accountsBaseUrl: s.accountsBaseUrl,
      user: s.status === 'signed-in' ? s.store.getUserProfile() : null,
      mfaPending: s.status === 'mfa-required' && Boolean(s.pendingMfaToken),
      syncStatus: s.status === 'signed-in' ? s.syncStatus : 'idle',
      services,
      tokenConfigured: s.status === 'signed-in'
        ? tokenPresence
        : { session: false, bridge: false },
      lastSyncAtMs: s.status === 'signed-in' ? s.store.getLastSyncAtMs() : null,
      lastError: s.lastError,
    }
  }

  getProfile(): SvcPlusUserProfile | null {
    return this.getState().user
  }

  getKnownSecretsForRedaction(): readonly string[] {
    const s = getInternals(this)
    return [
      ...s.store.getKnownSecrets(),
      ...(s.pendingMfaToken ? [s.pendingMfaToken] : []),
    ]
  }

  /**
   * Host-only accessor for dsh-bridge-connector.
   * Returns null when signed out, missing BRIDGE_AUTH_TOKEN, or missing bridgeServerUrl.
   */
  getManagedBridgeAuth(): ManagedBridgeAuth | null {
    const s = getInternals(this)
    if (s.disposed || s.status !== 'signed-in') {
      return null
    }
    const sessionToken = s.store.getSessionToken()
    const bridgeToken = s.store.getBridgeToken()
    const bridgeServerUrl = s.store.getSyncedServices()?.bridgeServerUrl ?? null
    if (!sessionToken || !bridgeToken || !bridgeServerUrl) {
      return null
    }
    return {
      bridgeServerUrl,
      bridgeToken,
    }
  }

  subscribe(listener: (state: SvcPlusAccountPublicState) => void): () => void {
    const s = getInternals(this)
    s.listeners.add(listener)
    return () => {
      s.listeners.delete(listener)
    }
  }

  async *watch(signal?: AbortSignal): AsyncIterable<SvcPlusAccountPublicState> {
    const s = getInternals(this)
    if (signal?.aborted || s.disposed) return

    const queue: SvcPlusAccountPublicState[] = [this.getState()]
    let wake: (() => void) | undefined

    const unsubscribe = this.subscribe((next) => {
      queue.push(next)
      wake?.()
      wake = undefined
    })

    const onAbort = () => {
      wake?.()
      wake = undefined
    }
    signal?.addEventListener('abort', onAbort, { once: true })

    try {
      while (!signal?.aborted && !s.disposed) {
        if (queue.length > 0) {
          yield queue.shift()!
          continue
        }
        await new Promise<void>((resolve) => {
          wake = resolve
        })
      }
    } finally {
      unsubscribe()
      signal?.removeEventListener('abort', onAbort)
    }
  }

  async initialize(options: { readonly restoreSession?: boolean } = {}): Promise<SvcPlusAccountPublicState> {
    const s = getInternals(this)
    await s.store.load()
    const storedBaseUrl = s.store.getAccountsBaseUrl()
    if (storedBaseUrl) {
      s.accountsBaseUrl = validateServiceUrl(storedBaseUrl, { label: 'Accounts' })
    }

    const sessionToken = s.store.getSessionToken()
    if (!sessionToken) {
      s.status = 'signed-out'
      s.syncStatus = 'idle'
      return this.getState()
    }

    s.status = 'signed-in'
    s.syncStatus = s.store.getBridgeToken() ? 'ready' : 'missing-bridge-token'
    this.#emitStateChanged(s)

    if (options.restoreSession !== false) {
      await this.restoreSession()
    }
    return this.getState()
  }

  async login(input: SvcPlusLoginInput): Promise<SvcPlusAccountPublicState> {
    const s = getInternals(this)
    const baseUrl = input.accountsBaseUrl
      ? validateServiceUrl(input.accountsBaseUrl, { label: 'Accounts' })
      : s.accountsBaseUrl

    s.accountsBaseUrl = baseUrl
    s.lastError = null

    const client = this.#createClient(s, baseUrl)
    try {
      const result = await client.login({
        identifier: input.identifier,
        password: input.password,
      })

      if (result.status === 'mfa_required') {
        s.pendingMfaToken = result.mfaToken
        s.pendingMfaBaseUrl = baseUrl
        s.status = 'mfa-required'
        s.syncStatus = 'idle'
        this.#emitStateChanged(s)
        return this.getState()
      }

      s.pendingMfaToken = null
      s.pendingMfaBaseUrl = null
      await s.store.saveSession({
        sessionToken: result.token,
        accountsBaseUrl: baseUrl,
        user: result.user,
        expiresAtMs: result.expiresAtMs,
      })
      s.status = 'signed-in'
      this.#emitStateChanged(s)

      return await this.syncProfile()
    } catch (error) {
      s.lastError = this.#formatError(error, [input.password])
      this.#emitStateChanged(s)
      throw error
    }
  }

  async verifyMfa(input: SvcPlusVerifyMfaInput): Promise<SvcPlusAccountPublicState> {
    const s = getInternals(this)
    if (!s.pendingMfaToken) {
      throw new AccountsSvcPlusError({
        statusCode: 400,
        errorCode: 'missing_mfa_challenge',
        message: 'No pending MFA challenge is active',
      })
    }

    const baseUrl = input.accountsBaseUrl
      ? validateServiceUrl(input.accountsBaseUrl, { label: 'Accounts' })
      : (s.pendingMfaBaseUrl ?? s.accountsBaseUrl)

    s.lastError = null
    const client = this.#createClient(s, baseUrl)
    try {
      const result = await client.verifyMfa({
        mfaToken: s.pendingMfaToken,
        code: input.code,
      })

      s.pendingMfaToken = null
      s.pendingMfaBaseUrl = null
      s.accountsBaseUrl = baseUrl
      await s.store.saveSession({
        sessionToken: result.token,
        accountsBaseUrl: baseUrl,
        user: result.user,
        expiresAtMs: result.expiresAtMs,
      })
      s.status = 'signed-in'
      this.#emitStateChanged(s)

      return await this.syncProfile()
    } catch (error) {
      s.lastError = this.#formatError(error)
      this.#emitStateChanged(s)
      throw error
    }
  }

  cancelMfa(): SvcPlusAccountPublicState {
    const s = getInternals(this)
    s.pendingMfaToken = null
    s.pendingMfaBaseUrl = null
    if (s.status === 'mfa-required') {
      s.status = s.store.getSessionToken() ? 'signed-in' : 'signed-out'
      s.lastError = null
      this.#emitStateChanged(s)
    }
    return this.getState()
  }

  async restoreSession(): Promise<SvcPlusAccountPublicState> {
    const s = getInternals(this)
    const token = s.store.getSessionToken()
    if (!token) {
      s.status = 'signed-out'
      s.syncStatus = 'idle'
      return this.getState()
    }

    const client = this.#createClient(s, s.accountsBaseUrl)
    try {
      const session = await client.loadSession(token)
      await s.store.saveUserProfile(session.user)
      s.status = 'signed-in'
      s.lastError = null
      return await this.syncProfile()
    } catch (error) {
      if (error instanceof AccountsSvcPlusError && error.statusCode === 401) {
        await this.signOut()
        s.lastError = 'Session expired. Please sign in again.'
        this.ctx.emit('svcplus-account/session-expired')
        this.#emitStateChanged(s)
        return this.getState()
      }
      s.lastError = this.#formatError(error)
      this.#emitStateChanged(s)
      return this.getState()
    }
  }

  async syncProfile(): Promise<SvcPlusAccountPublicState> {
    const s = getInternals(this)
    const token = s.store.getSessionToken()
    if (!token || s.status !== 'signed-in') {
      await s.store.clearBridgeToken()
      s.syncStatus = 'idle'
      this.#emitStateChanged(s)
      return this.getState()
    }

    s.syncStatus = 'syncing'
    s.lastError = null
    this.#emitStateChanged(s)

    const client = this.#createClient(s, s.accountsBaseUrl)
    try {
      const synced = await client.syncProfile(token)
      await s.store.saveBridgeSync({
        bridgeToken: synced.bridgeToken,
        services: {
          bridgeServerUrl: synced.bridgeServerUrl,
          aiDesktopUrl: synced.aiDesktopUrl,
          mausbotUrl: synced.mausbotUrl,
        },
        syncedAtMs: synced.syncedAtMs,
      })

      if (!synced.bridgeToken) {
        s.syncStatus = 'missing-bridge-token'
        s.lastError = 'Bridge authorization token (BRIDGE_AUTH_TOKEN) is unavailable'
      } else if (!synced.bridgeServerUrl) {
        s.syncStatus = 'error'
        s.lastError = 'Bridge server URL is unavailable in synced profile'
      } else {
        s.syncStatus = 'ready'
        s.lastError = null
      }

      this.#emitStateChanged(s)
      return this.getState()
    } catch (error) {
      if (error instanceof AccountsSvcPlusError && error.statusCode === 401) {
        await this.signOut()
        s.lastError = 'Session expired. Please sign in again.'
        this.ctx.emit('svcplus-account/session-expired')
        this.#emitStateChanged(s)
        return this.getState()
      }
      // Never retain stale BRIDGE_AUTH_TOKEN if sync failed.
      await s.store.clearBridgeToken()
      s.syncStatus = 'error'
      s.lastError = this.#formatError(error)
      this.#emitStateChanged(s)
      return this.getState()
    }
  }

  async signOut(): Promise<SvcPlusAccountPublicState> {
    const s = getInternals(this)
    // Immediately mark signed-out synchronously so concurrent callers see disconnected state right away.
    s.status = 'signed-out'
    s.syncStatus = 'idle'
    s.pendingMfaToken = null
    s.pendingMfaBaseUrl = null
    s.lastError = null

    await s.store.clearAll()

    this.ctx.emit('svcplus-account/signed-out')
    this.#emitStateChanged(s)
    return this.getState()
  }

  #createClient(s: AccountServiceInternals, baseUrl: string): AccountsSvcPlusClient {
    if (s.clientFactory) {
      return s.clientFactory(baseUrl)
    }
    return new AccountsSvcPlusClient({
      baseUrl,
      ...(s.fetchFn ? { fetchFn: s.fetchFn } : {}),
      timeoutMs: s.requestTimeoutMs,
    })
  }

  #formatError(error: unknown, extraSecrets: readonly string[] = []): string {
    const raw = error instanceof Error ? error.message : String(error)
    return redactSecrets(raw, [...this.getKnownSecretsForRedaction(), ...extraSecrets])
  }

  #emitStateChanged(s: AccountServiceInternals): void {
    const snapshot = this.getState()
    this.ctx.emit('svcplus-account/state-changed', snapshot)
    for (const listener of s.listeners) {
      try {
        listener(snapshot)
      } catch {
        // Isolate subscriber errors so all listeners receive sign-out/state updates.
      }
    }
  }
}

export function apply(ctx: Context, config: Partial<SvcPlusAccountConfig> = {}): void {
  const service = new SvcPlusAccountService(ctx, config)
  onServiceAvailable(ctx, 'webServer', (webCtx) => applyAccountRoutes(webCtx, { service }))

  ctx.effect(() => {
    void service.initialize({ restoreSession: config.restoreOnStartup !== false })
    return () => {}
  }, 'dsh-xworkmate-account: startup')
}
