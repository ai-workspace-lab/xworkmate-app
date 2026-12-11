import { createHash, randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import {
  lstat,
  mkdir,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import {
  assertNoSecretsInSnapshot,
  isForbiddenSnapshotPath,
  redactSecretsInText,
  redactSnapshot,
  redactSnapshotFiles,
} from './redaction.js'
import type {
  ApplyImportResult,
  CloudSyncEdition,
  ImportDiffEntry,
  ImportDiffReport,
  ImportMode,
  PluginSourceKind,
  RollbackResult,
  SnapshotFilesPayload,
  SnapshotIndex,
  SnapshotPluginEntry,
  SnapshotSummary,
  SnapshotTrigger,
  StagingDependencyCheck,
  StagingValidationReport,
  XWorkmateProfileSnapshotV1,
} from './types.js'
import { createZipArchive, readZipArchive } from './zip.js'

const TRACKED_FILE_MAP = [
  { key: 'packageJson', filename: 'package.json', json: true },
  { key: 'pnpmLockYaml', filename: 'pnpm-lock.yaml', json: false },
  { key: 'pnpmWorkspaceYaml', filename: 'pnpm-workspace.yaml', json: false },
  { key: 'compatibilityJson', filename: 'compatibility.json', json: true },
  { key: 'cordisPatchYml', filename: 'cordis.patch.yml', json: false },
  { key: 'marketStateJson', filename: 'market-state.json', json: true },
] as const

export class StagingValidationError extends Error {
  readonly report: StagingValidationReport

  constructor(report: StagingValidationReport) {
    const failedNames = report.failures.map((f) => `${f.name} (${f.statusCode ?? f.error ?? 'unreachable'})`).join(', ')
    super(`Staging dependency validation failed for ${report.failures.length} plugin(s): ${failedNames}`)
    this.name = 'StagingValidationError'
    this.report = report
  }
}

export interface SnapshotManagerOptions {
  readonly dshHome?: string
  readonly profileName?: string
  readonly profileDir?: string
  readonly snapshotsDir?: string
  readonly edition?: CloudSyncEdition
  readonly maxAutoSnapshots?: number
}

export interface CreateSnapshotInput {
  readonly trigger?: SnapshotTrigger
  readonly label?: string
  readonly markLkg?: boolean
}

export interface PreviewImportOptions {
  readonly mode: ImportMode
  readonly platform?: string
}

export interface ValidateStagingOptions {
  readonly fetchFn?: typeof fetch
  readonly platform?: string
  readonly npmRegistryBaseUrl?: string
}

export interface ApplyImportOptions {
  readonly mode: ImportMode
  readonly platform?: string
  readonly validateStaging?: boolean
  readonly fetchFn?: typeof fetch
  readonly npmRegistryBaseUrl?: string
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeValue(item))
  }
  if (value !== null && typeof value === 'object') {
    const sorted: Record<string, unknown> = {}
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b),
    )
    for (const [k, v] of entries) {
      if (v !== undefined) {
        sorted[k] = canonicalizeValue(v)
      }
    }
    return sorted
  }
  return value
}

export function computeSnapshotChecksum(
  snapshot: Omit<XWorkmateProfileSnapshotV1, 'checksumSha256'> & { checksumSha256?: string },
): string {
  const { checksumSha256: _ignored, ...rest } = snapshot
  const canonical = JSON.stringify(canonicalizeValue(rest))
  return createHash('sha256').update(canonical, 'utf8').digest('hex')
}

export function verifySnapshotChecksum(snapshot: XWorkmateProfileSnapshotV1): boolean {
  if (!snapshot.checksumSha256 || typeof snapshot.checksumSha256 !== 'string') {
    return false
  }
  const expected = computeSnapshotChecksum(snapshot)
  return expected === snapshot.checksumSha256
}

