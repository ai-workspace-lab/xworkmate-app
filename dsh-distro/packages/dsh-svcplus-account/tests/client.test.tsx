import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  apply,
  INITIAL_PUBLIC_STATE,
  SvcPlusAccountPanel,
  type SvcPlusAccountClientTransport,
} from '../src/client.js'
import type { SvcPlusAccountPublicState } from '../src/types.js'

const noopTransport: SvcPlusAccountClientTransport = {
  async getState() {
    return INITIAL_PUBLIC_STATE
  },
  async login() {
    return INITIAL_PUBLIC_STATE
  },
  async verifyMfa() {
    return INITIAL_PUBLIC_STATE
  },
  async cancelMfa() {
    return INITIAL_PUBLIC_STATE
  },
  async syncProfile() {
    return INITIAL_PUBLIC_STATE
  },
  async signOut() {
    return INITIAL_PUBLIC_STATE
  },
}

describe('SvcPlusAccountPanel', () => {
  it('contributes an Account connector and leaves the startup sign-in slot empty', () => {
    const slots = new Map<string, (props: { complete: () => void }) => React.ReactElement>()
    apply({
      slots: {
        inject: (_name: string, mount: () => () => void) => mount(),
        register: ({ name }: { name: string }, Component: (props: { complete: () => void }) => React.ReactElement) => {
          slots.set(name, Component)
          return () => undefined
        },
      },
    } as unknown as Parameters<typeof apply>[0])
    const Option = slots.get('settings.connectors.option')!
    const Onboarding = slots.get('settings.models.sign-in')!
    const props = { complete: () => undefined }
    expect(renderToStaticMarkup(<Option {...props} />)).toContain('accounts.svc.plus')
    const onboarding = renderToStaticMarkup(<Onboarding {...props} />)
    expect(onboarding).toBe('')
    expect(slots.has('settings.section')).toBe(false)
  })

  it('renders login form when signed out', () => {
    const html = renderToStaticMarkup(
      <SvcPlusAccountPanel transport={noopTransport} initialState={INITIAL_PUBLIC_STATE} />,
    )
    expect(html).toContain('svcplus-login-form')
    expect(html).toContain('https://accounts.svc.plus')
    expect(html).toContain('Disconnected')
  })

  it('renders TOTP MFA challenge step when mfaPending is true', () => {
    const mfaState: SvcPlusAccountPublicState = {
      ...INITIAL_PUBLIC_STATE,
      status: 'mfa-required',
      mfaPending: true,
    }
    const html = renderToStaticMarkup(
      <SvcPlusAccountPanel transport={noopTransport} initialState={mfaState} />,
    )
    expect(html).toContain('svcplus-mfa-form')
    expect(html).toContain('TOTP Verification Code')
  })

  it('renders signed-in profile & synced svc.plus services without any raw tokens', () => {
    const signedInState: SvcPlusAccountPublicState = {
      status: 'signed-in',
      accountsBaseUrl: 'https://accounts.svc.plus',
      user: {
        userId: 'u1',
        email: 'operator@svc.plus',
        name: 'Operator',
        role: 'admin',
        mfaEnabled: true,
        totpEnabled: true,
        totpPending: false,
      },
      mfaPending: false,
      syncStatus: 'ready',
      services: {
        bridgeServerUrl: 'https://bridge.svc.plus',
        aiDesktopUrl: 'https://ai-desktop.svc.plus',
        mausbotUrl: 'https://mausbot.svc.plus',
      },
      tokenConfigured: { session: true, bridge: true },
      lastSyncAtMs: 1_700_000_000_000,
      lastError: null,
    }
    const html = renderToStaticMarkup(
      <SvcPlusAccountPanel transport={noopTransport} initialState={signedInState} />,
    )
    expect(html).toContain('svcplus-signed-in-view')
    expect(html).toContain('operator@svc.plus')
    expect(html).toContain('https://bridge.svc.plus')
    expect(html).toContain('https://ai-desktop.svc.plus')
    expect(html).toContain('https://mausbot.svc.plus')
    expect(html).toContain('Bridge Ready')
    expect(html).toContain('BRIDGE_AUTH_TOKEN configured')
  })
})
