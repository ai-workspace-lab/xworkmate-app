import type { IncomingMessage, ServerResponse } from 'node:http'
import { Context, Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import {
  DEFAULT_XCONNECT_CONTROLLER_URL,
  type XConnectOneConfig,
  type XConnectOneDiagnoseResult,
  type XConnectOneJoinInput,
  type XConnectOnePluginMetadata,
  type XConnectOneStatus,
} from './types.js'
import {
  defaultXConnectCommandExecutor,
  discoverXConnectOneBinary,
  redactXConnectSecrets,
  validateControllerUrl,
  validateOptionalGatewayUrl,
  type XConnectCommandExecutor,
} from './xconnect-runner.js'

export * from './types.js'
export * from './xconnect-runner.js'

export const XCONNECT_ONE_METADATA: XConnectOnePluginMetadata = Object.freeze({
  id: 'xconnect-one',
  name: '@ai-workspace-lab/dsh-xconnect-one',
  builtIn: true,
  removable: false,
  userToggleable: true,
})

declare module '@deepseek-ai/cordis' {
  interface Context {
    xconnectOne: XConnectOneService
  }

  interface Events {
    'xconnect-one/status-changed'(status: XConnectOneStatus): void
  }
}

export const Config = z.object({
  enabled: z.boolean().default(true),
  controllerUrl: z.string().default(DEFAULT_XCONNECT_CONTROLLER_URL),
  gatewayUrl: z.string().default(''),
  binaryPath: z.string(),
  commandTimeoutMs: z.number().default(12_000),
})

export interface XConnectOneServiceDeps {
  readonly executor?: XConnectCommandExecutor
  readonly binaryPath?: string | null
  readonly env?: NodeJS.ProcessEnv
}

export const name = '@ai-workspace-lab/dsh-xconnect-one'
export const inject: string[] = []

interface WebRouteLike {
  readonly kind: 'exact'
  readonly path: string
  readonly handler: (req: IncomingMessage, res: ServerResponse) => Promise<void> | void
}

interface WebServerLike {
  register?(route: WebRouteLike): () => void
  verifyDesktop?(req: IncomingMessage): Promise<boolean>
}

interface XConnectOneInternals {
  enabled: boolean
  controllerUrl: string
  gatewayUrl: string
  binaryPath: string | null
  commandTimeoutMs: number
  connected: boolean
  deviceIdPresent: boolean
  lastCheckedAt: string | null
  lastError: string | null
  summary: string
  readonly executor: XConnectCommandExecutor
  readonly listeners: Set<(status: XConnectOneStatus) => void>
}

const kSelf = Symbol('xconnectOneSelf')
const internalsMap = new WeakMap<object, XConnectOneInternals>()

function getInternals(instance: XConnectOneService): XConnectOneInternals {
  const target = (instance as unknown as { [kSelf]?: object })[kSelf] ?? instance
  const state = internalsMap.get(target)
  if (!state) {
    throw new Error('XConnectOneService internal state is uninitialized')
  }
  return state
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))
    total += buf.byteLength
    if (total > 64 * 1024) {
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

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  res.statusCode = statusCode
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

function onServiceAvailable(
  ctx: Context,
  serviceName: string,
  callback: (serviceCtx: Context) => () => void,
): void {
  const injectFn = (ctx as unknown as {
    inject?: (deps: string[], cb: (c: Context) => void) => void
  }).inject
  if (typeof injectFn === 'function') {
    injectFn.call(ctx, [serviceName], (serviceCtx: Context) => {
      const dispose = callback(serviceCtx)
      serviceCtx.effect(() => dispose, `dsh-xconnect-one: ${serviceName}`)
    })
  }
}

export function applyXConnectOneRoutes(ctx: Context, service: XConnectOneService): () => void {
  const server = (ctx as unknown as { get?: (k: string) => unknown }).get?.('webServer') as
    | WebServerLike
    | undefined
  if (!server || typeof server.register !== 'function') {
    return () => {}
  }

  const verify = async (req: IncomingMessage): Promise<boolean> => {
    if (typeof server.verifyDesktop === 'function') {
      return server.verifyDesktop(req)
    }
    const host = (req.headers.host ?? '').toLowerCase()
    return host.startsWith('127.0.0.1') || host.startsWith('localhost')
  }

  const guarded =
    (handler: (req: IncomingMessage, res: ServerResponse) => Promise<void>) =>
    async (req: IncomingMessage, res: ServerResponse) => {
      if (!(await verify(req))) {
        sendJson(res, 403, { error: 'Forbidden' })
        return
      }
      try {
        await handler(req, res)
      } catch (error) {
        const message = redactXConnectSecrets(
          error instanceof Error ? error.message : String(error),
        )
        sendJson(res, 400, { error: message })
      }
    }

  const unregisters = [
    server.register({
      kind: 'exact',
      path: '/plugins/xconnect-one/status',
      handler: guarded(async (_req, res) => {
        const status = await service.refreshStatus()
        sendJson(res, 200, { status })
      }),
    }),
    server.register({
      kind: 'exact',
      path: '/plugins/xconnect-one/toggle',
      handler: guarded(async (req, res) => {
        const body = await readJsonBody(req)
        const enabled = Boolean(body.enabled)
        const status = await service.setEnabled(enabled)
        sendJson(res, 200, { status })
      }),
    }),
    server.register({
      kind: 'exact',
      path: '/plugins/xconnect-one/configure',
      handler: guarded(async (req, res) => {
        const body = await readJsonBody(req)
        const status = service.configureEndpoints({
          controllerUrl:
            typeof body.controllerUrl === 'string' ? body.controllerUrl : undefined,
          gatewayUrl:
            typeof body.gatewayUrl === 'string' ? body.gatewayUrl : undefined,
        })
        sendJson(res, 200, { status })
      }),
    }),
    server.register({
      kind: 'exact',
      path: '/plugins/xconnect-one/diagnose',
      handler: guarded(async (_req, res) => {
        const result = await service.diagnose()
        sendJson(res, 200, { result, status: service.getStatus() })
      }),
    }),
  ]

  return () => {
    for (const unregister of unregisters) {
      unregister()
    }
  }
}

export class XConnectOneService extends Service {
  constructor(
    ctx: Context,
    config: Partial<XConnectOneConfig> = {},
    deps: XConnectOneServiceDeps = {},
  ) {
    super(ctx, 'xconnectOne')
    Object.defineProperty(this, kSelf, {
      value: this,
      enumerable: false,
      configurable: false,
      writable: false,
    })

    const controllerUrl = validateControllerUrl(
      config.controllerUrl ?? DEFAULT_XCONNECT_CONTROLLER_URL,
    )
    const gatewayUrl = validateOptionalGatewayUrl(config.gatewayUrl ?? '')
    const binaryPath =
      deps.binaryPath !== undefined
        ? deps.binaryPath
        : discoverXConnectOneBinary(config.binaryPath, deps.env)
    const enabled = config.enabled ?? true

    internalsMap.set(this, {
      enabled,
      controllerUrl,
      gatewayUrl,
      binaryPath,
      commandTimeoutMs: config.commandTimeoutMs ?? 12_000,
      connected: false,
      deviceIdPresent: false,
      lastCheckedAt: null,
      lastError: null,
      summary: enabled
        ? binaryPath
          ? 'XConnect-One ready'
          : 'xconnect-one binary not installed on host'
        : 'Disabled by user configuration',
      executor: deps.executor ?? defaultXConnectCommandExecutor,
      listeners: new Set(),
    })
  }

  getStatus(): XConnectOneStatus {
    const s = getInternals(this)
    return {
      enabled: s.enabled,
      connected: s.enabled && s.connected,
      binaryAvailable: Boolean(s.binaryPath),
      binaryPath: s.binaryPath,
      controllerUrl: s.controllerUrl,
      gatewayUrl: s.gatewayUrl,
      deviceIdPresent: s.deviceIdPresent,
      lastCheckedAt: s.lastCheckedAt,
      lastError: s.lastError,
      summary: s.summary,
      metadata: XCONNECT_ONE_METADATA,
    }
  }

  subscribe(listener: (status: XConnectOneStatus) => void): () => void {
    const s = getInternals(this)
    s.listeners.add(listener)
    listener(this.getStatus())
    return () => {
      s.listeners.delete(listener)
    }
  }

  private emit(): XConnectOneStatus {
    const snapshot = this.getStatus()
    const s = getInternals(this)
    for (const listener of s.listeners) {
      listener(snapshot)
    }
    ;(this.ctx as unknown as { emit?: (ev: string, p: unknown) => void }).emit?.(
      'xconnect-one/status-changed',
      snapshot,
    )
    return snapshot
  }

  configureEndpoints(input: {
    readonly controllerUrl?: string
    readonly gatewayUrl?: string
  }): XConnectOneStatus {
    const s = getInternals(this)
    if (input.controllerUrl !== undefined) {
      s.controllerUrl = validateControllerUrl(input.controllerUrl)
    }
    if (input.gatewayUrl !== undefined) {
      s.gatewayUrl = validateOptionalGatewayUrl(input.gatewayUrl)
    }
    s.lastError = null
    return this.emit()
  }

  async setEnabled(enabled: boolean): Promise<XConnectOneStatus> {
    const s = getInternals(this)
    s.enabled = enabled
    if (!enabled) {
      s.connected = false
      s.lastError = null
      s.summary = 'Disabled by user configuration (built-in plugin retained)'
      return this.emit()
    }
    return this.refreshStatus()
  }

  async refreshStatus(): Promise<XConnectOneStatus> {
    const s = getInternals(this)
    s.lastCheckedAt = new Date().toISOString()
    if (!s.enabled) {
      s.connected = false
      s.summary = 'Disabled by user configuration (built-in plugin retained)'
      return this.emit()
    }
    if (!s.binaryPath) {
      s.connected = false
      s.lastError = null
      s.summary = 'xconnect-one CLI not found in PATH or XCONNECT_ONE_BIN'
      return this.emit()
    }

    const res = await s.executor(s.binaryPath, ['status'], s.commandTimeoutMs)
    const combined = redactXConnectSecrets(`${res.stdout}\n${res.stderr}`).trim()
    if (res.exitCode !== 0) {
      s.connected = false
      s.lastError = combined || `xconnect-one status exited with code ${res.exitCode}`
      s.summary = 'XConnect-One disconnected'
      return this.emit()
    }

    const lower = combined.toLowerCase()
    s.connected =
      lower.includes('connected') ||
      lower.includes('running') ||
      lower.includes('up')
    s.deviceIdPresent =
      lower.includes('device-id') ||
      lower.includes('device_id') ||
      s.connected
    s.lastError = null
    s.summary = s.connected
      ? 'XConnect-One overlay connected'
      : 'XConnect-One ready (tunnel down)'
    return this.emit()
  }

  async join(input: XConnectOneJoinInput): Promise<XConnectOneStatus> {
    const s = getInternals(this)
    if (!s.enabled) {
      throw new Error('Cannot join while XConnect-One is disabled')
    }
    if (!s.binaryPath) {
      throw new Error('xconnect-one CLI is not installed')
    }
    const inviteToken = input.inviteToken?.trim() ?? ''
    const gateway = validateOptionalGatewayUrl(input.gatewayUrl ?? s.gatewayUrl)
    if (!inviteToken && !gateway) {
      throw new Error('Provide either gatewayUrl or inviteToken to join')
    }
    const args = inviteToken
      ? ['join', inviteToken]
      : ['join', '--gateway', gateway, '--controller', s.controllerUrl]
    const res = await s.executor(s.binaryPath, args, s.commandTimeoutMs)
    if (res.exitCode !== 0) {
      const msg = redactXConnectSecrets(
        res.stderr || res.stdout || `xconnect-one join failed (${res.exitCode})`,
        [inviteToken],
      )
      s.lastError = msg
      this.emit()
      throw new Error(msg)
    }
    if (gateway) {
      s.gatewayUrl = gateway
    }
    return this.refreshStatus()
  }

  async diagnose(): Promise<XConnectOneDiagnoseResult> {
    const s = getInternals(this)
    const checkedAt = new Date().toISOString()
    if (!s.enabled) {
      return {
        ok: false,
        summary: 'XConnect-One is disabled by user configuration',
        details: 'Enable XConnect-One in Settings to run overlay diagnostics.',
        checkedAt,
      }
    }
    if (!s.binaryPath) {
      return {
        ok: false,
        summary: 'xconnect-one CLI not installed',
        details: 'Install xconnect-one or set XCONNECT_ONE_BIN to run diagnostics.',
        checkedAt,
      }
    }
    const res = await s.executor(s.binaryPath, ['diagnose'], s.commandTimeoutMs)
    const details = redactXConnectSecrets(`${res.stdout}\n${res.stderr}`).trim()
    s.lastCheckedAt = checkedAt
    if (res.exitCode !== 0) {
      s.lastError = details || `xconnect-one diagnose exited ${res.exitCode}`
      this.emit()
      return {
        ok: false,
        summary: 'XConnect-One diagnostics failed',
        details: s.lastError,
        checkedAt,
      }
    }
    s.lastError = null
    this.emit()
    return {
      ok: true,
      summary: 'XConnect-One diagnostics passed',
      details: details || 'Overlay diagnostics ok',
      checkedAt,
    }
  }
}

export function apply(ctx: Context, config: Partial<XConnectOneConfig> = {}): void {
  const service = new XConnectOneService(ctx, config)
  onServiceAvailable(ctx, 'webServer', (serverCtx) => applyXConnectOneRoutes(serverCtx, service))
}