async function atomicWriteFile(filePath: string, content: string | Buffer): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`
  await writeFile(tmpPath, content)
  await rename(tmpPath, filePath)
}

function stripVersionRangePrefix(specifier: string): string {
  return specifier.trim().replace(/^[\^~>=<=\s]+/, '')
}

interface ParsedSemver {
  readonly major: number
  readonly minor: number
  readonly patch: number
  readonly prerelease: readonly (string | number)[]
}

function parseSemver(raw: string): ParsedSemver | null {
  const cleaned = stripVersionRangePrefix(raw)
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(cleaned)
  if (!match) return null
  const major = Number(match[1])
  const minor = Number(match[2])
  const patch = Number(match[3])
  const prerelease = match[4]
    ? match[4].split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part))
    : []
  return { major, minor, patch, prerelease }
}

/**
 * Returns -1 if a < b, 0 if a == b, 1 if a > b.
 */
export function compareVersions(a: string, b: string): number {
  if (a === b) return 0
  const sa = parseSemver(a)
  const sb = parseSemver(b)
  if (!sa || !sb) {
    return a.localeCompare(b)
  }
  if (sa.major !== sb.major) return sa.major < sb.major ? -1 : 1
  if (sa.minor !== sb.minor) return sa.minor < sb.minor ? -1 : 1
  if (sa.patch !== sb.patch) return sa.patch < sb.patch ? -1 : 1

  const aPre = sa.prerelease
  const bPre = sb.prerelease
  if (aPre.length === 0 && bPre.length === 0) return 0
  if (aPre.length === 0) return 1
  if (bPre.length === 0) return -1

  const len = Math.max(aPre.length, bPre.length)
  for (let i = 0; i < len; i++) {
    const pa = aPre[i]
    const pb = bPre[i]
    if (pa === undefined) return -1
    if (pb === undefined) return 1
    if (pa === pb) continue
    if (typeof pa === 'number' && typeof pb === 'number') {
      return pa < pb ? -1 : 1
    }
    if (typeof pa === 'number') return -1
    if (typeof pb === 'number') return 1
    return pa.localeCompare(pb)
  }
  return 0
}

function isPlatformCompatible(platforms: readonly string[] | undefined, targetPlatform: string): boolean {
  if (!platforms || platforms.length === 0) {
    return true
  }
  const negated = platforms.filter((p) => p.startsWith('!')).map((p) => p.slice(1))
  if (negated.includes(targetPlatform)) {
    return false
  }
  const allowed = platforms.filter((p) => !p.startsWith('!'))
  if (allowed.length === 0) {
    return true
  }
  return allowed.includes(targetPlatform)
}

function isLocalPathSpecifier(specifier: string): boolean {
  const s = specifier.trim()
  return (
    s.startsWith('workspace:')
    || s.startsWith('file:')
    || s.startsWith('link:')
    || s.startsWith('builtin:')
    || s.startsWith('/')
    || s.startsWith('./')
    || s.startsWith('../')
    || s.startsWith('~/')
  )
}

function isGitSpecifier(specifier: string): boolean {
  const s = specifier.trim().toLowerCase()
  return (
    s.startsWith('git+')
    || s.startsWith('github:')
    || s.startsWith('git://')
    || s.endsWith('.git')
    || s.includes('github.com/')
  )
}

function sanitizePackageJsonForSnapshot(
  pkg: Record<string, unknown>,
  builtinNames: ReadonlySet<string>,
): Record<string, unknown> {
  const clone: Record<string, unknown> = { ...pkg }
  const deps = clone.dependencies
  if (deps && typeof deps === 'object' && !Array.isArray(deps)) {
    const sanitizedDeps: Record<string, string> = {}
    for (const [depName, rawSpec] of Object.entries(deps as Record<string, unknown>)) {
      if (typeof rawSpec !== 'string') continue
      if (
        builtinNames.has(depName)
        || rawSpec.startsWith('file:')
        || rawSpec.startsWith('link:')
        || rawSpec.startsWith('/')
        || rawSpec.startsWith('./')
        || rawSpec.startsWith('../')
        || rawSpec.startsWith('~/')
      ) {
        sanitizedDeps[depName] = rawSpec.startsWith('workspace:') ? rawSpec : `builtin:${depName}`
      } else {
        sanitizedDeps[depName] = rawSpec
      }
    }
    clone.dependencies = sanitizedDeps
  }
  return clone
}

function extractCordisPatchPluginMeta(
  yamlText: string | undefined,
): Map<string, { readonly id?: string; readonly enabled: boolean }> {
  const map = new Map<string, { readonly id?: string; readonly enabled: boolean }>()
  if (!yamlText) return map

  const lines = yamlText.split(/\r?\n/)
  let currentId: string | undefined
  let currentName: string | undefined
  let currentDisabled = false

  const flush = () => {
    if (currentName) {
      map.set(currentName, {
        ...(currentId ? { id: currentId } : {}),
        enabled: !currentDisabled,
      })
    }
  }

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    if (trimmed.startsWith('- ')) {
      flush()
      currentId = undefined
      currentName = undefined
      currentDisabled = false
    }
    const idMatch = /^(?:-\s+)?id:\s*["']?([^"'\s#]+)["']?/.exec(trimmed)
    if (idMatch) {
      currentId = idMatch[1]
      continue
    }
    const nameMatch = /^(?:-\s+)?name:\s*["']?([^"'\s#]+)["']?/.exec(trimmed)
    if (nameMatch) {
      currentName = nameMatch[1]
      continue
    }
    const disabledMatch = /^disabled:\s*(true|false)/i.exec(trimmed)
    if (disabledMatch) {
      currentDisabled = disabledMatch[1]!.toLowerCase() === 'true'
    }
  }
  flush()
  return map
}

function encodeNpmPackagePath(name: string): string {
  if (name.startsWith('@')) {
    return `@${encodeURIComponent(name.slice(1))}`
  }
  return encodeURIComponent(name)
}

function buildStagingCheckUrl(
  plugin: SnapshotPluginEntry,
  npmRegistryBaseUrl: string,
): string | null {
  if (plugin.source === 'builtin') {
    return null
  }
  if (plugin.source === 'git') {
    const spec = plugin.specifier.trim()
    if (spec.startsWith('github:')) {
      const repoPath = spec.slice('github:'.length).replace(/#.*$/, '').replace(/\.git$/, '')
      return `https://github.com/${repoPath}`
    }
    if (spec.startsWith('git+https://') || spec.startsWith('git+http://')) {
      return spec.slice('git+'.length).replace(/#.*$/, '').replace(/\.git$/, '')
    }
    if (spec.startsWith('https://') || spec.startsWith('http://')) {
      return spec.replace(/#.*$/, '').replace(/\.git$/, '')
    }
    return null
  }

  const base = npmRegistryBaseUrl.replace(/\/+$/, '')
  const pkgPath = encodeNpmPackagePath(plugin.name)
  const spec = plugin.specifier.trim()
  // Exact semver version can query /<pkg>/<version>; ranges query /<pkg>
  if (/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(spec)) {
    return `${base}/${pkgPath}/${encodeURIComponent(spec)}`
  }
  return `${base}/${pkgPath}`
}

