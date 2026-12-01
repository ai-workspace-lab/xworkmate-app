import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import type { SvcPlusAccountService } from './index.js'
import { redactSecrets } from './url-policy.js'

const MAX_BODY_BYTES = 64 * 1024

interface WebRouteLike {
  readonly kind: 'exact'
  readonly path: string
  readonly handler: (req: IncomingMessage, res: ServerResponse) => Promise<void> | void
}

interface WebServerLike {
  register?(route: WebRouteLike): () => void
  verifyDesktop?(req: IncomingMessage): Promise<boolean>
}

export interface AccountRouteOptions {
  readonly service: SvcPlusAccountService
  readonly verifyHost?: (req: IncomingMessage) => Promise<boolean>
}

function defaultHostVerifier(ctx: Context): (req: IncomingMessage) => Promise<boolean> {
  return async (req: IncomingMessage) => {
    const server = (ctx as unknown as { get?: (key: string) => unknown }).get?.('webServer') as
      | WebServerLike
      | undefined
    if (server && typeof server.verifyDesktop === 'function') {
      return server.verifyDesktop(req)
    }
    const host = (req.headers.host ?? '').toLowerCase()
    return host.startsWith('127.0.0.1') || host.startsWith('localhost')
  }
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))
    total += buf.byteLength
    if (total > MAX_BODY_BYTES) {
      throw new Error('Request body too large')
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

function sendError(
  res: ServerResponse,
  status: number,
  message: string,
  knownSecrets: readonly string[],
): void {
  sendJson(res, status, {
    error: redactSecrets(message, knownSecrets),
  })
}

export function applyAccountRoutes(ctx: Context, options: AccountRouteOptions): () => void {
  const webServer = ((ctx as unknown as { webServer?: WebServerLike }).webServer
    ?? (ctx as unknown as { get?: (key: string) => unknown }).get?.('webServer')) as
    | WebServerLike
    | undefined

  if (!webServer || typeof webServer.register !== 'function') {
    return () => {}
  }

  const verifyHost = options.verifyHost ?? defaultHostVerifier(ctx)
  const { service } = options

  const routes: WebRouteLike[] = [
    {
      kind: 'exact',
      path: '/plugins/svcplus-account/state',
      handler: async (req, res) => {
        if (req.method !== 'GET') {
          sendError(res, 405, 'Method Not Allowed', [])
          return
        }
        if (!(await verifyHost(req))) {
          sendError(res, 403, 'Forbidden', [])
          return
        }
        sendJson(res, 200, { state: service.getState() })
      },
    },
    {
      kind: 'exact',
      path: '/plugins/svcplus-account/login',
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          sendError(res, 405, 'Method Not Allowed', [])
          return
        }
        if (!(await verifyHost(req))) {
          sendError(res, 403, 'Forbidden', [])
          return
        }
        try {
          const body = await readJsonBody(req)
          const identifier = typeof body.identifier === 'string' ? body.identifier : ''
          const password = typeof body.password === 'string' ? body.password : ''
          const accountsBaseUrl = typeof body.accountsBaseUrl === 'string'
            ? body.accountsBaseUrl
            : undefined
          const state = await service.login({
            identifier,
            password,
            ...(accountsBaseUrl !== undefined ? { accountsBaseUrl } : {}),
          })
          sendJson(res, 200, { state })
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          sendError(res, 400, message, service.getKnownSecretsForRedaction())
        }
      },
    },
    {
      kind: 'exact',
      path: '/plugins/svcplus-account/mfa',
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          sendError(res, 405, 'Method Not Allowed', [])
          return
        }
        if (!(await verifyHost(req))) {
          sendError(res, 403, 'Forbidden', [])
          return
        }
        try {
          const body = await readJsonBody(req)
          const code = typeof body.code === 'string' ? body.code : ''
          const state = await service.verifyMfa({ code })
          sendJson(res, 200, { state })
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          sendError(res, 400, message, service.getKnownSecretsForRedaction())
        }
      },
    },
    {
      kind: 'exact',
      path: '/plugins/svcplus-account/mfa/cancel',
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          sendError(res, 405, 'Method Not Allowed', [])
          return
        }
        if (!(await verifyHost(req))) {
          sendError(res, 403, 'Forbidden', [])
          return
        }
        const state = service.cancelMfa()
        sendJson(res, 200, { state })
      },
    },
    {
      kind: 'exact',
      path: '/plugins/svcplus-account/sync',
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          sendError(res, 405, 'Method Not Allowed', [])
          return
        }
        if (!(await verifyHost(req))) {
          sendError(res, 403, 'Forbidden', [])
          return
        }
        try {
          const state = await service.syncProfile()
          sendJson(res, 200, { state })
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          sendError(res, 400, message, service.getKnownSecretsForRedaction())
        }
      },
    },
    {
      kind: 'exact',
      path: '/plugins/svcplus-account/signout',
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          sendError(res, 405, 'Method Not Allowed', [])
          return
        }
        if (!(await verifyHost(req))) {
          sendError(res, 403, 'Forbidden', [])
          return
        }
        const state = await service.signOut()
        sendJson(res, 200, { state })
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
