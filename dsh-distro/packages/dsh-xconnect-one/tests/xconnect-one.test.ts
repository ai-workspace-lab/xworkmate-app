import { describe, expect, it } from 'vitest'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Context, Service } from '@deepseek-ai/cordis'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  XCONNECT_ONE_METADATA,
  XConnectOneService,
  XConnectUrlValidationError,
  apply as applyXConnectOne,
  redactXConnectSecrets,
  validateControllerUrl,
} from '../src/index.js'
import { XConnectOneSettingsPanel } from '../src/client.js'

describe('@ai-workspace-lab/dsh-xconnect-one', () => {
  it('declares builtIn=true, removable=false, userToggleable=true', () => {
    expect(XCONNECT_ONE_METADATA.builtIn).toBe(true)
    expect(XCONNECT_ONE_METADATA.removable).toBe(false)
    expect(XCONNECT_ONE_METADATA.userToggleable).toBe(true)
  })

  it('defaults to enabled, supports user toggle off/on, and probes status', async () => {
    const ctx = new Context()
    const calls: string[][] = []
    const service = new XConnectOneService(
      ctx,
      { enabled: true, controllerUrl: 'https://accounts.svc.plus' },
      {
        binaryPath: '/usr/local/bin/xconnect-one',
        executor: async (_bin, args) => {
          calls.push([...args])
          if (args[0] === 'status') {
            return { exitCode: 0, stdout: 'Status: connected\ndevice-id: dev-01', stderr: '' }
          }
          if (args[0] === 'diagnose') {
            return { exitCode: 0, stdout: 'TUN ok, relay 443 ok', stderr: '' }
          }
          return { exitCode: 0, stdout: 'ok', stderr: '' }
        },
      },
    )

    const initial = await service.refreshStatus()
    expect(initial.enabled).toBe(true)
    expect(initial.connected).toBe(true)
    expect(initial.metadata.removable).toBe(false)

    const disabled = await service.setEnabled(false)
    expect(disabled.enabled).toBe(false)
    expect(disabled.connected).toBe(false)
    expect(disabled.metadata.removable).toBe(false)

    const diagWhileDisabled = await service.diagnose()
    expect(diagWhileDisabled.ok).toBe(false)

    const reenabled = await service.setEnabled(true)
    expect(reenabled.enabled).toBe(true)
    expect(reenabled.connected).toBe(true)

    const diag = await service.diagnose()
    expect(diag.ok).toBe(true)
    expect(calls).toEqual([['status'], ['status'], ['diagnose']])
  })

  it('enforces https:// on remote controller URLs and redacts join tokens', () => {
    expect(validateControllerUrl('https://accounts.svc.plus/')).toBe('https://accounts.svc.plus')
    expect(validateControllerUrl('http://127.0.0.1:8787')).toBe('http://127.0.0.1:8787')
    expect(() => validateControllerUrl('http://accounts.svc.plus')).toThrow(XConnectUrlValidationError)
    expect(() => validateControllerUrl('https://user:pass@accounts.svc.plus')).toThrow(
      XConnectUrlValidationError,
    )

    const scrubbed = redactXConnectSecrets(
      'failed joining xconnect://join/secret-invite-123?controller=https%3A%2F%2Faccounts.svc.plus Bearer abc123',
      ['secret-invite-123'],
    )
    expect(scrubbed).not.toContain('secret-invite-123')
    expect(scrubbed).not.toContain('abc123')
  })

  it('renders settings panel with toggle control and zero uninstall/delete button', () => {
    const html = renderToStaticMarkup(
      createElement(XConnectOneSettingsPanel, {
        initialStatus: {
          enabled: true,
          connected: true,
          binaryAvailable: true,
          binaryPath: '/usr/local/bin/xconnect-one',
          controllerUrl: 'https://accounts.svc.plus',
          gatewayUrl: 'https://ph-xconnect-gateway-01.svc.plus',
          deviceIdPresent: true,
          lastCheckedAt: null,
          lastError: null,
          summary: 'XConnect-One overlay connected',
          metadata: XCONNECT_ONE_METADATA,
        },
      }),
    )
    expect(html).toContain('XConnect-One')
    expect(html).toContain('关闭插件')
    expect(html).toContain('data-removable="false"')
    expect(html).not.toMatch(/<button[^>]*>[^<]*(?:卸载|删除)/)
  })

  it('registers /plugins/xconnect-one/status via apply() against an instantiated XConnectOneService', async () => {
    const ctx = new Context()
    const routes = new Map<
      string,
      (req: IncomingMessage, res: ServerResponse) => Promise<void> | void
    >()

    class MockWebServer extends Service {
      constructor(c: Context) {
        super(c, 'webServer')
      }

      register(route: {
        kind: 'exact'
        path: string
        handler: (req: IncomingMessage, res: ServerResponse) => Promise<void> | void
      }) {
        routes.set(route.path, route.handler)
        return () => {
          routes.delete(route.path)
        }
      }

      async verifyDesktop() {
        return true
      }
    }

    await ctx.plugin(MockWebServer)
    await ctx.plugin((pluginCtx) => applyXConnectOne(pluginCtx, {
      enabled: true,
      controllerUrl: 'https://accounts.svc.plus',
    }))
    await new Promise<void>((resolve) => setImmediate(resolve))

    const statusHandler = routes.get('/plugins/xconnect-one/status')
    expect(statusHandler).toBeTypeOf('function')

    let statusCode = 0
    let body = ''
    const mockRes = {
      setHeader() {},
      end(chunk?: string) {
        body = chunk ?? ''
      },
      get statusCode() {
        return statusCode
      },
      set statusCode(code: number) {
        statusCode = code
      },
    } as unknown as ServerResponse

    await statusHandler!({ headers: { host: '127.0.0.1' } } as IncomingMessage, mockRes)
    expect(statusCode).toBe(200)
    const parsed = JSON.parse(body) as {
      status: {
        enabled: boolean
        metadata: { builtIn: boolean; removable: boolean; userToggleable: boolean }
      }
    }
    expect(parsed.status.enabled).toBe(true)
    expect(parsed.status.metadata.builtIn).toBe(true)
    expect(parsed.status.metadata.removable).toBe(false)
    expect(parsed.status.metadata.userToggleable).toBe(true)

  })
})
