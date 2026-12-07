import { Context } from '@deepseek-ai/cordis'
import {
  SvcPlusAccountService,
  SvcPlusCredentialStore,
} from '@ai-workspace-lab/dsh-xworkmate-account'
import { describe, expect, it, vi } from 'vitest'
import {
  BridgeConnectorService,
  BridgeRpcError,
  type BridgeConnectionState,
} from '../src/index.js'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('BridgeConnectorService', () => {
  it('stays disconnected and refuses requests when signed out (no local ACP or gateway fallback)', async () => {
    const ctx = new Context()
    const bridgeFetch = vi.fn<typeof fetch>()
    const accountStore = new SvcPlusCredentialStore({ inMemoryOnly: true })
    new SvcPlusAccountService(ctx, {}, { store: accountStore, fetchFn: vi.fn() })
    const connector = new BridgeConnectorService(ctx, {}, { fetchFn: bridgeFetch })

    expect(connector.status).toBe('disconnected')
    expect(connector.getState()).toEqual({
      status: 'disconnected',
      endpoint: null,
      lastConnectedAtMs: null,
      lastError: null,
    })

    await expect(connector.connect()).rejects.toThrow(BridgeRpcError)
    await expect(connector.call('session.list')).rejects.toThrow(BridgeRpcError)
    expect(bridgeFetch).not.toHaveBeenCalled()
    expect(connector.status).toBe('disconnected')

    await ctx.fiber.dispose()
  })

  it('refuses connection when signed in but BRIDGE_AUTH_TOKEN is missing', async () => {
    const ctx = new Context()
    const accountFetch = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          token: 'session_only_token',
          user: { id: 'u1', email: 'no-bridge@svc.plus', name: 'NoBridge', role: 'user' },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          bridgeServerUrl: 'https://bridge.svc.plus',
          // BRIDGE_AUTH_TOKEN missing
        }),
      )
    const bridgeFetch = vi.fn<typeof fetch>()

    const store = new SvcPlusCredentialStore({ inMemoryOnly: true })
    const account = new SvcPlusAccountService(ctx, {}, { store, fetchFn: accountFetch })
    const connector = new BridgeConnectorService(ctx, {}, { fetchFn: bridgeFetch })

    await account.login({ identifier: 'no-bridge@svc.plus', password: 'pw' })
    expect(connector.status).toBe('disconnected')

    await expect(connector.connect()).rejects.toThrow(/BRIDGE_AUTH_TOKEN is missing|disconnected/i)
    await expect(connector.call('bridge.ping')).rejects.toThrow(BridgeRpcError)
    expect(bridgeFetch).not.toHaveBeenCalled()

    await ctx.fiber.dispose()
  })

  it('connects over /acp/rpc after account login & sync, and flips to disconnected immediately on signOut', async () => {
    const ctx = new Context()
    const bridgeSecret = 'bridge_auth_secret_live_123'
    const sessionSecret = 'session_secret_live_456'

    const accountFetch = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          token: sessionSecret,
          user: { id: 'u1', email: 'live@svc.plus', name: 'Live', role: 'admin' },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          bridgeServerUrl: 'https://bridge.svc.plus',
          bridgeCredential: { token: bridgeSecret },
        }),
      )

    const bridgeFetch = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ jsonrpc: '2.0', id: 1, result: { pong: true } }))
      .mockResolvedValueOnce(jsonResponse({ jsonrpc: '2.0', id: 2, result: { ok: true } }))

    const store = new SvcPlusCredentialStore({ inMemoryOnly: true })
    const account = new SvcPlusAccountService(ctx, {}, { store, fetchFn: accountFetch })
    const connector = new BridgeConnectorService(ctx, {}, { fetchFn: bridgeFetch })

    const states: BridgeConnectionState[] = []
    connector.subscribe((s) => states.push(s))

    await account.login({ identifier: 'live@svc.plus', password: 'pw' })

    const connectedState = await connector.connect()
    expect(connectedState.status).toBe('connected')
    expect(connectedState.endpoint).toBe('https://bridge.svc.plus/acp/rpc')

    const res = await connector.call<{ ok: boolean }>('agent.run', { prompt: 'hello' })
    expect(res).toEqual({ ok: true })
    expect(bridgeFetch).toHaveBeenCalledTimes(2)
    expect(bridgeFetch.mock.calls[0]?.[0]).toBe('https://bridge.svc.plus/acp/rpc')
    expect(bridgeFetch.mock.calls[1]?.[0]).toBe('https://bridge.svc.plus/acp/rpc')

    // Ensure no secret ever appears in connector state or serialized objects.
    expect(JSON.stringify({ connector, states })).not.toContain(bridgeSecret)
    expect(JSON.stringify({ connector, states })).not.toContain(sessionSecret)

    // Sign-out must immediately clear managed bridge state and flip connector to disconnected.
    await account.signOut()
    expect(connector.status).toBe('disconnected')
    expect(connector.getState()).toEqual({
      status: 'disconnected',
      endpoint: null,
      lastConnectedAtMs: connectedState.lastConnectedAtMs,
      lastError: null,
    })

    // Subsequent RPC calls must be refused immediately without hitting network.
    await expect(connector.call('agent.run', { prompt: 'after-signout' })).rejects.toThrow(
      BridgeRpcError,
    )
    expect(bridgeFetch).toHaveBeenCalledTimes(2)

    await ctx.fiber.dispose()
  })
})
