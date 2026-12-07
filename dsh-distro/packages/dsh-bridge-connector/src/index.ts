import { Context, Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import {
  redactSecrets,
  type ManagedBridgeAuth,
  type SvcPlusAccountService,
} from '@ai-workspace-lab/dsh-xworkmate-account'
import { BridgeRpcClient, BridgeRpcError } from './bridge-client.js'
import { resolveManagedBridgeRpcEndpoint } from './endpoint.js'
import type {
  BridgeConnectionState,
  BridgeConnectionStatus,
  BridgeRpcCallOptions,
} from './types.js'

export { BridgeRpcClient, BridgeRpcError, type BridgeRpcClientOptions } from './bridge-client.js'
export {
  BridgeEndpointError,
  isDisallowedBridgeMappingPath,
  resolveManagedBridgeRpcEndpoint,
} from './endpoint.js'
export * from './types.js'

declare module '@deepseek-ai/cordis' {
  interface Context {
    bridgeConnector: BridgeConnectorService
  }

  interface Events {
    'bridge-connector/state-changed'(state: BridgeConnectionState): void
  }
}

export interface BridgeConnectorConfig {
  readonly autoConnect: boolean
  readonly healthMethod: string
  readonly requestTimeoutMs: number
}

export const Config = z.object({
  autoConnect: z.boolean().default(false),
  healthMethod: z.string().default('bridge.ping'),
  requestTimeoutMs: z.number().default(30_000),
})

export interface BridgeConnectorServiceDeps {
  readonly fetchFn?: typeof fetch
  readonly svcplusAccount?: SvcPlusAccountService
}

export const name = '@ai-workspace-lab/dsh-bridge-connector'
export const inject: string[] = []

interface ConnectorInternals {
  readonly fetchFn: typeof fetch | undefined
  readonly injectedAccount: SvcPlusAccountService | undefined
  readonly config: BridgeConnectorConfig
  readonly listeners: Set<(state: BridgeConnectionState) => void>
  status: BridgeConnectionStatus
  endpoint: string | null
  lastConnectedAtMs: number | null
  lastError: string | null
  client: BridgeRpcClient | null
  connectionEpoch: number
  activeAbort: AbortController | null
  disposed: boolean
}

const kSelf = Symbol('bridgeConnectorSelf')
const connectorInternals = new WeakMap<object, ConnectorInternals>()

function getInternals(instance: BridgeConnectorService): ConnectorInternals {
  const target = (instance as unknown as { [kSelf]?: object })[kSelf] ?? instance
  const state = connectorInternals.get(target)
  if (!state) {
    throw new Error('BridgeConnectorService internal state is uninitialized')
  }
  return state
}

export class BridgeConnectorService extends Service {
  constructor(
    ctx: Context,
    config: Partial<BridgeConnectorConfig> = {},
    deps: BridgeConnectorServiceDeps = {},
  ) {
    super(ctx, 'bridgeConnector')
    Object.defineProperty(this, kSelf, {
      value: this,
      enumerable: false,
      configurable: false,
      writable: false,
    })

    const internals: ConnectorInternals = {
      fetchFn: deps.fetchFn,
      injectedAccount: deps.svcplusAccount,
      config: {
        autoConnect: config.autoConnect ?? false,
        healthMethod: config.healthMethod ?? 'bridge.ping',
        requestTimeoutMs: config.requestTimeoutMs ?? 30_000,
      },
      listeners: new Set(),
      status: 'disconnected',
      endpoint: null,
      lastConnectedAtMs: null,
      lastError: null,
      client: null,
      connectionEpoch: 0,
      activeAbort: null,
      disposed: false,
    }
    connectorInternals.set(this, internals)

    this.#bindAccountLifecycle(internals)

    ctx.effect(() => () => {
      internals.disposed = true
      this.disconnect()
      internals.listeners.clear()
    }, 'dsh-bridge-connector: dispose')
  }

  /** Safe snapshot without BRIDGE_AUTH_TOKEN. */
  toJSON(): BridgeConnectionState {
    return this.getState()
  }

  getState(): BridgeConnectionState {
    const s = getInternals(this)
    return {
      status: s.status,
      endpoint: s.endpoint,
      lastConnectedAtMs: s.lastConnectedAtMs,
      lastError: s.lastError,
    }
  }

  get status(): BridgeConnectionStatus {
    return getInternals(this).status
  }

  subscribe(listener: (state: BridgeConnectionState) => void): () => void {
    const s = getInternals(this)
    s.listeners.add(listener)
    return () => {
      s.listeners.delete(listener)
    }
  }

  async *watch(signal?: AbortSignal): AsyncIterable<BridgeConnectionState> {
    const s = getInternals(this)
    if (signal?.aborted || s.disposed) return

    const queue: BridgeConnectionState[] = [this.getState()]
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

  /**
   * Establishes managed bridge readiness strictly from dsh-xworkmate-account.
   * Refuses connection and stays disconnected if signed out or missing BRIDGE_AUTH_TOKEN.
   */
  async connect(options: { readonly verifyHealth?: boolean } = {}): Promise<BridgeConnectionState> {
    const s = getInternals(this)
    const auth = this.#requireManagedAuthOrDisconnect(s)
    const epoch = ++s.connectionEpoch
    const endpoint = resolveManagedBridgeRpcEndpoint(auth.bridgeServerUrl)

    const client = new BridgeRpcClient({
      bridgeServerUrl: auth.bridgeServerUrl,
      bridgeToken: auth.bridgeToken,
      ...(s.fetchFn ? { fetchFn: s.fetchFn } : {}),
      timeoutMs: s.config.requestTimeoutMs,
    })

    s.activeAbort?.abort()
    const abortController = new AbortController()
    s.activeAbort = abortController
    s.client = client
    s.endpoint = endpoint
    s.lastError = null

    if (options.verifyHealth === false) {
      s.status = 'connected'
      s.lastConnectedAtMs = Date.now()
      this.#emitStateChanged(s)
      return this.getState()
    }

    s.status = 'connecting'
    this.#emitStateChanged(s)

    try {
      await client.call(s.config.healthMethod, {}, { signal: abortController.signal })
      // Re-verify that account was not signed out or disposed while connecting.
      const stillAuthorized = this.#getAccountAuth(s)
      if (s.disposed || epoch !== s.connectionEpoch || !stillAuthorized) {
        this.disconnect()
        throw new BridgeRpcError({
          code: 'disconnected',
          statusCode: 401,
          message: 'Bridge disconnected during handshake because account signed out',
        })
      }

      s.status = 'connected'
      s.lastConnectedAtMs = Date.now()
      s.lastError = null
      this.#emitStateChanged(s)
      return this.getState()
    } catch (error) {
      if (s.disposed || epoch !== s.connectionEpoch || !this.#getAccountAuth(s)) {
        this.disconnect()
        throw error
      }
      s.status = 'error'
      s.lastError = redactSecrets(
        error instanceof Error ? error.message : String(error),
        [auth.bridgeToken],
      )
      this.#emitStateChanged(s)
      throw error
    } finally {
      if (s.activeAbort === abortController) {
        s.activeAbort = null
      }
    }
  }

  disconnect(reason?: string): BridgeConnectionState {
    const s = getInternals(this)
    s.connectionEpoch++
    s.activeAbort?.abort()
    s.activeAbort = null
    s.client = null
    s.endpoint = null
    s.status = 'disconnected'
    s.lastError = reason ? redactSecrets(reason) : null
    this.#emitStateChanged(s)
    return this.getState()
  }

  /**
   * Executes a JSON-RPC call over `${bridgeServerUrl}/acp/rpc`.
   * Always re-verifies live account grant; never uses stale or fallback tokens.
   */
  async call<TResult = unknown>(
    method: string,
    params?: Record<string, unknown>,
    options: BridgeRpcCallOptions = {},
  ): Promise<TResult> {
    const s = getInternals(this)
    const auth = this.#requireManagedAuthOrDisconnect(s)

    if (!s.client || !s.client.matchesCredentials(auth.bridgeServerUrl, auth.bridgeToken)) {
      s.client = new BridgeRpcClient({
        bridgeServerUrl: auth.bridgeServerUrl,
        bridgeToken: auth.bridgeToken,
        ...(s.fetchFn ? { fetchFn: s.fetchFn } : {}),
        timeoutMs: s.config.requestTimeoutMs,
      })
      s.endpoint = s.client.endpoint
    }

    try {
      const result = await s.client.call<TResult>(method, params, options)
      if (!this.#getAccountAuth(s)) {
        this.disconnect()
        throw new BridgeRpcError({
          code: 'disconnected',
          statusCode: 401,
          message: 'Account signed out while bridge RPC was in flight',
        })
      }
      if (s.status !== 'connected') {
        s.status = 'connected'
        s.lastConnectedAtMs = Date.now()
        s.lastError = null
        this.#emitStateChanged(s)
      }
      return result
    } catch (error) {
      if (!this.#getAccountAuth(s)) {
        this.disconnect()
      } else {
        s.status = 'error'
        s.lastError = redactSecrets(
          error instanceof Error ? error.message : String(error),
          [auth.bridgeToken],
        )
        this.#emitStateChanged(s)
      }
      throw error
    }
  }

  #getAccountService(s: ConnectorInternals): SvcPlusAccountService | undefined {
    if (s.injectedAccount) return s.injectedAccount
    return (this.ctx as unknown as { get?: (key: string) => unknown }).get?.('svcplusAccount') as
      | SvcPlusAccountService
      | undefined
  }

  #getAccountAuth(s: ConnectorInternals): ManagedBridgeAuth | null {
    if (s.disposed) return null
    const account = this.#getAccountService(s)
    if (!account) return null
    return account.getManagedBridgeAuth()
  }

  #requireManagedAuthOrDisconnect(s: ConnectorInternals): ManagedBridgeAuth {
    const auth = this.#getAccountAuth(s)
    if (!auth) {
      this.disconnect()
      throw new BridgeRpcError({
        code: 'disconnected',
        statusCode: 401,
        message: 'Bridge is disconnected: accounts.svc.plus is signed out or BRIDGE_AUTH_TOKEN is missing',
      })
    }
    return auth
  }

  #bindAccountLifecycle(s: ConnectorInternals): void {
    const handleAccountChange = () => {
      const auth = this.#getAccountAuth(s)
      if (!auth) {
        if (s.status !== 'disconnected' || s.client !== null || s.endpoint !== null) {
          this.disconnect()
        }
        return
      }
      if (s.config.autoConnect && s.status === 'disconnected') {
        void this.connect().catch(() => {
          // Connection error state is already captured on s.lastError.
        })
      }
    }

    this.ctx.on('svcplus-account/signed-out', () => {
      this.disconnect()
    })
    this.ctx.on('svcplus-account/session-expired', () => {
      this.disconnect()
    })
    this.ctx.on('svcplus-account/state-changed', handleAccountChange)

    if (s.injectedAccount) {
      const unsub = s.injectedAccount.subscribe(handleAccountChange)
      this.ctx.effect(() => unsub, 'dsh-bridge-connector: account-sub')
      return
    }

    const injectFn = (this.ctx as unknown as {
      inject?: (deps: string[], cb: (c: Context) => void) => void
    }).inject
    if (typeof injectFn === 'function') {
      injectFn.call(this.ctx, ['svcplusAccount'], (accountCtx: Context) => {
        const unsub = accountCtx.svcplusAccount.subscribe(handleAccountChange)
        accountCtx.effect(() => () => {
          unsub()
          this.disconnect()
        }, 'dsh-bridge-connector: account-binding')
        handleAccountChange()
      })
    }
  }

  #emitStateChanged(s: ConnectorInternals): void {
    const snapshot = this.getState()
    this.ctx.emit('bridge-connector/state-changed', snapshot)
    for (const listener of s.listeners) {
      try {
        listener(snapshot)
      } catch {
        // Isolate subscriber failures.
      }
    }
  }
}

export function apply(ctx: Context, config: Partial<BridgeConnectorConfig> = {}): void {
  new BridgeConnectorService(ctx, config)
}
