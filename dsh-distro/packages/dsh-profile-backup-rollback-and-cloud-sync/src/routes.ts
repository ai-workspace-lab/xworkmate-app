import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import type { ProfileBackupService } from './index.js'
import { redactSecretsInText } from './redaction.js'
import { StagingValidationError } from './snapshot-manager.js'
import type { ImportMode, XWorkmateProfileSnapshotV1 } from './types.js'

const MAX_BODY_BYTES = 5 * 1024 * 1024 // 5 MiB

class PayloadTooLargeError extends Error {
  constructor() {
    super('Request body too large')
    this.name = 'PayloadTooLargeError'
  }
}

interface WebRouteLike {
  readonly kind: 'exact'
  readonly path: string
  readonly handler: (req: IncomingMessage, res: ServerResponse) => Promise<void> | void
}

interface WebServerLike {
  register?(route: WebRouteLike): () => void
  verifyDesktop?(req: IncomingMessage): Promise<boolean>
}

export interface ProfileBackupRouteOptions {
  readonly service: ProfileBackupService
  readonly verifyHost?: (req: IncomingMessage) => Promise<boolean>
}

function defaultHostVerifier(ctx: Context): (req: IncomingMessage) => Promise<boolean> {
  return async (req: IncomingMessage) => {
    const server = ((ctx as unknown as { webServer?: WebServerLike }).webServer
      ?? (ctx as unknown as { get?: (key: string) => unknown }).get?.('webServer')) as
      | WebServerLike
      | undefined
    if (server && typeof server.verifyDesktop === 'function') {
      return server.verifyDesktop(req)
    }
    const host = (req.headers.host ?? '').toLowerCase()
    return (
      host.startsWith('127.0.0.1')
      || host.startsWith('localhost')
      || host.startsWith('[::1]')
    )
  }
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))
    total += buf.byteLength
    if (total > MAX_BODY_BYTES) {
      throw new PayloadTooLargeError()
    }
    chunks.push(buf)
  }
  const text = Buffer.concat(chunks).toString('utf8').trim()
  if (!text) return {}
  const parsed = JSON.parse(text) as unknown
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Expected JSON object body')
  }
  return parsed as Record<string, unknown>
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

function sendError(res: ServerResponse, status: number, message: string, extra?: Record<string, unknown>): void {
  sendJson(res, status, {
    error: redactSecretsInText(message),
    ...(extra ?? {}),
  })
}

function parseQueryParam(req: IncomingMessage, key: string): string | undefined {
  const rawUrl = req.url ?? '/'
  const url = new URL(rawUrl, 'http://127.0.0.1')
  const val = url.searchParams.get(key)
  return val && val.trim().length > 0 ? val.trim() : undefined
}

function parseImportMode(value: unknown): ImportMode {
  return value === 'mirror' ? 'mirror' : 'merge'
}

