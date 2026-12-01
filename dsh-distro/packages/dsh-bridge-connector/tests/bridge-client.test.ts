import { describe, expect, it, vi } from 'vitest'
import { BridgeRpcClient, BridgeRpcError } from '../src/bridge-client.js'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('BridgeRpcClient', () => {
  it('refuses construction when BRIDGE_AUTH_TOKEN is missing or empty', () => {
    expect(() =>
      new BridgeRpcClient({
        bridgeServerUrl: 'https://bridge.svc.plus',
        bridgeToken: '   ',
      }),
    ).toThrow(BridgeRpcError)
  })

  it('sends JSON-RPC 2.0 POST requests strictly to /acp/rpc with Bearer BRIDGE_AUTH_TOKEN', async () => {
    const token = 'bridge_auth_secret_token_xyz'
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        jsonrpc: '2.0',
        id: 1,
        result: { ok: true, tasks: ['t1'] },
      }),
    )

    const client = new BridgeRpcClient({
      bridgeServerUrl: 'https://bridge.svc.plus',
      bridgeToken: token,
      fetchFn,
    })

    expect(client.endpoint).toBe('https://bridge.svc.plus/acp/rpc')
    expect(JSON.stringify(client)).not.toContain(token)

    const result = await client.call<{ ok: boolean; tasks: string[] }>('tasks.list', {
      limit: 10,
    })
    expect(result).toEqual({ ok: true, tasks: ['t1'] })

    expect(fetchFn).toHaveBeenCalledTimes(1)
    const [url, init] = fetchFn.mock.calls[0]!
    expect(url).toBe('https://bridge.svc.plus/acp/rpc')
    expect(init?.method).toBe('POST')
    expect((init?.headers as Record<string, string>).authorization).toBe(`Bearer ${token}`)
    expect(JSON.parse(String(init?.body))).toEqual({
      jsonrpc: '2.0',
      id: 1,
      method: 'tasks.list',
      params: { limit: 10 },
    })
  })

  it('redacts BRIDGE_AUTH_TOKEN from JSON-RPC and HTTP errors', async () => {
    const token = 'bridge_secret_should_never_leak'
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse(
        {
          jsonrpc: '2.0',
          id: 1,
          error: { code: -32001, message: `Invalid token Bearer ${token}` },
        },
        401,
      ),
    )

    const client = new BridgeRpcClient({
      bridgeServerUrl: 'https://bridge.svc.plus',
      bridgeToken: token,
      fetchFn,
    })

    let captured: unknown
    try {
      await client.ping()
    } catch (error) {
      captured = error
    }

    expect(captured).toBeInstanceOf(BridgeRpcError)
    const err = captured as BridgeRpcError
    expect(err.statusCode).toBe(401)
    expect(err.message).not.toContain(token)
    expect(JSON.stringify(err)).not.toContain(token)
  })
})
