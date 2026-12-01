import { Context } from '@deepseek-ai/cordis'
import { describe, expect, it, vi } from 'vitest'
import {
  SvcPlusAccountService,
  SvcPlusCredentialStore,
  type SvcPlusAccountPublicState,
} from '../src/index.js'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('SvcPlusAccountService', () => {
  it('completes MFA login, syncs managed bridge credentials without exposing tokens, and clears on signOut', async () => {
    const ctx = new Context()
    const sessionSecret = 'session_token_very_secret_abc'
    const bridgeSecret = 'bridge_auth_token_very_secret_xyz'
    const mfaSecret = 'mfa_ticket_very_secret_000'

    const fetchFn = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({ mfaRequired: true, mfaToken: mfaSecret }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          token: sessionSecret,
          user: { id: 'u1', email: 'eng@svc.plus', name: 'Engineer', role: 'admin', mfaEnabled: true },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          bridgeServerUrl: 'https://bridge.svc.plus',
          bridgeCredential: { token: bridgeSecret },
          aiDesktopUrl: 'https://ai-desktop.svc.plus',
          mausbotUrl: 'https://mausbot.svc.plus',
        }),
      )

    const store = new SvcPlusCredentialStore({ inMemoryOnly: true })
    const service = new SvcPlusAccountService(ctx, {}, { store, fetchFn })

    const observedStates: SvcPlusAccountPublicState[] = []
    service.subscribe((next) => observedStates.push(next))

    const signedOutEvents = vi.fn()
    ctx.on('svcplus-account/signed-out', signedOutEvents)

    const mfaState = await service.login({
      identifier: 'eng@svc.plus',
      password: 'password-secret',
    })
    expect(mfaState.status).toBe('mfa-required')
    expect(mfaState.mfaPending).toBe(true)
    expect(service.getManagedBridgeAuth()).toBeNull()

    const signedInState = await service.verifyMfa({ code: '123456' })
    expect(signedInState.status).toBe('signed-in')
    expect(signedInState.syncStatus).toBe('ready')
    expect(signedInState.tokenConfigured).toEqual({ session: true, bridge: true })
    expect(signedInState.services).toEqual({
      bridgeServerUrl: 'https://bridge.svc.plus',
      aiDesktopUrl: 'https://ai-desktop.svc.plus',
      mausbotUrl: 'https://mausbot.svc.plus',
    })

    // Host-only accessor returns the bridge credentials.
    expect(service.getManagedBridgeAuth()).toEqual({
      bridgeServerUrl: 'https://bridge.svc.plus',
      bridgeToken: bridgeSecret,
    })

    // Public state snapshots, profile, and JSON serialization never leak tokens.
    const dump = JSON.stringify({
      state: service.getState(),
      profile: service.getProfile(),
      service: service,
      observedStates,
    })
    expect(dump).not.toContain(sessionSecret)
    expect(dump).not.toContain(bridgeSecret)
    expect(dump).not.toContain(mfaSecret)

    // Sign-out immediately clears managed bridge state & notifies listeners.
    const afterSignOut = await service.signOut()
    expect(afterSignOut.status).toBe('signed-out')
    expect(afterSignOut.tokenConfigured).toEqual({ session: false, bridge: false })
    expect(afterSignOut.services).toEqual({
      bridgeServerUrl: null,
      aiDesktopUrl: null,
      mausbotUrl: null,
    })
    expect(service.getManagedBridgeAuth()).toBeNull()
    expect(signedOutEvents).toHaveBeenCalledTimes(1)

    await ctx.fiber.dispose()
  })

  it('refuses managed bridge auth when BRIDGE_AUTH_TOKEN is missing from sync response', async () => {
    const ctx = new Context()
    const fetchFn = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          token: 'sess_ok_1',
          user: { id: 'u1', email: 'eng@svc.plus', name: 'Engineer', role: 'member' },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          bridgeServerUrl: 'https://bridge.svc.plus',
          // bridgeCredential / BRIDGE_AUTH_TOKEN intentionally omitted
        }),
      )

    const store = new SvcPlusCredentialStore({ inMemoryOnly: true })
    const service = new SvcPlusAccountService(ctx, {}, { store, fetchFn })

    const state = await service.login({
      identifier: 'eng@svc.plus',
      password: 'pw',
    })

    expect(state.status).toBe('signed-in')
    expect(state.syncStatus).toBe('missing-bridge-token')
    expect(state.tokenConfigured).toEqual({ session: true, bridge: false })
    expect(service.getManagedBridgeAuth()).toBeNull()

    await ctx.fiber.dispose()
  })

  it('streams sanitized state changes via watch(signal)', async () => {
    const ctx = new Context()
    const fetchFn = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          token: 'sess_stream_secret',
          user: { id: 'u2', email: 'stream@svc.plus', name: 'Stream User', role: 'user' },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          bridgeServerUrl: 'https://bridge.svc.plus',
          BRIDGE_AUTH_TOKEN: 'bridge_stream_secret',
        }),
      )

    const store = new SvcPlusCredentialStore({ inMemoryOnly: true })
    const service = new SvcPlusAccountService(ctx, {}, { store, fetchFn })

    const abortController = new AbortController()
    const received: SvcPlusAccountPublicState[] = []
    const watchTask = (async () => {
      let sawSignedInReady = false
      for await (const frame of service.watch(abortController.signal)) {
        received.push(frame)
        if (frame.status === 'signed-in' && frame.syncStatus === 'ready') {
          sawSignedInReady = true
        } else if (sawSignedInReady && frame.status === 'signed-out') {
          abortController.abort()
        }
      }
    })()

    await service.login({ identifier: 'stream@svc.plus', password: 'pw' })
    await service.signOut()
    await watchTask

    expect(received[0]?.status).toBe('signed-out')
    expect(received.some((s) => s.syncStatus === 'ready')).toBe(true)
    expect(received.at(-1)?.status).toBe('signed-out')
    expect(JSON.stringify(received)).not.toContain('sess_stream_secret')
    expect(JSON.stringify(received)).not.toContain('bridge_stream_secret')

    await ctx.fiber.dispose()
  })
})
