import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  INITIAL_BACKUP_STATUS,
  INITIAL_SNAPSHOT_INDEX,
  ProfileBackupPanel,
  apply,
  type ProfileBackupClientTransport,
} from '../src/client.js'
import type { ImportDiffReport, SnapshotIndex } from '../src/types.js'

const noopTransport: ProfileBackupClientTransport = {
  async getStatus() {
    return INITIAL_BACKUP_STATUS
  },
  async listSnapshots() {
    return INITIAL_SNAPSHOT_INDEX
  },
  async createSnapshot() {
    return {
      snapshotId: 'snap-new',
      createdAt: '2026-01-01T00:00:00.000Z',
      trigger: 'manual',
      profileName: 'default',
      platform: 'darwin',
      pluginCount: 1,
      checksumSha256: 'a'.repeat(64),
      isLkg: false,
    }
  },
  async rollback(snapshotId) {
    return {
      rolledBackTo: snapshotId,
      preRollbackSnapshotId: 'snap-pre',
      restoredFiles: ['package.json'],
      checksumSha256: 'a'.repeat(64),
    }
  },
  async markLkg() {
    return INITIAL_SNAPSHOT_INDEX
  },
  async deleteSnapshot() {
    return INITIAL_SNAPSHOT_INDEX
  },
  async previewImport() {
    return {
      mode: 'merge',
      platform: 'darwin',
      added: [],
      upgraded: [],
      downgraded: [],
      removed: [],
      skippedIncompatible: [],
      unchangedCount: 0,
    }
  },
  async applyImport() {
    return {
      applied: true,
      preImportSnapshotId: 'snap-pre-import',
      diff: {
        mode: 'merge',
        platform: 'darwin',
        added: [],
        upgraded: [],
        downgraded: [],
        removed: [],
        skippedIncompatible: [],
        unchangedCount: 0,
      },
      staging: null,
    }
  },
  exportJsonUrl: () => '/api/profile-backup/v1/export/json',
  exportZipUrl: () => '/api/profile-backup/v1/export/zip',
}

describe('ProfileBackupPanel & Settings Connector', () => {
  it('registers settings.connectors.option slot with id profile-backup-sync', () => {
    const registered: { readonly options: Record<string, unknown>; readonly Component: () => React.ReactElement }[] = []
    apply({
      slots: {
        inject: (_name: string, mount: () => () => void) => mount(),
        register: (options: Record<string, unknown>, Component: () => React.ReactElement) => {
          registered.push({ options, Component })
          return () => undefined
        },
      },
    } as unknown as Parameters<typeof apply>[0])

    expect(registered).toHaveLength(1)
    expect(registered[0]!.options).toMatchObject({
      name: 'settings.connectors.option',
      id: 'profile-backup-sync',
    })

    const Connector = registered[0]!.Component
    const html = renderToStaticMarkup(<Connector />)
    expect(html).toContain('Profile Backup &amp; Cloud Sync')
    expect(html).toContain('data-xw-profile-backup-connector')
  })

  it('renders snapshot timeline, export actions, 5-category diff, and Global/CN cloud providers', () => {
    const sampleIndex: SnapshotIndex = {
      version: 1,
      lkgSnapshotId: 'snap-1',
      snapshots: [
        {
          snapshotId: 'snap-1',
          createdAt: '2026-02-01T12:00:00.000Z',
          trigger: 'manual',
          label: 'Golden baseline',
          profileName: 'default',
          platform: 'darwin',
          pluginCount: 12,
          checksumSha256: 'deadbeef'.repeat(8),
          isLkg: true,
        },
      ],
    }

    const sampleDiff: ImportDiffReport = {
      mode: 'mirror',
      platform: 'darwin',
      added: [{ name: 'pkg-add', targetVersion: '1.0.0', source: 'npm' }],
      upgraded: [{ name: 'pkg-up', currentVersion: '1.0.0', targetVersion: '2.0.0', source: 'npm' }],
      downgraded: [{ name: 'pkg-down', currentVersion: '2.0.0', targetVersion: '1.5.0', source: 'npm' }],
      removed: [{ name: 'pkg-del', currentVersion: '0.9.0', source: 'npm' }],
      skippedIncompatible: [
        { name: 'pkg-win', targetVersion: '1.0.0', source: 'npm', reason: 'Requires win32' },
      ],
      unchangedCount: 5,
    }

    const html = renderToStaticMarkup(
      <ProfileBackupPanel
        transport={noopTransport}
        initialStatus={INITIAL_BACKUP_STATUS}
        initialIndex={sampleIndex}
        initialDiff={sampleDiff}
      />,
    )

    expect(html).toContain('snap-1')
    expect(html).toContain('[LKG]')
    expect(html).toContain('Export JSON')
    expect(html).toContain('Export ZIP')
    expect(html).toContain('pkg-add')
    expect(html).toContain('pkg-up')
    expect(html).toContain('pkg-down')
    expect(html).toContain('pkg-del')
    expect(html).toContain('pkg-win')
    expect(html).toContain('Apple iCloud Drive')
    expect(html).toContain('Google Drive AppData')
    expect(html).toContain('Microsoft OneDrive AppRoot')
    expect(html).toContain('accounts.svc.plus Cloud Sync')
  })
})