export function applyProfileBackupRoutes(
  ctx: Context,
  options: ProfileBackupRouteOptions,
): () => void {
  const webServer = ((ctx as unknown as { webServer?: WebServerLike }).webServer
    ?? (ctx as unknown as { get?: (key: string) => unknown }).get?.('webServer')) as
    | WebServerLike
    | undefined

  if (!webServer || typeof webServer.register !== 'function') {
    return () => {}
  }

  const verifyHost = options.verifyHost ?? defaultHostVerifier(ctx)
  const { service } = options

  const guard = async (
    req: IncomingMessage,
    res: ServerResponse,
    expectedMethod: 'GET' | 'POST',
  ): Promise<boolean> => {
    if (req.method !== expectedMethod) {
      sendError(res, 405, 'Method Not Allowed')
      return false
    }
    if (!(await verifyHost(req))) {
      sendError(res, 403, 'Forbidden')
      return false
    }
    return true
  }

  const handleError = (res: ServerResponse, error: unknown): void => {
    if (error instanceof PayloadTooLargeError) {
      sendError(res, 413, error.message)
      return
    }
    if (error instanceof StagingValidationError) {
      sendError(res, 422, error.message, { staging: error.report })
      return
    }
    const message = error instanceof Error ? error.message : String(error)
    sendError(res, 400, message)
  }

  const routes: WebRouteLike[] = [
    {
      kind: 'exact',
      path: '/api/profile-backup/v1/status',
      handler: async (req, res) => {
        if (!(await guard(req, res, 'GET'))) return
        try {
          const status = await service.getStatus()
          sendJson(res, 200, { status })
        } catch (error) {
          handleError(res, error)
        }
      },
    },
    {
      kind: 'exact',
      path: '/api/profile-backup/v1/snapshots',
      handler: async (req, res) => {
        if (req.method === 'GET') {
          if (!(await verifyHost(req))) {
            sendError(res, 403, 'Forbidden')
            return
          }
          try {
            const index = await service.listSnapshots()
            sendJson(res, 200, index)
          } catch (error) {
            handleError(res, error)
          }
          return
        }
        if (req.method === 'POST') {
          if (!(await verifyHost(req))) {
            sendError(res, 403, 'Forbidden')
            return
          }
          try {
            const body = await readJsonBody(req)
            const trigger = body.trigger === 'auto'
              || body.trigger === 'pre-import'
              || body.trigger === 'pre-rollback'
              ? body.trigger
              : 'manual'
            const label = typeof body.label === 'string' && body.label.trim()
              ? body.label.trim()
              : undefined
            const markLkg = body.markLkg === true
            const snapshot = await service.createSnapshot({
              trigger,
              ...(label ? { label } : {}),
              markLkg,
            })
            sendJson(res, 201, { snapshot })
          } catch (error) {
            handleError(res, error)
          }
          return
        }
        sendError(res, 405, 'Method Not Allowed')
      },
    },
    {
      kind: 'exact',
      path: '/api/profile-backup/v1/snapshots/rollback',
      handler: async (req, res) => {
        if (!(await guard(req, res, 'POST'))) return
        try {
          const body = await readJsonBody(req)
          const snapshotId = typeof body.snapshotId === 'string' ? body.snapshotId.trim() : ''
          if (!snapshotId) {
            sendError(res, 400, 'snapshotId is required')
            return
          }
          const result = await service.rollbackToSnapshot(snapshotId)
          sendJson(res, 200, { result })
        } catch (error) {
          handleError(res, error)
        }
      },
    },
    {
      kind: 'exact',
      path: '/api/profile-backup/v1/snapshots/lkg',
      handler: async (req, res) => {
        if (!(await guard(req, res, 'POST'))) return
        try {
          const body = await readJsonBody(req)
          const snapshotId = typeof body.snapshotId === 'string' ? body.snapshotId.trim() : ''
          if (!snapshotId) {
            sendError(res, 400, 'snapshotId is required')
            return
          }
          const index = await service.markLkg(snapshotId)
          sendJson(res, 200, index)
        } catch (error) {
          handleError(res, error)
        }
      },
    },
    {
      kind: 'exact',
      path: '/api/profile-backup/v1/snapshots/delete',
      handler: async (req, res) => {
        if (!(await guard(req, res, 'POST'))) return
        try {
          const body = await readJsonBody(req)
          const snapshotId = typeof body.snapshotId === 'string' ? body.snapshotId.trim() : ''
          if (!snapshotId) {
            sendError(res, 400, 'snapshotId is required')
            return
          }
          const index = await service.deleteSnapshot(snapshotId)
          sendJson(res, 200, index)
        } catch (error) {
          handleError(res, error)
        }
      },
    },
    {
      kind: 'exact',
      path: '/api/profile-backup/v1/export/json',
      handler: async (req, res) => {
        if (!(await guard(req, res, 'GET'))) return
        try {
          const snapshotId = parseQueryParam(req, 'snapshotId')
          const snapshot = snapshotId
            ? await service.getSnapshot(snapshotId)
            : await service.exportPluginsManifest()
          res.statusCode = 200
          res.setHeader('content-type', 'application/json; charset=utf-8')
          res.setHeader('cache-control', 'no-store')
          res.setHeader(
            'content-disposition',
            'attachment; filename="xworkmate-profile-snapshot.json"',
          )
          res.end(JSON.stringify(snapshot, null, 2))
        } catch (error) {
          handleError(res, error)
        }
      },
    },
    {
      kind: 'exact',
      path: '/api/profile-backup/v1/export/zip',
      handler: async (req, res) => {
        if (!(await guard(req, res, 'GET'))) return
        try {
          const snapshotId = parseQueryParam(req, 'snapshotId')
          const zipBuffer = await service.exportOfflineArchive(snapshotId)
          res.statusCode = 200
          res.setHeader('content-type', 'application/zip')
          res.setHeader('cache-control', 'no-store')
          res.setHeader(
            'content-disposition',
            'attachment; filename="xworkmate-profile.xworkmate-snapshot.zip"',
          )
          res.setHeader('content-length', String(zipBuffer.byteLength))
          res.end(zipBuffer)
        } catch (error) {
          handleError(res, error)
        }
      },
    },
    {
      kind: 'exact',
      path: '/api/profile-backup/v1/import/preview',
      handler: async (req, res) => {
        if (!(await guard(req, res, 'POST'))) return
        try {
          const body = await readJsonBody(req)
          const mode = parseImportMode(body.mode)
          const platform = typeof body.platform === 'string' && body.platform.trim()
            ? body.platform.trim()
            : undefined
          let snapshot: XWorkmateProfileSnapshotV1
          if (typeof body.archiveBase64 === 'string' && body.archiveBase64.trim()) {
            const buf = Buffer.from(body.archiveBase64.trim(), 'base64')
            snapshot = service.parseOfflineArchive(buf)
          } else {
            snapshot = (body.snapshot ?? body) as XWorkmateProfileSnapshotV1
          }
          const diff = await service.previewImport(snapshot, {
            mode,
            ...(platform ? { platform } : {}),
          })
          sendJson(res, 200, { diff })
        } catch (error) {
          handleError(res, error)
        }
      },
    },
    {
      kind: 'exact',
      path: '/api/profile-backup/v1/import/apply',
      handler: async (req, res) => {
        if (!(await guard(req, res, 'POST'))) return
        try {
          const body = await readJsonBody(req)
          const mode = parseImportMode(body.mode)
          const platform = typeof body.platform === 'string' && body.platform.trim()
            ? body.platform.trim()
            : undefined
          const validateStaging = body.validateStaging !== false
          let snapshot: XWorkmateProfileSnapshotV1
          if (typeof body.archiveBase64 === 'string' && body.archiveBase64.trim()) {
            const buf = Buffer.from(body.archiveBase64.trim(), 'base64')
            snapshot = service.parseOfflineArchive(buf)
          } else {
            snapshot = (body.snapshot ?? body) as XWorkmateProfileSnapshotV1
          }
          const result = await service.applyImport(snapshot, {
            mode,
            ...(platform ? { platform } : {}),
            validateStaging,
          })
          sendJson(res, 200, { result })
        } catch (error) {
          handleError(res, error)
        }
      },
    },
  ]

  const disposers = routes.map((route) => webServer.register!(route))
  return () => {
    for (const dispose of disposers) {
      dispose()
    }
  }
}
