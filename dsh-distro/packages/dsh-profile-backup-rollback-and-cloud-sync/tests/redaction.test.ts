import { describe, expect, it } from 'vitest'
import {
  REDACTED_VALUE,
  SnapshotSecretGateError,
  assertNoSecretsInSnapshot,
  isForbiddenSnapshotPath,
  redactSecretsInText,
  redactSnapshot,
  type XWorkmateProfileSnapshotV1,
} from '../src/index.js'

function baseSnapshot(overrides: Partial<XWorkmateProfileSnapshotV1> = {}): XWorkmateProfileSnapshotV1 {
  return {
    schemaVersion: 1,
    snapshotId: 'snap-test-1',
    createdAt: '2026-01-01T00:00:00.000Z',
    trigger: 'manual',
    profileName: 'default',
    platform: 'darwin',
    arch: 'arm64',
    edition: 'global',
    plugins: [
      {
        name: 'dsh-better-sidebar',
        version: '0.33.0',
        source: 'npm',
        specifier: '0.33.0',
        enabled: true,
      },
    ],
    files: {
      packageJson: { name: 'profile', private: true, dependencies: {} },
    },
    checksumSha256: '0'.repeat(64),
    ...overrides,
  }
}

describe('Zero-Secret Redaction Gate', () => {
  it('strips forbidden secret keys and redacts high-entropy patterns in snapshot', () => {
    const dirty = baseSnapshot({
      plugins: [
        {
          name: 'custom-plugin',
          version: '1.0.0',
          source: 'npm',
          specifier: '1.0.0',
          enabled: true,
          config: {
            endpoint: 'https://example.com',
            apiKey: 'sk-proj-1234567890abcdef',
            token: 'ghp_1234567890abcdef1234',
            secret: 'super-secret-value',
            password: 'my-password',
            authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
            cookie: 'session=xyz',
            privateKey: '-----BEGIN PRIVATE KEY-----',
            nested: {
              googleKey: 'AIzaSyDummyKeyValue1234567890',
              slackBot: 'xoxb-1234567890-abcdef',
            },
          },
        },
      ],
      files: {
        cordisPatchYml: [
          '- id: custom',
          '  config:',
          '    apiKey: "sk-1234567890abcdef"',
          '    endpoint: "https://api.example.com"',
        ].join('\n'),
      },
    })

    const clean = redactSnapshot(dirty)
    expect(() => assertNoSecretsInSnapshot(clean)).not.toThrow()

    const cfg = clean.plugins[0]!.config as Record<string, unknown>
    expect(cfg.endpoint).toBe('https://example.com')
    expect(cfg).not.toHaveProperty('apiKey')
    expect(cfg).not.toHaveProperty('token')
    expect(cfg).not.toHaveProperty('secret')
    expect(cfg).not.toHaveProperty('password')
    expect(cfg).not.toHaveProperty('authorization')
    expect(cfg).not.toHaveProperty('cookie')
    expect(cfg).not.toHaveProperty('privateKey')

    const nested = cfg.nested as Record<string, unknown>
    expect(nested.googleKey).toBe(REDACTED_VALUE)
    expect(nested.slackBot).toBe(REDACTED_VALUE)
    expect(clean.files.cordisPatchYml).not.toContain('sk-1234567890abcdef')
  })

  it('throws SnapshotSecretGateError when unredacted secret key or pattern survives', () => {
    const withKey = baseSnapshot({
      plugins: [
        {
          name: 'leaky',
          version: '1.0.0',
          source: 'npm',
          specifier: '1.0.0',
          enabled: true,
          config: { apiKey: 'plain-text-key' },
        },
      ],
    })
    expect(() => assertNoSecretsInSnapshot(withKey)).toThrow(SnapshotSecretGateError)

    const withPattern = baseSnapshot({
      files: {
        cordisPatchYml: 'note: Bearer superSecretJwtToken12345',
      },
    })
    expect(() => assertNoSecretsInSnapshot(withPattern)).toThrow(SnapshotSecretGateError)

    const withForbiddenPath = baseSnapshot({
      files: {
        marketStateJson: { path: '/tmp/.credentials.yaml' },
      },
    })
    expect(() => assertNoSecretsInSnapshot(withForbiddenPath)).toThrow(SnapshotSecretGateError)
  })

  it('identifies forbidden credential, session, cookie, and node_modules paths', () => {
    expect(isForbiddenSnapshotPath('.credentials.yaml')).toBe(true)
    expect(isForbiddenSnapshotPath('profiles/default/.credentials.yml')).toBe(true)
    expect(isForbiddenSnapshotPath('sessions/abc.json')).toBe(true)
    expect(isForbiddenSnapshotPath('cookies/store.sqlite')).toBe(true)
    expect(isForbiddenSnapshotPath('node_modules/@ai-workspace-lab/pkg/index.js')).toBe(true)
    expect(isForbiddenSnapshotPath('package.json')).toBe(false)
    expect(isForbiddenSnapshotPath('cordis.patch.yml')).toBe(false)
  })

  it('redacts known secrets and patterns in error text', () => {
    const raw = 'Failed calling https://x with Bearer tok_abc123 and sk-abcdefghij1234'
    const redacted = redactSecretsInText(raw, ['tok_abc123'])
    expect(redacted).not.toContain('tok_abc123')
    expect(redacted).not.toContain('sk-abcdefghij1234')
    expect(redacted).toContain(REDACTED_VALUE)
  })
})
