import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { SvcPlusCredentialStore, type SvcPlusNativeKeychain } from '../src/credential-store.js'

const tempDirs: string[] = []

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('SvcPlusCredentialStore', () => {
  it('persists encrypted credentials on disk and never leaks tokens in JSON/Object serialization', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-svcplus-store-'))
    tempDirs.push(dir)

    const sessionToken = 'session_secret_value_111'
    const bridgeToken = 'bridge_secret_value_222'

    const store = new SvcPlusCredentialStore({ storageDir: dir })
    await store.saveSession({
      sessionToken,
      accountsBaseUrl: 'https://accounts.svc.plus',
      user: {
        userId: 'u1',
        email: 'dev@svc.plus',
        name: 'Dev User',
        role: 'member',
        mfaEnabled: true,
        totpEnabled: true,
        totpPending: false,
      },
    })
    await store.saveBridgeSync({
      bridgeToken,
      services: {
        bridgeServerUrl: 'https://bridge.svc.plus',
        aiDesktopUrl: 'https://ai-desktop.svc.plus',
        mausbotUrl: null,
      },
      syncedAtMs: 1_700_000_000_000,
    })

    // Ensure raw tokens cannot leak through JSON serialization or enumerable properties.
    const serialized = JSON.stringify(store)
    expect(serialized).not.toContain(sessionToken)
    expect(serialized).not.toContain(bridgeToken)
    expect(Object.keys(store)).toEqual([])

    // Ensure disk file is encrypted (plaintext secrets do not appear on disk).
    const onDisk = await readFile(join(dir, 'credentials.enc.json'), 'utf8')
    expect(onDisk).not.toContain(sessionToken)
    expect(onDisk).not.toContain(bridgeToken)

    // Reload in a fresh store instance.
    const reloaded = new SvcPlusCredentialStore({ storageDir: dir })
    await reloaded.load()
    expect(reloaded.getSessionToken()).toBe(sessionToken)
    expect(reloaded.getBridgeToken()).toBe(bridgeToken)
    expect(reloaded.getSyncedServices()?.bridgeServerUrl).toBe('https://bridge.svc.plus')

    await reloaded.clearAll()
    expect(reloaded.getSessionToken()).toBeNull()
    expect(reloaded.getBridgeToken()).toBeNull()
    expect(reloaded.getSyncedServices()).toBeNull()
  })

  it('supports optional native keychain callback without writing plaintext files', async () => {
    const keychainMap = new Map<string, string>()
    const nativeKeychain: SvcPlusNativeKeychain = {
      async getSecret(account) {
        return keychainMap.get(account) ?? null
      },
      async setSecret(account, value) {
        keychainMap.set(account, value)
      },
      async deleteSecret(account) {
        keychainMap.delete(account)
      },
    }

    const store = new SvcPlusCredentialStore({
      nativeKeychain,
      inMemoryOnly: true,
    })
    await store.saveSession({
      sessionToken: 'kc_session_123',
      accountsBaseUrl: 'https://accounts.svc.plus',
      user: {
        userId: 'u2',
        email: 'kc@svc.plus',
        name: 'KC User',
        role: 'owner',
        mfaEnabled: false,
        totpEnabled: false,
        totpPending: false,
      },
    })
    await store.saveBridgeSync({
      bridgeToken: 'kc_bridge_456',
      services: {
        bridgeServerUrl: 'https://bridge.svc.plus',
        aiDesktopUrl: null,
        mausbotUrl: 'https://mausbot.svc.plus',
      },
      syncedAtMs: 1_700_000_001_000,
    })

    const fresh = new SvcPlusCredentialStore({ nativeKeychain, inMemoryOnly: true })
    await fresh.load()
    expect(fresh.getSessionToken()).toBe('kc_session_123')
    expect(fresh.getBridgeToken()).toBe('kc_bridge_456')

    await fresh.clearAll()
    expect(keychainMap.size).toBe(0)
  })
})