export class SnapshotManager {
  readonly dshHome: string
  readonly profileName: string
  readonly profileDir: string
  readonly snapshotsDir: string
  readonly edition: CloudSyncEdition
  readonly maxAutoSnapshots: number

  constructor(options: SnapshotManagerOptions = {}) {
    this.dshHome = options.dshHome?.trim()
      || process.env.DSH_HOME?.trim()
      || join(homedir(), '.dsh')
    this.profileName = options.profileName?.trim()
      || process.env.DSH_PROFILE?.trim()
      || 'default'
    this.profileDir = options.profileDir?.trim()
      || join(this.dshHome, 'profiles', this.profileName)
    this.snapshotsDir = options.snapshotsDir?.trim()
      || join(this.dshHome, 'snapshots')
    this.edition = options.edition ?? 'global'
    this.maxAutoSnapshots = Math.max(1, options.maxAutoSnapshots ?? 10)
  }

  get indexPath(): string {
    return join(this.snapshotsDir, 'index.json')
  }

  async #readIndex(): Promise<SnapshotIndex> {
    if (!existsSync(this.indexPath)) {
      return { version: 1, lkgSnapshotId: null, snapshots: [] }
    }
    const raw = await readFile(this.indexPath, 'utf8')
    const parsed = JSON.parse(raw) as Partial<SnapshotIndex>
    const lkgId = typeof parsed.lkgSnapshotId === 'string' ? parsed.lkgSnapshotId : null
    const snapshots = Array.isArray(parsed.snapshots)
      ? parsed.snapshots.map((item) => ({
          ...item,
          isLkg: item.snapshotId === lkgId,
        }))
      : []
    return {
      version: 1,
      lkgSnapshotId: lkgId,
      snapshots,
    }
  }

  async #writeIndex(index: SnapshotIndex): Promise<void> {
    await mkdir(this.snapshotsDir, { recursive: true })
    await atomicWriteFile(this.indexPath, `${JSON.stringify(index, null, 2)}\n`)
  }

  async #isRuntimeLinkedPackage(name: string): Promise<boolean> {
    const pkgDir = join(this.profileDir, 'node_modules', ...name.split('/'))
    if (!existsSync(pkgDir)) return false
    try {
      const stat = await lstat(pkgDir)
      if (!stat.isSymbolicLink()) return false
      const resolved = await realpath(pkgDir)
      const nodeModulesRoot = resolve(this.profileDir, 'node_modules')
      // pnpm store links live inside node_modules/.pnpm; anything outside node_modules is workspace/runtime linked
      return !resolved.startsWith(nodeModulesRoot)
    } catch {
      return false
    }
  }

  async #readInstalledPackageMeta(
    name: string,
  ): Promise<{ readonly version?: string; readonly platforms?: readonly string[] }> {
    const pkgJsonPath = join(this.profileDir, 'node_modules', ...name.split('/'), 'package.json')
    if (!existsSync(pkgJsonPath)) return {}
    try {
      const parsed = JSON.parse(await readFile(pkgJsonPath, 'utf8')) as {
        version?: unknown
        os?: unknown
      }
      const version = typeof parsed.version === 'string' ? parsed.version : undefined
      const platforms = Array.isArray(parsed.os)
        ? parsed.os.filter((item): item is string => typeof item === 'string')
        : undefined
      return {
        ...(version ? { version } : {}),
        ...(platforms && platforms.length > 0 ? { platforms } : {}),
      }
    } catch {
      return {}
    }
  }

  async #readLiveProfileFiles(): Promise<{
    readonly files: SnapshotFilesPayload
    readonly plugins: SnapshotPluginEntry[]
    readonly dshVersion?: string
  }> {
    const rawFiles: Record<string, unknown> = {}
    for (const entry of TRACKED_FILE_MAP) {
      const filePath = join(this.profileDir, entry.filename)
      if (!existsSync(filePath)) continue
      const content = await readFile(filePath, 'utf8')
      if (entry.json) {
        rawFiles[entry.key] = JSON.parse(content) as Record<string, unknown>
      } else {
        rawFiles[entry.key] = content
      }
    }

    const pkg = rawFiles.packageJson as Record<string, unknown> | undefined
    const patchMeta = extractCordisPatchPluginMeta(rawFiles.cordisPatchYml as string | undefined)
    const deps =
      pkg?.dependencies && typeof pkg.dependencies === 'object' && !Array.isArray(pkg.dependencies)
        ? (pkg.dependencies as Record<string, unknown>)
        : {}

    const plugins: SnapshotPluginEntry[] = []
    const builtinNames = new Set<string>()
    let dshVersion: string | undefined

    for (const [depName, rawSpec] of Object.entries(deps)) {
      if (typeof rawSpec !== 'string') continue
      if (depName === '@deepseek-ai/dsh') {
        dshVersion = stripVersionRangePrefix(rawSpec)
      }

      const runtimeLinked = await this.#isRuntimeLinkedPackage(depName)
      let source: PluginSourceKind
      let specifier: string

      if (isLocalPathSpecifier(rawSpec) || runtimeLinked) {
        source = 'builtin'
        specifier = `builtin:${depName}`
        builtinNames.add(depName)
      } else if (isGitSpecifier(rawSpec)) {
        source = 'git'
        specifier = rawSpec
      } else {
        source = 'npm'
        specifier = rawSpec
      }

      const installed = await this.#readInstalledPackageMeta(depName)
      const version =
        installed.version
        ?? (source === 'builtin' ? '0.0.0-builtin' : stripVersionRangePrefix(rawSpec) || '0.0.0')
      const patch = patchMeta.get(depName)

      plugins.push({
        ...(patch?.id ? { id: patch.id } : {}),
        name: depName,
        version,
        source,
        specifier,
        enabled: patch ? patch.enabled : true,
        ...(installed.platforms ? { platforms: installed.platforms } : {}),
      })
    }

    if (pkg) {
      rawFiles.packageJson = sanitizePackageJsonForSnapshot(pkg, builtinNames)
    }

    const files = redactSnapshotFiles(rawFiles as SnapshotFilesPayload)
    plugins.sort((a, b) => a.name.localeCompare(b.name))

    return {
      files,
      plugins,
      ...(dshVersion ? { dshVersion } : {}),
    }
  }

  async exportPluginsManifest(
    options: { readonly trigger?: SnapshotTrigger; readonly label?: string } = {},
  ): Promise<XWorkmateProfileSnapshotV1> {
    const { files, plugins, dshVersion } = await this.#readLiveProfileFiles()
    const createdAt = new Date().toISOString()
    const snapshotId = `snap-${Date.now()}-${randomBytes(4).toString('hex')}`

    const baseSnapshot: XWorkmateProfileSnapshotV1 = {
      schemaVersion: 1,
      snapshotId,
      createdAt,
      trigger: options.trigger ?? 'manual',
      ...(options.label ? { label: redactSecretsInText(options.label) } : {}),
      profileName: this.profileName,
      platform: process.platform,
      arch: process.arch,
      ...(dshVersion ? { dshVersion } : {}),
      edition: this.edition,
      plugins,
      files,
      checksumSha256: '',
    }

    const redacted = redactSnapshot(baseSnapshot)
    assertNoSecretsInSnapshot(redacted)
    const checksumSha256 = computeSnapshotChecksum(redacted)
    return {
      ...redacted,
      checksumSha256,
    }
  }

  async createSnapshot(input: CreateSnapshotInput = {}): Promise<SnapshotSummary> {
    const trigger = input.trigger ?? 'manual'
    const snapshot = await this.exportPluginsManifest({
      trigger,
      ...(input.label ? { label: input.label } : {}),
    })

    const snapDir = join(this.snapshotsDir, snapshot.snapshotId)
    await mkdir(snapDir, { recursive: true })
    await atomicWriteFile(
      join(snapDir, 'manifest.json'),
      `${JSON.stringify(snapshot, null, 2)}\n`,
    )

    for (const entry of TRACKED_FILE_MAP) {
      const value = snapshot.files[entry.key]
      if (value === undefined) continue
      const content = entry.json
        ? `${JSON.stringify(value, null, 2)}\n`
        : String(value)
      await atomicWriteFile(join(snapDir, entry.filename), content)
    }

    const index = await this.#readIndex()
    const markLkg = input.markLkg === true
    const nextLkgId = markLkg ? snapshot.snapshotId : index.lkgSnapshotId

    const summary: SnapshotSummary = {
      snapshotId: snapshot.snapshotId,
      createdAt: snapshot.createdAt,
      trigger: snapshot.trigger,
      ...(snapshot.label ? { label: snapshot.label } : {}),
      profileName: snapshot.profileName,
      platform: snapshot.platform,
      pluginCount: snapshot.plugins.length,
      checksumSha256: snapshot.checksumSha256,
      isLkg: nextLkgId === snapshot.snapshotId,
    }

    const updatedSnapshots = [
      summary,
      ...index.snapshots.map((item) => ({
        ...item,
        isLkg: item.snapshotId === nextLkgId,
      })),
    ]

    const pruned = await this.#pruneAutoSnapshots({
      version: 1,
      lkgSnapshotId: nextLkgId,
      snapshots: updatedSnapshots,
    })

    await this.#writeIndex(pruned)
    return summary
  }

  async #pruneAutoSnapshots(index: SnapshotIndex): Promise<SnapshotIndex> {
    let autoSeen = 0
    const keep: SnapshotSummary[] = []
    const toDelete: SnapshotSummary[] = []

    for (const item of index.snapshots) {
      const isProtected = item.trigger === 'manual' || item.snapshotId === index.lkgSnapshotId
      if (isProtected) {
        keep.push(item)
        continue
      }
      autoSeen += 1
      if (autoSeen <= this.maxAutoSnapshots) {
        keep.push(item)
      } else {
        toDelete.push(item)
      }
    }

    for (const removed of toDelete) {
      await rm(join(this.snapshotsDir, removed.snapshotId), { recursive: true, force: true })
    }

    return {
      version: 1,
      lkgSnapshotId: index.lkgSnapshotId,
      snapshots: keep,
    }
  }

  async listSnapshots(): Promise<SnapshotIndex> {
    return this.#readIndex()
  }

  async getSnapshot(snapshotId: string): Promise<XWorkmateProfileSnapshotV1> {
    if (!snapshotId || isForbiddenSnapshotPath(snapshotId) || snapshotId.includes('/') || snapshotId.includes('..')) {
      throw new Error(`Invalid snapshot ID "${snapshotId}"`)
    }
    const manifestPath = join(this.snapshotsDir, snapshotId, 'manifest.json')
    if (!existsSync(manifestPath)) {
      throw new Error(`Snapshot "${snapshotId}" not found`)
    }
    const parsed = JSON.parse(await readFile(manifestPath, 'utf8')) as XWorkmateProfileSnapshotV1
    if (parsed.schemaVersion !== 1) {
      throw new Error(`Unsupported snapshot schemaVersion: ${String(parsed.schemaVersion)}`)
    }
    if (!verifySnapshotChecksum(parsed)) {
      throw new Error(`Snapshot "${snapshotId}" checksum verification failed`)
    }
    assertNoSecretsInSnapshot(parsed)
    return parsed
  }

  async markLkg(snapshotId: string): Promise<SnapshotIndex> {
    await this.getSnapshot(snapshotId)
    const index = await this.#readIndex()
    const next: SnapshotIndex = {
      version: 1,
      lkgSnapshotId: snapshotId,
      snapshots: index.snapshots.map((item) => ({
        ...item,
        isLkg: item.snapshotId === snapshotId,
      })),
    }
    await this.#writeIndex(next)
    return next
  }

  async deleteSnapshot(snapshotId: string): Promise<SnapshotIndex> {
    const index = await this.#readIndex()
    if (index.lkgSnapshotId === snapshotId) {
      throw new Error(`Cannot delete active LKG snapshot "${snapshotId}"`)
    }
    const exists = index.snapshots.some((item) => item.snapshotId === snapshotId)
    if (!exists) {
      throw new Error(`Snapshot "${snapshotId}" not found`)
    }
    await rm(join(this.snapshotsDir, snapshotId), { recursive: true, force: true })
    const next: SnapshotIndex = {
      version: 1,
      lkgSnapshotId: index.lkgSnapshotId,
      snapshots: index.snapshots.filter((item) => item.snapshotId !== snapshotId),
    }
    await this.#writeIndex(next)
    return next
  }

  async exportOfflineArchive(snapshotId?: string): Promise<Buffer> {
    const snapshot = snapshotId
      ? await this.getSnapshot(snapshotId)
      : await this.exportPluginsManifest()

    assertNoSecretsInSnapshot(snapshot)

    const entries: { readonly name: string; readonly data: string }[] = [
      {
        name: 'manifest.json',
        data: `${JSON.stringify(snapshot, null, 2)}\n`,
      },
    ]

    for (const item of TRACKED_FILE_MAP) {
      const value = snapshot.files[item.key]
      if (value === undefined) continue
      if (isForbiddenSnapshotPath(item.filename)) continue
      entries.push({
        name: item.filename,
        data: item.json ? `${JSON.stringify(value, null, 2)}\n` : String(value),
      })
    }

    return createZipArchive(entries, new Date(snapshot.createdAt))
  }

  parseOfflineArchive(archiveBuffer: Buffer): XWorkmateProfileSnapshotV1 {
    const entries = readZipArchive(archiveBuffer)
    for (const entry of entries) {
      if (isForbiddenSnapshotPath(entry.name)) {
        throw new Error(`Archive rejected: forbidden path "${entry.name}"`)
      }
    }
    const manifestEntry = entries.find((entry) => entry.name === 'manifest.json')
    if (!manifestEntry) {
      throw new Error('Invalid offline snapshot archive: missing manifest.json')
    }
    const parsed = JSON.parse(manifestEntry.data.toString('utf8')) as XWorkmateProfileSnapshotV1
    if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.plugins)) {
      throw new Error('Invalid offline snapshot archive: invalid manifest schema')
    }
    if (!verifySnapshotChecksum(parsed)) {
      throw new Error('Offline snapshot archive rejected: SHA-256 checksum mismatch')
    }
    assertNoSecretsInSnapshot(parsed)
    return parsed
  }

  async previewImport(
    snapshot: XWorkmateProfileSnapshotV1,
    options: PreviewImportOptions,
  ): Promise<ImportDiffReport> {
    if (!snapshot || snapshot.schemaVersion !== 1 || !Array.isArray(snapshot.plugins)) {
      throw new Error('Invalid snapshot payload: expected schemaVersion 1')
    }
    assertNoSecretsInSnapshot(snapshot)

    const targetPlatform = options.platform ?? process.platform
    const current = await this.#readLiveProfileFiles()
    const currentMap = new Map<string, SnapshotPluginEntry>()
    for (const plugin of current.plugins) {
      currentMap.set(plugin.name, plugin)
    }

    const added: ImportDiffEntry[] = []
    const upgraded: ImportDiffEntry[] = []
    const downgraded: ImportDiffEntry[] = []
    const removed: ImportDiffEntry[] = []
    const skippedIncompatible: ImportDiffEntry[] = []
    let unchangedCount = 0

    const incomingNames = new Set<string>()

    for (const incoming of snapshot.plugins) {
      incomingNames.add(incoming.name)
      if (!isPlatformCompatible(incoming.platforms, targetPlatform)) {
        skippedIncompatible.push({
          name: incoming.name,
          targetVersion: incoming.version,
          source: incoming.source,
          reason: `Incompatible with platform "${targetPlatform}" (requires: ${incoming.platforms?.join(', ')})`,
        })
        continue
      }

      const existing = currentMap.get(incoming.name)
      if (!existing) {
        added.push({
          name: incoming.name,
          targetVersion: incoming.version,
          source: incoming.source,
        })
        continue
      }

      const cmp = compareVersions(existing.version, incoming.version)
      if (cmp < 0) {
        upgraded.push({
          name: incoming.name,
          currentVersion: existing.version,
          targetVersion: incoming.version,
          source: incoming.source,
        })
      } else if (cmp > 0) {
        downgraded.push({
          name: incoming.name,
          currentVersion: existing.version,
          targetVersion: incoming.version,
          source: incoming.source,
        })
      } else {
        unchangedCount += 1
      }
    }

    if (options.mode === 'mirror') {
      for (const existing of current.plugins) {
        if (!incomingNames.has(existing.name)) {
          removed.push({
            name: existing.name,
            currentVersion: existing.version,
            source: existing.source,
          })
        }
      }
    }

    return {
      mode: options.mode,
      platform: targetPlatform,
      added,
      upgraded,
      downgraded,
      removed,
      skippedIncompatible,
      unchangedCount,
    }
  }

  async validateStagingDependencies(
    snapshot: XWorkmateProfileSnapshotV1,
    options: ValidateStagingOptions = {},
  ): Promise<StagingValidationReport> {
    const fetchFn = options.fetchFn ?? globalThis.fetch
    const targetPlatform = options.platform ?? process.platform
    const npmRegistry = options.npmRegistryBaseUrl ?? 'https://registry.npmjs.org'

    const checks: StagingDependencyCheck[] = []
    for (const plugin of snapshot.plugins) {
      if (!isPlatformCompatible(plugin.platforms, targetPlatform)) {
        continue
      }
      if (plugin.source === 'builtin' || plugin.specifier.startsWith('builtin:')) {
        continue
      }
      const checkUrl = buildStagingCheckUrl(plugin, npmRegistry)
      if (!checkUrl) {
        checks.push({
          name: plugin.name,
          specifier: plugin.specifier,
          source: plugin.source,
          ok: false,
          error: `Unsupported specifier "${plugin.specifier}"`,
        })
        continue
      }
      try {
        const res = await fetchFn(checkUrl, { method: 'GET' })
        if (!res.ok) {
          checks.push({
            name: plugin.name,
            specifier: plugin.specifier,
            source: plugin.source,
            ok: false,
            url: checkUrl,
            statusCode: res.status,
            error: `HTTP ${res.status}`,
          })
        } else {
          checks.push({
            name: plugin.name,
            specifier: plugin.specifier,
            source: plugin.source,
            ok: true,
            url: checkUrl,
            statusCode: res.status,
          })
        }
      } catch (err) {
        checks.push({
          name: plugin.name,
          specifier: plugin.specifier,
          source: plugin.source,
          ok: false,
          url: checkUrl,
          error: err instanceof Error ? err.message : String(err),
        })
      }
    }

    const failures = checks.filter((c) => !c.ok)
    return {
      ok: failures.length === 0,
      checkedCount: checks.length,
      failures,
      checks,
    }
  }

  async applyImport(
    snapshot: XWorkmateProfileSnapshotV1,
    options: ApplyImportOptions,
  ): Promise<ApplyImportResult> {
    assertNoSecretsInSnapshot(snapshot)
    const targetPlatform = options.platform ?? process.platform
    const diff = await this.previewImport(snapshot, {
      mode: options.mode,
      platform: targetPlatform,
    })

    let staging: StagingValidationReport | null = null
    if (options.validateStaging !== false) {
      staging = await this.validateStagingDependencies(snapshot, {
        ...(options.fetchFn ? { fetchFn: options.fetchFn } : {}),
        platform: targetPlatform,
        ...(options.npmRegistryBaseUrl ? { npmRegistryBaseUrl: options.npmRegistryBaseUrl } : {}),
      })
      if (!staging.ok) {
        throw new StagingValidationError(staging)
      }
    }

    const preImport = await this.createSnapshot({
      trigger: 'pre-import',
      label: `Before ${options.mode} import (${snapshot.snapshotId})`,
    })

    await mkdir(this.profileDir, { recursive: true })

    // Read current package.json to preserve existing metadata/workspace specifiers
    const currentPkgPath = join(this.profileDir, 'package.json')
    let currentPkg: Record<string, unknown> = {}
    if (existsSync(currentPkgPath)) {
      currentPkg = JSON.parse(await readFile(currentPkgPath, 'utf8')) as Record<string, unknown>
    }

    const incomingPkg = (snapshot.files.packageJson ?? {}) as Record<string, unknown>
    const currentDeps =
      currentPkg.dependencies && typeof currentPkg.dependencies === 'object' && !Array.isArray(currentPkg.dependencies)
        ? { ...(currentPkg.dependencies as Record<string, string>) }
        : {}

    const nextDeps: Record<string, string> = options.mode === 'merge' ? { ...currentDeps } : {}

    for (const plugin of snapshot.plugins) {
      if (!isPlatformCompatible(plugin.platforms, targetPlatform)) {
        continue
      }
      if (plugin.source === 'builtin' || plugin.specifier.startsWith('builtin:')) {
        // Keep existing local workspace/file specifier if already present, otherwise use workspace:*
        nextDeps[plugin.name] = currentDeps[plugin.name] ?? 'workspace:*'
      } else {
        nextDeps[plugin.name] = plugin.specifier
      }
    }

    const mergedPkg: Record<string, unknown> = {
      ...incomingPkg,
      ...currentPkg,
      name: currentPkg.name ?? incomingPkg.name ?? `${this.profileName}-profile`,
      private: true,
      dependencies: nextDeps,
    }

    await atomicWriteFile(currentPkgPath, `${JSON.stringify(mergedPkg, null, 2)}\n`)

    // Apply optional config files from snapshot when present
    for (const item of TRACKED_FILE_MAP) {
      if (item.key === 'packageJson') continue
      const contentVal = snapshot.files[item.key]
      if (contentVal === undefined) continue
      const text = item.json
        ? `${JSON.stringify(contentVal, null, 2)}\n`
        : String(contentVal)
      await atomicWriteFile(join(this.profileDir, item.filename), text)
    }

    return {
      applied: true,
      preImportSnapshotId: preImport.snapshotId,
      diff,
      staging,
    }
  }

  async rollbackToSnapshot(snapshotId: string): Promise<RollbackResult> {
    const targetSnapshot = await this.getSnapshot(snapshotId)

    const preRollback = await this.createSnapshot({
      trigger: 'pre-rollback',
      label: `Before rollback to ${snapshotId}`,
    })

    await mkdir(this.profileDir, { recursive: true })
    const snapDir = join(this.snapshotsDir, snapshotId)
    const restoredFiles: string[] = []

    for (const item of TRACKED_FILE_MAP) {
      const snapFilePath = join(snapDir, item.filename)
      const destFilePath = join(this.profileDir, item.filename)

      if (existsSync(snapFilePath)) {
        const content = await readFile(snapFilePath, 'utf8')
        await atomicWriteFile(destFilePath, content)
        restoredFiles.push(item.filename)
      } else if (item.key !== 'packageJson' && existsSync(destFilePath)) {
        await rm(destFilePath, { force: true })
      }
    }

    return {
      rolledBackTo: snapshotId,
      preRollbackSnapshotId: preRollback.snapshotId,
      restoredFiles,
      checksumSha256: targetSnapshot.checksumSha256,
    }
  }
}
