import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  Config,
  ProfileBackupService,
  apply,
  applyProfileBackupRoutes,
  computeSnapshotChecksum,
  readZipArchive,
  type XWorkmateProfileSnapshotV1,
} from '../src/index.js'

const tempDirs: string[] = []
const closeHooks: (() => Promise<void>)[] = []

async function createRouteHarness(edition: 'global' | 'cn' = 'global') {
  const root = await mkdtemp(join(tmpdir(), 'dsh-backup-routes-'))
  tempDirs.push(root)
  const dshHome = join(root, 'dsh-home')
  const profileDir = join(dshHome, 'profiles', 'default')
  await mkdir(profileDir, { recursive: true })
  await writeFile(
    join(profileDir, 'package.json'),
    JSON.stringify({
      name: 'default-profile',
      private: true,
      dependencies: {
        'dsh-better-sidebar': '0.33.0',
      },
    }),
  )

  const ctx = new Context()
  const routes = new Map<string, (req: IncomingMessage, res: ServerResponse) => Promise<void> | void>()
  const webServerMock = {
    register(route: { path: string; handler: (req: IncomingMessage, res: ServerResponse) => Promise<void> | void }) {
      routes.set(route.path, route.handler)
      return () => {
        routes.delete(route.path)
      }
    },
    async verifyDesktop(req: IncomingMessage) {
      return req.headers['x-reject-host'] !== '1'
    },
  }
  ;(ctx as unknown as { webServer: typeof webServerMock }).webServer = webServerMock

  const fetchFn = vi.fn<typeof fetch>().mockImplementation(async (url) => {
    if (String(url).includes('ghost-404')) {
      return new Response('Not Found', { status: 404 })
    }
    return new Response('{}', { status: 200 })
  })

  const service = new ProfileBackupService(ctx, { dshHome, edition }, { fetchFn })
  const disposeRoutes = applyProfileBackupRoutes(ctx, { service })

  const server = createServer((req, res) => {
    const pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname
    const handler = routes.get(pathname)
    if (!handler) {
      res.statusCode = 404
      res.end('Not Found')
      return
    }
    void handler(req, res)
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address() as { port: number }
  const baseUrl = `http://127.0.0.1:${address.port}`

  closeHooks.push(async () => {
    disposeRoutes()
    await new Promise<void>((resolve) => server.close(() => resolve()))
    await ctx.fiber.dispose()
  })

  return { baseUrl, service }
}

afterEach(async () => {
  while (closeHooks.length > 0) {
    await closeHooks.pop()!()
  }
  while (tempDirs.length > 0) {
    await rm(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('ProfileBackupService & HTTP Routes', () => {
  it('evaluates Config({}) cleanly for dsh --dump-config without dshHome', async () => {
    const parsed = Config({})
    expect(parsed.edition).toBe('global')
    expect(parsed.maxAutoSnapshots).toBe(10)

    const ctx = new Context()
    apply(ctx, { edition: 'cn' })
    expect(ctx.profileBackup).toBeDefined()
    const status = await ctx.profileBackup.getStatus()
    expect(status.edition).toBe('cn')
    const apple = status.providers.find((p) => p.id === 'apple')
    const svcplus = status.providers.find((p) => p.id === 'svcplus')
    expect(apple?.available).toBe(false)
    expect(svcplus?.available).toBe(true)
    await ctx.fiber.dispose()
  })

  it('serves status, snapshot CRUD, rollback, export json/zip, and import preview/apply', async () => {
    const { baseUrl } = await createRouteHarness('global')

    // Host guard check
    const forbiddenRes = await fetch(`${baseUrl}/api/profile-backup/v1/status`, {
      headers: { 'x-reject-host': '1' },
    })
    expect(forbiddenRes.status).toBe(403)

    // GET /status
    const statusRes = await fetch(`${baseUrl}/api/profile-backup/v1/status`)
    expect(statusRes.status).toBe(200)
    const statusJson = (await statusRes.json()) as { status: { currentPluginsCount: number } }
    expect(statusJson.status.currentPluginsCount).toBe(1)

    // POST /snapshots
    const createRes = await fetch(`${baseUrl}/api/profile-backup/v1/snapshots`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ label: 'Initial route snap', markLkg: true }),
    })
    expect(createRes.status).toBe(201)
    const created = (await createRes.json()) as { snapshot: { snapshotId: string; isLkg: boolean } }
    expect(created.snapshot.isLkg).toBe(true)

    // GET /snapshots
    const listRes = await fetch(`${baseUrl}/api/profile-backup/v1/snapshots`)
    expect(listRes.status).toBe(200)
    const listJson = (await listRes.json()) as { lkgSnapshotId: string; snapshots: unknown[] }
    expect(listJson.lkgSnapshotId).toBe(created.snapshot.snapshotId)
    expect(listJson.snapshots).toHaveLength(1)

    // GET /export/json & /export/zip
    const jsonExportRes = await fetch(`${baseUrl}/api/profile-backup/v1/export/json`)
    expect(jsonExportRes.status).toBe(200)
    const exportedJson = (await jsonExportRes.json()) as XWorkmateProfileSnapshotV1
    expect(exportedJson.schemaVersion).toBe(1)

    const zipExportRes = await fetch(`${baseUrl}/api/profile-backup/v1/export/zip`)
    expect(zipExportRes.status).toBe(200)
    const zipBuffer = Buffer.from(await zipExportRes.arrayBuffer())
    const zipEntries = readZipArchive(zipBuffer)
    expect(zipEntries.some((e) => e.name === 'manifest.json')).toBe(true)

    // POST /import/preview
    const upgradeBase: XWorkmateProfileSnapshotV1 = {
      ...exportedJson,
      plugins: [
        {
          name: 'dsh-better-sidebar',
          version: '0.35.0',
          source: 'npm',
          specifier: '0.35.0',
          enabled: true,
        },
      ],
      checksumSha256: '',
    }
    const upgradeSnap: XWorkmateProfileSnapshotV1 = {
      ...upgradeBase,
      checksumSha256: computeSnapshotChecksum(upgradeBase),
    }

    const previewRes = await fetch(`${baseUrl}/api/profile-backup/v1/import/preview`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ snapshot: upgradeSnap, mode: 'merge' }),
    })
    expect(previewRes.status).toBe(200)
    const previewJson = (await previewRes.json()) as { diff: { upgraded: { name: string }[] } }
    expect(previewJson.diff.upgraded.map((u) => u.name)).toEqual(['dsh-better-sidebar'])

    // POST /import/apply with 404 ghost plugin -> 422
    const ghostBase: XWorkmateProfileSnapshotV1 = {
      ...upgradeSnap,
      plugins: [
        {
          name: 'ghost-404-pkg',
          version: '1.0.0',
          source: 'npm',
          specifier: '1.0.0',
          enabled: true,
        },
      ],
      checksumSha256: '',
    }
    const ghostSnap: XWorkmateProfileSnapshotV1 = {
      ...ghostBase,
      checksumSha256: computeSnapshotChecksum(ghostBase),
    }
    const ghostApplyRes = await fetch(`${baseUrl}/api/profile-backup/v1/import/apply`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ snapshot: ghostSnap, mode: 'merge' }),
    })
    expect(ghostApplyRes.status).toBe(422)

    // POST /import/apply valid -> 200
    const applyRes = await fetch(`${baseUrl}/api/profile-backup/v1/import/apply`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ snapshot: upgradeSnap, mode: 'merge' }),
    })
    expect(applyRes.status).toBe(200)

    // POST /snapshots/rollback -> 200
    const rollbackRes = await fetch(`${baseUrl}/api/profile-backup/v1/snapshots/rollback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ snapshotId: created.snapshot.snapshotId }),
    })
    expect(rollbackRes.status).toBe(200)
    const rollbackJson = (await rollbackRes.json()) as { result: { rolledBackTo: string } }
    expect(rollbackJson.result.rolledBackTo).toBe(created.snapshot.snapshotId)
  })
})
