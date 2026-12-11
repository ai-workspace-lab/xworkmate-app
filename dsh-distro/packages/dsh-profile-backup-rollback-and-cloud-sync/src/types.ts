export type CloudSyncEdition = 'global' | 'cn'

export type CloudSyncProviderId = 'apple' | 'google' | 'microsoft' | 'svcplus'

export type SnapshotTrigger = 'manual' | 'pre-import' | 'pre-rollback' | 'auto'

export type ImportMode = 'merge' | 'mirror'

export type PluginSourceKind = 'builtin' | 'npm' | 'git' | 'unknown'

export interface SnapshotPluginEntry {
  readonly id?: string
  readonly name: string
  readonly version: string
  readonly source: PluginSourceKind
  readonly specifier: string
  readonly enabled: boolean
  readonly platforms?: readonly string[]
  readonly config?: Readonly<Record<string, unknown>>
}

export interface SnapshotFilesPayload {
  readonly packageJson?: Readonly<Record<string, unknown>>
  readonly pnpmLockYaml?: string
  readonly pnpmWorkspaceYaml?: string
  readonly compatibilityJson?: Readonly<Record<string, unknown>>
  readonly cordisPatchYml?: string
  readonly marketStateJson?: Readonly<Record<string, unknown>>
}

export interface XWorkmateProfileSnapshotV1 {
  readonly schemaVersion: 1
  readonly snapshotId: string
  readonly createdAt: string
  readonly trigger: SnapshotTrigger
  readonly label?: string
  readonly profileName: string
  readonly platform: string
  readonly arch: string
  readonly dshVersion?: string
  readonly edition: CloudSyncEdition
  readonly plugins: readonly SnapshotPluginEntry[]
  readonly files: SnapshotFilesPayload
  readonly checksumSha256: string
}

export interface SnapshotSummary {
  readonly snapshotId: string
  readonly createdAt: string
  readonly trigger: SnapshotTrigger
  readonly label?: string
  readonly profileName: string
  readonly platform: string
  readonly pluginCount: number
  readonly checksumSha256: string
  readonly isLkg: boolean
}

export interface SnapshotIndex {
  readonly version: 1
  readonly lkgSnapshotId: string | null
  readonly snapshots: readonly SnapshotSummary[]
}

export interface ImportDiffEntry {
  readonly name: string
  readonly currentVersion?: string
  readonly targetVersion?: string
  readonly source: PluginSourceKind
  readonly reason?: string
}

export interface ImportDiffReport {
  readonly mode: ImportMode
  readonly platform: string
  readonly added: readonly ImportDiffEntry[]
  readonly upgraded: readonly ImportDiffEntry[]
  readonly downgraded: readonly ImportDiffEntry[]
  readonly removed: readonly ImportDiffEntry[]
  readonly skippedIncompatible: readonly ImportDiffEntry[]
  readonly unchangedCount: number
}

export interface StagingDependencyCheck {
  readonly name: string
  readonly specifier: string
  readonly source: PluginSourceKind
  readonly ok: boolean
  readonly url?: string
  readonly statusCode?: number
  readonly error?: string
}

export interface StagingValidationReport {
  readonly ok: boolean
  readonly checkedCount: number
  readonly failures: readonly StagingDependencyCheck[]
  readonly checks: readonly StagingDependencyCheck[]
}

export interface ApplyImportResult {
  readonly applied: boolean
  readonly preImportSnapshotId: string
  readonly diff: ImportDiffReport
  readonly staging: StagingValidationReport | null
}

export interface RollbackResult {
  readonly rolledBackTo: string
  readonly preRollbackSnapshotId: string
  readonly restoredFiles: readonly string[]
  readonly checksumSha256: string
}

export interface CloudSyncProviderStatus {
  readonly id: CloudSyncProviderId
  readonly label: string
  readonly edition: CloudSyncEdition | 'both'
  readonly available: boolean
  readonly connected: boolean
  readonly accountLabel?: string
  readonly lastSyncAt?: string
  readonly phase: 'phase-2' | 'phase-3' | 'phase-4'
  readonly note: string
}

export interface CloudSyncProvider {
  readonly id: CloudSyncProviderId
  readonly label: string
  readonly supportedEditions: readonly CloudSyncEdition[]
  getStatus(edition: CloudSyncEdition): Promise<CloudSyncProviderStatus>
  pushSnapshot?(snapshot: XWorkmateProfileSnapshotV1): Promise<{
    readonly remoteId: string
    readonly syncedAt: string
  }>
  pullLatestSnapshot?(): Promise<XWorkmateProfileSnapshotV1 | null>
  listRemoteSnapshots?(): Promise<readonly SnapshotSummary[]>
}

export interface ProfileBackupStatus {
  readonly dshHome: string
  readonly snapshotsDir: string
  readonly profileDir: string
  readonly profileName: string
  readonly edition: CloudSyncEdition
  readonly maxAutoSnapshots: number
  readonly lkgSnapshotId: string | null
  readonly snapshotCount: number
  readonly currentPluginsCount: number
  readonly providers: readonly CloudSyncProviderStatus[]
}
