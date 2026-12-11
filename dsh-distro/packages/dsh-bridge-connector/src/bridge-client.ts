import { redactSecrets } from '@ai-workspace-lab/dsh-xworkmate-account'
import { resolveManagedBridgeRpcEndpoint } from './endpoint.js'
import type { BridgeRpcCallOptions, JsonRpcRequest, JsonRpcResponse } from './types.js'

export class BridgeRpcError extends Error {
  readonly code: string | number
  readonly statusCode: number

  constructor(options: {
    code: string | number
    statusCode: number
    message: string
    knownSecrets?: readonly (string | null | undefined)[]
  }) {
    super(redactSecrets(options.message, options.knownSecrets))
    this.name = 'BridgeRpcError'
    this.code = options.code
    this.statusCode = options.statusCode
  }

  toJSON(): { name: string; code: string | number; statusCode: number; message: string } {
    return {
      name: this.name,
      code: this.code,
      statusCode: this.statusCode,
      message: this.message,
    }
  }
}

export interface BridgeRpcClientOptions {
  readonly bridgeServerUrl: string
  readonly bridgeToken: string
  readonly fetchFn?: typeof fetch
  readonly timeoutMs?: number
}

/**
 * JSON-RPC 2.0 client bound strictly to `${bridgeServerUrl}/acp/rpc`
 * and authenticated with the host-only `BRIDGE_AUTH_TOKEN`.
 */
export class BridgeRpcClient {
  readonly endpoint: string
  readonly #bridgeToken: string
  readonly #fetchFn: typeof fetch
  readonly #timeoutMs: number
  #nextId = 1

  constructor(options: BridgeRpcClientOptions) {
    const token = options.bridgeToken.trim()
    if (!token) {
      throw new BridgeRpcError({
        code: 'missing_bridge_auth_token',
        statusCode: 401,
        message: 'BRIDGE_AUTH_TOKEN is required; bridge is disconnected',
      })
    }

    this.endpoint = resolveManagedBridgeRpcEndpoint(options.bridgeServerUrl)
    this.#bridgeToken = token
    this.#fetchFn = options.fetchFn ?? globalThis.fetch
    if (typeof this.#fetchFn !== 'function') {
      throw new Error('Global fetch is unavailable; supply fetchFn explicitly')
    }
    this.#timeoutMs = options.timeoutMs ?? 30_000
  }

  /** Never exposes BRIDGE_AUTH_TOKEN when serialized. */
  toJSON(): { endpoint: string } {
    return { endpoint: this.endpoint }
  }

  matchesCredentials(bridgeServerUrl: string, bridgeToken: string): boolean {
    try {
      return (
        resolveManagedBridgeRpcEndpoint(bridgeServerUrl) === this.endpoint &&
        bridgeToken.trim() === this.#bridgeToken
      )
    } catch {
      return false
    }
  }

  async ping(options: BridgeRpcCallOptions = {}): Promise<unknown> {
    return this.call('bridge.ping', {}, options)
  }

  async call<TResult = unknown>(
    method: string,
    params?: Record<string, unknown>,
    options: BridgeRpcCallOptions = {},
  ): Promise<TResult> {
    const trimmedMethod = method.trim()
    if (!trimmedMethod) {
      throw new BridgeRpcError({
        code: 'invalid_method',
        statusCode: 400,
        message: 'JSON-RPC method name is required',
      })
    }

    const requestId = options.id ?? this.#nextId++
    const body: JsonRpcRequest = {
      jsonrpc: '2.0',
      id: requestId,
      method: trimmedMethod,
      ...(params !== undefined ? { params } : {}),
    }

    const timeoutMs = options.timeoutMs ?? this.#timeoutMs
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), timeoutMs)
    timeout.unref?.()

    const onExternalAbort = () => controller.abort()
    options.signal?.addEventListener('abort', onExternalAbort, { once: true })

    try {
      const response = await this.#fetchFn(this.endpoint, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          authorization: `Bearer ${this.#bridgeToken}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      })

      const rawText = await response.text()
      let decoded: JsonRpcResponse<TResult> | undefined
      if (rawText.trim()) {
        try {
          decoded = JSON.parse(rawText) as JsonRpcResponse<TResult>
        } catch {
          throw new BridgeRpcError({
            code: 'invalid_json',
            statusCode: response.status,
            message: `Bridge returned non-JSON response (HTTP ${response.status})`,
            knownSecrets: [this.#bridgeToken],
          })
        }
      }

      if (!response.ok) {
        const errMsg = decoded?.error?.message || `Bridge request failed with HTTP ${response.status}`
        throw new BridgeRpcError({
          code: decoded?.error?.code ?? 'http_error',
          statusCode: response.status,
          message: errMsg,
          knownSecrets: [this.#bridgeToken],
        })
      }

      if (!decoded) {
        throw new BridgeRpcError({
          code: 'empty_response',
          statusCode: response.status,
          message: 'Bridge returned an empty JSON-RPC response',
        })
      }

      if (decoded.error) {
        throw new BridgeRpcError({
          code: decoded.error.code,
          statusCode: response.status,
          message: decoded.error.message || 'JSON-RPC error',
          knownSecrets: [this.#bridgeToken],
        })
      }

      return decoded.result as TResult
    } catch (error) {
      if (error instanceof BridgeRpcError) {
        throw error
      }
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new BridgeRpcError({
          code: options.signal?.aborted ? 'aborted' : 'timeout',
          statusCode: options.signal?.aborted ? 499 : 504,
          message: options.signal?.aborted
            ? 'Bridge request aborted'
            : `Bridge request timed out after ${timeoutMs}ms`,
          knownSecrets: [this.#bridgeToken],
        })
      }
      const message = error instanceof Error ? error.message : String(error)
      throw new BridgeRpcError({
        code: 'network_error',
        statusCode: 503,
        message: `Bridge RPC failed: ${message}`,
        knownSecrets: [this.#bridgeToken],
      })
    } finally {
      clearTimeout(timeout)
      options.signal?.removeEventListener('abort', onExternalAbort)
    }
  }
}
