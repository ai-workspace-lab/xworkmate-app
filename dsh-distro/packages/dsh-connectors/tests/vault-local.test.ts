import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import type { Context } from '@deepseek-ai/cordis'

import { importLocalVaultToken } from '../src/vault-local.ts'

test('importLocalVaultToken reads ~/.vault-token, verifies lookup-self over HTTPS, and stores in DSH credentials without leaking', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'dsh-vault-token-'))
  const tokenFilePath = path.join(dir, '.vault-token')
  const fakeSecret = 'hvs.CAESIJ_fake_local_vault_token_value'
  await writeFile(tokenFilePath, `${fakeSecret}\n`, { mode: 0o600 })

  const store = new Map<string, unknown>()
  const ctx = {
    get: (name: string) => name === 'credentials'
      ? {
          async modifyRecord(k: string, mutate: (c: unknown) => Promise<unknown>) {
            const next = await mutate(store.get(k))
            if (next !== undefined) store.set(k, next)
            return store.get(k)
          },
        }
      : undefined,
  } as unknown as Context

  const calls: Array<{ url: string; headers: Record<string, string> }> = []
  const mockFetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const hdrs = Object.fromEntries(new Headers(init?.headers).entries())
    calls.push({ url: String(url), headers: hdrs })
    if (String(url) === 'https://vault.svc.plus/v1/auth/token/lookup-self') {
      assert.equal(hdrs['x-vault-token'], fakeSecret)
      assert.equal(hdrs['x-vault-namespace'], 'admin/prod')
      return new Response(JSON.stringify({
        data: { display_name: 'root', policies: ['root'] },
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    return new Response(JSON.stringify({ errors: ['permission denied'] }), { status: 403 })
  }) as typeof fetch

  try {
    const result = await importLocalVaultToken(ctx, {
      baseUrl: 'https://vault.svc.plus/',
      namespace: 'admin/prod',
      tokenFilePath,
      fetchFn: mockFetch,
    })

    assert.equal(result.accountLabel, 'root')
    assert.equal(result.source, 'vault-token-file')
    assert.equal(result.baseUrl, 'https://vault.svc.plus')
    assert.equal(JSON.stringify(result).includes(fakeSecret), false)
    assert.equal(calls.length, 1)
    assert.deepEqual(store.get('connectors/vault-server'), {
      kind: 'api-key',
      key: fakeSecret,
    })

    // Reject insecure non-loopback HTTP URL
    await assert.rejects(
      () => importLocalVaultToken(ctx, {
        baseUrl: 'http://vault.svc.plus',
        tokenFilePath,
        fetchFn: mockFetch,
      }),
      /HTTPS/i,
    )

    // Redact secret if verification returns an error containing token text
    const badFetch = (async () => {
      throw new Error(`connect failed using ${fakeSecret}`)
    }) as unknown as typeof fetch
    await assert.rejects(
      () => importLocalVaultToken(ctx, {
        baseUrl: 'https://vault.svc.plus',
        tokenFilePath,
        fetchFn: badFetch,
      }),
      (err: Error) => !err.message.includes(fakeSecret),
    )
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
