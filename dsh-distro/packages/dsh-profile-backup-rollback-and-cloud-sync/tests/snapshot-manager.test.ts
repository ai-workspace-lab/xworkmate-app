import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  SnapshotManager,
  StagingValidationError,
  computeSnapshotChecksum,
  createZipArchive,
  type XWorkmateProfileSnapshotV1,
} from '../src/index.js'

const tempDirs: string[] = []

async function setupEnv(maxAutoSnapshots = 10) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-backup-test-'))
  tempDirs.push(root)
  const dshHome = join(root, 'dsh-home')
  const profileDir = join(dshHome, 'profiles', 'default')
  await mkdir(join(profileDir, 'node_modules'), { recursive: true })

  // External linked local workspace package to verify builtin normalization
  const externalPkgDir = join(root, 'local-plugins', 'builtin-a')
  await mkdir(externalPkgDir, { recursive: true })
  await writeFile(
    join(externalPkgDir, 'package.json'),
    JSON.stringify({ name: '@ai-workspace-lab/builtin-a', version: '1.2.0' }),
  )
  await mkdir(join(profileDir, 'node_modules', '@ai-workspace-lab'), { recursive: true })
  await symlink(externalPkgDir, join(profileDir, 'node_modules', '@ai-workspace-lab', 'builtin-a'), 'dir')

  // Normal npm package installed in node_modules
  await mkdir(join(profileDir, 'node_modules', 'dsh-better-sidebar'), { recursive: true })
  await writeFile(
    join(profileDir, 'node_modules', 'dsh-better-sidebar', 'package.json'),
    JSON.stringify({ name: 'dsh-better-sidebar', version: '0.33.0' }),
  )

  await writeFile(
    join(profileDir, 'package.json'),
    JSON.stringify(
      {
        name: 'test-profile',
        private: true,
        dependencies: {
          '@ai-workspace-lab/builtin-a': 'workspace:*',
          '@ai-workspace-lab/local-linked': `file:${externalPkgDir}`,
          'dsh-better-sidebar': '0.33.0',
          'dsh-deja': '0.25.2',
        },
      },
      null,
      2,
    ),
  )
  await writeFile(
    join(profileDir, 'cordis.patch.yml'),
    '- insert:\n    - id: sidebar\n      name: dsh-better-sidebar\n',
  )
  await writeFile(join(profileDir, 'compatibility.json'), JSON.stringify({ 'dsh-deja@0.25.2': ['0.2.2-rc.5'] }))
  await writeFile(join(profileDir, 'market-state.json'), JSON.stringify({ installed: ['dsh-deja'] }))

  // Forbidden files in profileDir must never be captured
  await writeFile(join(profileDir, '.credentials.yaml'), 'token: supersecret\n')
  await mkdir(join(profileDir, 'sessions'), { recursive: true })
  await writeFile(join(profileDir, 'sessions', 's1.json'), '{"secret":"123"}\n')

  const manager = new SnapshotManager({
    dshHome,
    profileName: 'default',
    maxAutoSnapshots,
  })
  return { root, dshHome, profileDir, externalPkgDir, manager }
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    await rm(dir, { recursive: true, force: true })
  }
})

