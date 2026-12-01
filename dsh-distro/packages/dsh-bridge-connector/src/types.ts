export type BridgeConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error'

/** Safe connection snapshot; never carries BRIDGE_AUTH_TOKEN. */
export interface BridgeConnectionState {
  readonly status: BridgeConnectionStatus
  readonly endpoint: string | null
  readonly lastConnectedAtMs: number | null
  readonly lastError: string | null
}

export interface JsonRpcRequest {
  readonly jsonrpc: '2.0'
  readonly id: string | number
  readonly method: string
  readonly params?: Record<string, unknown>
}

export interface JsonRpcErrorObject {
  readonly code: number
  readonly message: string
  readonly data?: unknown
}

export interface JsonRpcResponse<TResult = unknown> {
  readonly jsonrpc?: string
  readonly id?: string | number | null
  readonly result?: TResult
  readonly error?: JsonRpcErrorObject
}

export interface BridgeRpcCallOptions {
  readonly signal?: AbortSignal
  readonly timeoutMs?: number
  readonly id?: string | number
}
