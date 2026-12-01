import { describe, expect, it, vi } from 'vitest'
import {
  AccountsSvcPlusClient,
  AccountsSvcPlusError,
  ServiceUrlValidationError,
  validateServiceUrl,
} from '../src/index.js'

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('validateServiceUrl', () => {
  it('accepts https remote URLs and trims trailing slashes', () => {
    expect(validateServiceUrl('https://accounts.svc.plus/')).toBe('https://accounts.svc.plus')
    expect(validateServiceUrl('https://bridge.svc.plus/tenant/')).toBe('https://bridge.svc.plus/tenant')
  })

  it('allows loopback http only with explicit port on 127.0.0.1 or localhost', () => {
    expect(validateServiceUrl('http://127.0.0.1:8080/')).toBe('http://127.0.0.1:8080')
    expect(validateServiceUrl('http://localhost:3080')).toBe('http://localhost:3080')
    expect(validateServiceUrl('http://localhost:80')).toBe('http://localhost')
  })

  it('rejects remote http URLs and loopback without port', () => {
    expect(() => validateServiceUrl('http://accounts.svc.plus')).toThrow(ServiceUrlValidationError)
    expect(() => validateServiceUrl('http://bridge.svc.plus:8443')).toThrow(ServiceUrlValidationError)
    expect(() => validateServiceUrl('http://192.168.1.20:8080')).toThrow(ServiceUrlValidationError)
    expect(() => validateServiceUrl('http://127.0.0.1')).toThrow(ServiceUrlValidationError)
    expect(() => validateServiceUrl('http://localhost')).toThrow(ServiceUrlValidationError)
    expect(() => validateServiceUrl('https://user:pass@accounts.svc.plus')).toThrow(ServiceUrlValidationError)
    expect(() => validateServiceUrl('https://accounts.svc.plus?foo=bar')).toThrow(ServiceUrlValidationError)
    expect(() => validateServiceUrl('ftp://accounts.svc.plus')).toThrow(ServiceUrlValidationError)
  })
})

describe('AccountsSvcPlusClient', () => {
  it('enforces HTTPS when constructing client', () => {
    expect(() => new AccountsSvcPlusClient({ baseUrl: 'http://accounts.svc.plus' })).toThrow(
      ServiceUrlValidationError,
    )
    const client = new AccountsSvcPlusClient({
      baseUrl: 'http://127.0.0.1:9000/',
      fetchFn: vi.fn(),
    })
    expect(client.baseUrl).toBe('http://127.0.0.1:9000')
  })

  it('handles login -> TOTP MFA challenge -> verifyMfa -> loadSession -> syncProfile', async () => {
    const fetchFn = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        mockJsonResponse({
          mfaRequired: true,
          mfaToken: 'mfa_ticket_secret_123',
          methods: ['totp'],
        }),
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          token: 'sess_token_secret_456',
          expiresAt: '2027-01-01T00:00:00.000Z',
          user: {
            id: 'user-42',
            email: 'alice@svc.plus',
            name: 'Alice',
            role: 'admin',
            mfaEnabled: true,
            mfa: { totpEnabled: true, totpPending: false },
          },
        }),
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          user: {
            id: 'user-42',
            email: 'alice@svc.plus',
            name: 'Alice',
            role: 'admin',
            mfa: { totpEnabled: true, totpPending: false },
          },
        }),
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          bridgeServerUrl: 'https://bridge.svc.plus/',
          bridgeCredential: { token: 'bridge_auth_secret_789' },
          aiDesktopUrl: 'https://ai-desktop.svc.plus/',
          mausbotUrl: 'https://mausbot.svc.plus/',
        }),
      )

    const client = new AccountsSvcPlusClient({ fetchFn })

    const loginRes = await client.login({
      identifier: 'alice@svc.plus',
      password: 'super-secret-password',
    })
    expect(loginRes).toEqual({
      status: 'mfa_required',
      mfaToken: 'mfa_ticket_secret_123',
      methods: ['totp'],
    })

    const mfaRes = await client.verifyMfa({
      mfaToken: 'mfa_ticket_secret_123',
      code: '654321',
    })
    expect(mfaRes.status).toBe('authenticated')
    expect(mfaRes.token).toBe('sess_token_secret_456')
    expect(mfaRes.user.email).toBe('alice@svc.plus')
    expect(mfaRes.user.totpEnabled).toBe(true)

    const sessionRes = await client.loadSession(mfaRes.token)
    expect(sessionRes.user.userId).toBe('user-42')

    const syncRes = await client.syncProfile(mfaRes.token)
    expect(syncRes.bridgeServerUrl).toBe('https://bridge.svc.plus')
    expect(syncRes.bridgeToken).toBe('bridge_auth_secret_789')
    expect(syncRes.aiDesktopUrl).toBe('https://ai-desktop.svc.plus')
    expect(syncRes.mausbotUrl).toBe('https://mausbot.svc.plus')

    expect(fetchFn).toHaveBeenCalledTimes(4)
    expect(fetchFn.mock.calls[0]?.[0]).toBe('https://accounts.svc.plus/api/auth/login')
    expect(fetchFn.mock.calls[1]?.[0]).toBe('https://accounts.svc.plus/api/auth/mfa/verify')
    expect(JSON.parse(String(fetchFn.mock.calls[1]?.[1]?.body))).toEqual({
      mfaToken: 'mfa_ticket_secret_123',
      method: 'totp',
      totpCode: '654321',
      code: '654321',
    })
    expect(fetchFn.mock.calls[2]?.[0]).toBe('https://accounts.svc.plus/api/auth/session')
    expect(fetchFn.mock.calls[3]?.[0]).toBe('https://accounts.svc.plus/api/auth/xworkmate/profile/sync')
    expect(fetchFn.mock.calls[3]?.[1]?.method).toBe('POST')
  })

  it('extracts legacy BRIDGE_AUTH_TOKEN / BRIDGE_SERVER_URL keys and rejects remote HTTP endpoints', async () => {
    const fetchFn = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        mockJsonResponse({
          BRIDGE_SERVER_URL: 'https://bridge.svc.plus',
          BRIDGE_AUTH_TOKEN: 'legacy_bridge_token_abc',
        }),
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          bridgeServerUrl: 'http://bridge.svc.plus',
          BRIDGE_AUTH_TOKEN: 'legacy_bridge_token_abc',
        }),
      )

    const client = new AccountsSvcPlusClient({ fetchFn })
    const synced = await client.syncProfile('sess_token_1')
    expect(synced.bridgeServerUrl).toBe('https://bridge.svc.plus')
    expect(synced.bridgeToken).toBe('legacy_bridge_token_abc')

    await expect(client.syncProfile('sess_token_1')).rejects.toThrow(ServiceUrlValidationError)
  })

  it('redacts known secrets from AccountsSvcPlusError messages', async () => {
    const secret = 'tok_super_secret_999'
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(
      mockJsonResponse({ message: `Rejected Bearer ${secret} token` }, 401),
    )

    const client = new AccountsSvcPlusClient({ fetchFn })
    let captured: unknown
    try {
      await client.loadSession(secret)
    } catch (error) {
      captured = error
    }

    expect(captured).toBeInstanceOf(AccountsSvcPlusError)
    const err = captured as AccountsSvcPlusError
    expect(err.statusCode).toBe(401)
    expect(err.message).not.toContain(secret)
    expect(JSON.stringify(err)).not.toContain(secret)
  })
})