describe('SnapshotManager', () => {
  it('normalizes builtin and local-linked plugins without leaking machine-local paths', async () => {
    const { externalPkgDir, manager } = await setupEnv()
    const summary = await manager.createSnapshot({ trigger: 'manual', label: 'Initial', markLkg: true })
    const snapshot = await manager.getSnapshot(summary.snapshotId)

    expect(JSON.stringify(snapshot)).not.toContain(externalPkgDir)
    expect(JSON.stringify(snapshot)).not.toContain('.credentials.yaml')
    expect(JSON.stringify(snapshot)).not.toContain('supersecret')

    const builtinA = snapshot.plugins.find((p) => p.name === '@ai-workspace-lab/builtin-a')
    expect(builtinA).toMatchObject({
      source: 'builtin',
      specifier: 'builtin:@ai-workspace-lab/builtin-a',
      version: '1.2.0',
    })

    const localLinked = snapshot.plugins.find((p) => p.name === '@ai-workspace-lab/local-linked')
    expect(localLinked).toMatchObject({
      source: 'builtin',
      specifier: 'builtin:@ai-workspace-lab/local-linked',
    })

    const sidebar = snapshot.plugins.find((p) => p.name === 'dsh-better-sidebar')
    expect(sidebar).toMatchObject({
      source: 'npm',
      specifier: '0.33.0',
      version: '0.33.0',
      id: 'sidebar',
    })
  })

  it('enforces LKG deletion lock and rolling auto-snapshot retention', async () => {
    const { manager } = await setupEnv(3)

    const manual = await manager.createSnapshot({ trigger: 'manual', label: 'Keep manual' })
    const autoLkg = await manager.createSnapshot({ trigger: 'auto', label: 'Keep LKG', markLkg: true })

    // Create 4 more auto snapshots (total auto non-LKG = 4, maxAutoSnapshots = 3)
    const extras: string[] = []
    for (let i = 0; i < 4; i++) {
      const s = await manager.createSnapshot({ trigger: 'auto', label: `Auto ${i}` })
      extras.push(s.snapshotId)
    }

    const index = await manager.listSnapshots()
    const ids = index.snapshots.map((s) => s.snapshotId)
    expect(ids).toContain(manual.snapshotId)
    expect(ids).toContain(autoLkg.snapshotId)
    // Oldest non-LKG auto snapshot (extras[0]) should have been pruned
    expect(ids).not.toContain(extras[0])
    expect(ids).toContain(extras[3])

    await expect(manager.deleteSnapshot(autoLkg.snapshotId)).rejects.toThrow(/Cannot delete active LKG/)

    await manager.deleteSnapshot(manual.snapshotId)
    const afterDelete = await manager.listSnapshots()
    expect(afterDelete.snapshots.map((s) => s.snapshotId)).not.toContain(manual.snapshotId)
  })

  it('round-trips offline .xworkmate-snapshot.zip and rejects tampered or secret archives', async () => {
    const { manager } = await setupEnv()
    const zipBuf = await manager.exportOfflineArchive()
    const parsed = manager.parseOfflineArchive(zipBuf)

    expect(parsed.schemaVersion).toBe(1)
    expect(parsed.plugins.length).toBeGreaterThanOrEqual(4)

    // Tampered manifest checksum inside zip must fail
    const badManifest: XWorkmateProfileSnapshotV1 = {
      ...parsed,
      checksumSha256: 'f'.repeat(64),
    }
    const tamperedZip = createZipArchive([
      { name: 'manifest.json', data: JSON.stringify(badManifest) },
    ])
    expect(() => manager.parseOfflineArchive(tamperedZip)).toThrow(/checksum mismatch/i)

    // Forbidden .credentials.yaml inside zip must fail
    const evilZip = createZipArchive([
      { name: 'manifest.json', data: JSON.stringify(parsed) },
      { name: '.credentials.yaml', data: 'token: abc' },
    ])
    expect(() => manager.parseOfflineArchive(evilZip)).toThrow(/forbidden path/i)
  })

  it('computes 5-category import diff for merge, mirror, and OS incompatibility', async () => {
    const { manager } = await setupEnv()
    const incoming: XWorkmateProfileSnapshotV1 = {
      schemaVersion: 1,
      snapshotId: 'snap-incoming',
      createdAt: '2026-02-01T00:00:00.000Z',
      trigger: 'manual',
      profileName: 'remote',
      platform: 'darwin',
      arch: 'arm64',
      edition: 'global',
      plugins: [
        // unchanged
        {
          name: '@ai-workspace-lab/builtin-a',
          version: '1.2.0',
          source: 'builtin',
          specifier: 'builtin:@ai-workspace-lab/builtin-a',
          enabled: true,
        },
        // upgraded (0.33.0 -> 0.35.0)
        {
          name: 'dsh-better-sidebar',
          version: '0.35.0',
          source: 'npm',
          specifier: '0.35.0',
          enabled: true,
        },
        // downgraded (0.25.2 -> 0.24.0)
        {
          name: 'dsh-deja',
          version: '0.24.0',
          source: 'npm',
          specifier: '0.24.0',
          enabled: true,
        },
        // added
        {
          name: 'dsh-chat-import',
          version: '0.26.9',
          source: 'npm',
          specifier: '0.26.9',
          enabled: true,
        },
        // skippedIncompatible on linux
        {
          name: '@deepseek-ai/dsh-cua-bundle',
          version: '0.2.2-rc.5',
          source: 'npm',
          specifier: '0.2.2-rc.5',
          enabled: true,
          platforms: ['darwin'],
        },
      ],
      files: {},
      checksumSha256: '',
    }
    const signed: XWorkmateProfileSnapshotV1 = {
      ...incoming,
      checksumSha256: computeSnapshotChecksum(incoming),
    }

    const mergeDiff = await manager.previewImport(signed, { mode: 'merge', platform: 'linux' })
    expect(mergeDiff.added.map((d) => d.name)).toEqual(['dsh-chat-import'])
    expect(mergeDiff.upgraded.map((d) => d.name)).toEqual(['dsh-better-sidebar'])
    expect(mergeDiff.downgraded.map((d) => d.name)).toEqual(['dsh-deja'])
    expect(mergeDiff.removed).toEqual([])
    expect(mergeDiff.skippedIncompatible.map((d) => d.name)).toEqual(['@deepseek-ai/dsh-cua-bundle'])
    expect(mergeDiff.unchangedCount).toBe(1)

    const mirrorDiff = await manager.previewImport(signed, { mode: 'mirror', platform: 'linux' })
    expect(mirrorDiff.removed.map((d) => d.name)).toEqual(['@ai-workspace-lab/local-linked'])
  })

  it('rejects 404 ghost dependencies in staging before modifying live profile', async () => {
    const { profileDir, manager } = await setupEnv()
    const beforePkg = await readFile(join(profileDir, 'package.json'), 'utf8')

    const ghostBase: XWorkmateProfileSnapshotV1 = {
      schemaVersion: 1,
      snapshotId: 'snap-ghost',
      createdAt: '2026-02-01T00:00:00.000Z',
      trigger: 'manual',
      profileName: 'remote',
      platform: 'darwin',
      arch: 'arm64',
      edition: 'global',
      plugins: [
        {
          name: '@ai-workspace-lab/builtin-a',
          version: '1.2.0',
          source: 'builtin',
          specifier: 'builtin:@ai-workspace-lab/builtin-a',
          enabled: true,
        },
        {
          name: 'nonexistent-ghost-plugin',
          version: '9.9.9',
          source: 'npm',
          specifier: '9.9.9',
          enabled: true,
        },
        {
          name: 'ghost-git-plugin',
          version: '1.0.0',
          source: 'git',
          specifier: 'github:ai-workspace-lab/does-not-exist',
          enabled: true,
        },
      ],
      files: {},
      checksumSha256: '',
    }
    const ghostSnapshot: XWorkmateProfileSnapshotV1 = {
      ...ghostBase,
      checksumSha256: computeSnapshotChecksum(ghostBase),
    }

    const fetchFn = vi.fn<typeof fetch>().mockImplementation(async (url) => {
      const s = String(url)
      if (s.includes('nonexistent-ghost-plugin') || s.includes('does-not-exist')) {
        return new Response('Not Found', { status: 404 })
      }
      return new Response('{}', { status: 200 })
    })

    await expect(
      manager.applyImport(ghostSnapshot, { mode: 'merge', platform: 'darwin', fetchFn }),
    ).rejects.toThrow(StagingValidationError)

    // Live profile and snapshot index must remain completely untouched
    const afterPkg = await readFile(join(profileDir, 'package.json'), 'utf8')
    expect(afterPkg).toBe(beforePkg)
    const index = await manager.listSnapshots()
    expect(index.snapshots).toHaveLength(0)
  })

  it('creates pre-import & pre-rollback snapshots and restores exact state on rollback', async () => {
    const { profileDir, manager } = await setupEnv()
    const initialSnap = await manager.createSnapshot({
      trigger: 'manual',
      label: 'Baseline',
      markLkg: true,
    })

    const incomingBase: XWorkmateProfileSnapshotV1 = {
      schemaVersion: 1,
      snapshotId: 'snap-upgrade',
      createdAt: '2026-02-02T00:00:00.000Z',
      trigger: 'manual',
      profileName: 'default',
      platform: 'darwin',
      arch: 'arm64',
      edition: 'global',
      plugins: [
        {
          name: '@ai-workspace-lab/builtin-a',
          version: '1.2.0',
          source: 'builtin',
          specifier: 'builtin:@ai-workspace-lab/builtin-a',
          enabled: true,
        },
        {
          name: 'dsh-better-sidebar',
          version: '0.34.0',
          source: 'npm',
          specifier: '0.34.0',
          enabled: true,
        },
        {
          name: 'dsh-chat-import',
          version: '0.26.9',
          source: 'npm',
          specifier: '0.26.9',
          enabled: true,
        },
      ],
      files: {
        pnpmLockYaml: 'lockfileVersion: 9.0\n',
        compatibilityJson: { 'dsh-chat-import@0.26.9': ['0.2.2-rc.5'] },
      },
      checksumSha256: '',
    }
    const incoming: XWorkmateProfileSnapshotV1 = {
      ...incomingBase,
      checksumSha256: computeSnapshotChecksum(incomingBase),
    }

    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 200 }))
    const applyResult = await manager.applyImport(incoming, {
      mode: 'mirror',
      platform: 'darwin',
      fetchFn,
    })
    expect(applyResult.applied).toBe(true)

    const upgradedPkg = JSON.parse(await readFile(join(profileDir, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>
    }
    expect(upgradedPkg.dependencies['dsh-better-sidebar']).toBe('0.34.0')
    expect(upgradedPkg.dependencies['dsh-chat-import']).toBe('0.26.9')
    expect(upgradedPkg.dependencies['dsh-deja']).toBeUndefined()
    expect(existsSync(join(profileDir, 'pnpm-lock.yaml'))).toBe(true)

    // Roll back to initialSnap
    const rollback = await manager.rollbackToSnapshot(initialSnap.snapshotId)
    expect(rollback.rolledBackTo).toBe(initialSnap.snapshotId)

    const restoredPkg = JSON.parse(await readFile(join(profileDir, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>
    }
    expect(restoredPkg.dependencies['dsh-better-sidebar']).toBe('0.33.0')
    expect(restoredPkg.dependencies['dsh-deja']).toBe('0.25.2')
    expect(restoredPkg.dependencies['dsh-chat-import']).toBeUndefined()
    expect(existsSync(join(profileDir, 'pnpm-lock.yaml'))).toBe(false)

    const index = await manager.listSnapshots()
    expect(index.snapshots.some((s) => s.trigger === 'pre-import')).toBe(true)
    expect(index.snapshots.some((s) => s.trigger === 'pre-rollback')).toBe(true)
  })
})
