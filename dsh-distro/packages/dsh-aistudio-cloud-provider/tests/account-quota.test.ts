import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { AccountQuotaTracker } from '../src/account-quota.ts'
import { OllamaCloudAdapter } from '../src/adapter.ts'
import { resolveConfig } from '../src/config.ts'
import { PROVIDER } from '../src/provider-ids.ts'

test('AccountQuotaTracker enforces rpm, rpd, tpm, tpd, monthlyUsd and resets cleanly', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-aistudio-quota-'))
  try {
    const quotaPath = join(dir, 'account-quotas.json')
    const tracker = new AccountQuotaTracker(quotaPath)
    const t0 = Date.UTC(2026, 11, 6, 12, 0, 0)

    assert.equal(tracker.check('k1', { rpm: 2, rpd: 3, tpm: 100, monthlyUsd: 1 }, t0).allowed, true)
    tracker.recordStart('k1', t0)
    tracker.recordStart('k1', t0 + 1000)

    const rpmBlocked = tracker.check('k1', { rpm: 2 }, t0 + 2000)
    assert.equal(rpmBlocked.allowed, false)
    assert.equal(rpmBlocked.exceeded, 'rpm')

    // After 60s, rpm resets while rpd stays at 2
    const t1 = t0 + 61_000
    assert.equal(tracker.check('k1', { rpm: 2, rpd: 3 }, t1).allowed, true)
    tracker.recordStart('k1', t1)
    const rpdBlocked = tracker.check('k1', { rpm: 2, rpd: 3 }, t1 + 1000)
    assert.equal(rpdBlocked.allowed, false)
    assert.equal(rpdBlocked.exceeded, 'rpd')

    // Token and monthly USD caps
    tracker.recordUsage('k2', 500, 0.75, t0)
    assert.equal(tracker.check('k2', { tpm: 400 }, t0).exceeded, 'tpm')
    assert.equal(tracker.check('k2', { tpd: 400 }, t0).exceeded, 'tpd')
    assert.equal(tracker.check('k2', { monthlyUsd: 0.5 }, t0).exceeded, 'monthlyUsd')

    // Persistence round-trip
    await tracker.flush()
    const reloaded = new AccountQuotaTracker(quotaPath)
    assert.equal(reloaded.check('k1', { rpd: 3 }, t1 + 1000).exceeded, 'rpd')

    // Reset
    reloaded.reset('k1')
    assert.equal(reloaded.check('k1', { rpd: 3 }, t1 + 1000).allowed, true)
    await reloaded.flush()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('matrix routing rotates across accounts with different quotas and respects enabled/priority', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-aistudio-matrix-'))
  try {
    const usedKeys: string[] = []
    const config = resolveConfig({
      apiKeyEnv: 'GEMINI_API_KEY',
      stickySession: false,
      defaultAccountEnabled: true,
      defaultAccountPriority: 10,
      defaultAccountQuota: { rpd: 1 },
      accounts: [
        {
          label: 'backup-high-quota',
          apiKeyEnv: 'GEMINI_API_KEY_2',
          enabled: true,
          priority: 20,
          quota: { rpd: 2 },
        },
        {
          label: 'disabled-account',
          apiKeyEnv: 'GEMINI_API_KEY_3',
          enabled: false,
          priority: 1,
          quota: { rpd: 100 },
        },
      ],
    })

    const adapter = new OllamaCloudAdapter({
      config: () => config,
      resolveKey: async () => ({ key: 'AIza-default', source: 'env', label: 'default' }),
      resolveKeys: async () => [
        { key: 'AIza-default', source: 'env', label: 'default' },
        { key: 'AIza-backup', source: 'env', label: 'backup-high-quota' },
        { key: 'AIza-disabled', source: 'env', label: 'disabled-account' },
      ],
      cooldownPath: join(dir, 'cooldowns.json'),
      stickyPath: join(dir, 'sticky.json'),
      quotaPath: join(dir, 'account-quotas.json'),
      recordRequest: () => {},
      fetchImpl: (async (_url, init) => {
        const auth = (init?.headers as Record<string, string>)?.authorization ?? ''
        usedKeys.push(auth.replace('Bearer ', ''))
        const sse = [
          'data: {"choices":[{"delta":{"content":"ok"},"finish_reason":null}]}',
          '',
          'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}',
          '',
          'data: [DONE]',
          '',
        ].join('\n')
        return new Response(sse, {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        })
      }) as typeof fetch,
    })

    const runOnce = async () => {
      for await (const _chunk of adapter.stream({
        provider: PROVIDER,
        model: 'gemini-4-hydrogen',
        messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
      })) {
        // drain
      }
    }

    // 1st request: priority 10 -> default (rpd=1)
    await runOnce()
    // 2nd request: default is at rpd=1 -> rotates to backup-high-quota (rpd=2)
    await runOnce()
    // 3rd request: backup-high-quota still has 1 left -> backup-high-quota
    await runOnce()

    assert.deepEqual(usedKeys, ['AIza-default', 'AIza-backup', 'AIza-backup'])

    // 4th request: all enabled accounts exhausted -> RATE_LIMIT
    await assert.rejects(runOnce, (err: unknown) => {
      assert.equal((err as { code?: string }).code, 'RATE_LIMIT')
      return true
    })

    adapter.resetQuotas()
    await adapter.flushQuotas()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('accounts default to $10 monthlyUsd quota and allow per-account customization', () => {
  const defaults = resolveConfig({
    accounts: [
      { label: 'acc-default', apiKeyEnv: 'GEMINI_API_KEY_2' },
      { label: 'acc-custom', apiKeyEnv: 'GEMINI_API_KEY_3', quota: { monthlyUsd: 68 } },
      { label: 'acc-unlimited', apiKeyEnv: 'GEMINI_API_KEY_4', quota: { monthlyUsd: 0 } },
    ],
  })
  assert.deepEqual(defaults.defaultAccountQuota, { monthlyUsd: 10 })
  assert.deepEqual(defaults.accounts[0]?.quota, { monthlyUsd: 10 })
  assert.deepEqual(defaults.accounts[1]?.quota, { monthlyUsd: 68 })
  assert.deepEqual(defaults.accounts[2]?.quota, { monthlyUsd: 0 })
})
