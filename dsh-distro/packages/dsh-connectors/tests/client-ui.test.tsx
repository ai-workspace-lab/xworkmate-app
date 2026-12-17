import assert from 'node:assert/strict'
import test from 'node:test'
import { Window } from 'happy-dom'
import React, { act } from 'react'

import { BUILTIN_CONNECTORS } from '../src/catalog.ts'
import { ConnectorsSettingsPage } from '../src/client/connectors-page.tsx'
import { apply as applyClient } from '../src/client/index.tsx'
import { dictionaries, type ConnectorsLocaleKey } from '../src/client/locales.ts'

async function mountWithWindow<T>(run: (args: {
  win: Window
  container: HTMLDivElement
  render: (el: React.ReactElement) => Promise<void>
}) => Promise<T>): Promise<T> {
  const win = new Window({ url: 'http://127.0.0.1:3000/' })
  Object.assign(globalThis, {
    window: win,
    document: win.document,
    HTMLElement: win.HTMLElement,
    HTMLInputElement: win.HTMLInputElement,
    Node: win.Node,
    Event: win.Event,
    InputEvent: win.InputEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
  })
  const { createRoot } = await import('react-dom/client')
  const container = win.document.createElement('div') as unknown as HTMLDivElement
  win.document.body.appendChild(container as unknown as Node)
  const root = createRoot(container)
  try {
    return await run({
      win,
      container,
      render: async (el) => {
        await act(async () => {
          root.render(el)
        })
      },
    })
  } finally {
    await act(async () => {
      root.unmount()
    })
    await win.close()
  }
}

test('client entry registers settings.section for connectors', () => {
  const registered: Array<{ name: string; id: string; label: () => string }> = []
  const ctx = {
    effect: (fn: () => void) => fn(),
    locale: {
      register: () => () => {},
      bind: () => (k: ConnectorsLocaleKey) => dictionaries.zh[k],
    },
    slots: {
      inject: (_name: string, cb: () => () => void) => cb(),
      register: (opts: { name: string; id: string; label: () => string }) => {
        registered.push(opts)
        return () => {}
      },
    },
  } as unknown as Parameters<typeof applyClient>[0]

  applyClient(ctx)
  assert.equal(registered.length, 1)
  assert.equal(registered[0]?.name, 'settings.section')
  assert.equal(registered[0]?.id, 'connectors')
  assert.equal(registered[0]?.label(), '连接器')
})

test('ConnectorsSettingsPage renders all 10 first-batch connectors and custom MCP modal', async () => {
  const mockConnectors = BUILTIN_CONNECTORS.map((definition) => ({
    definition,
    settings: { enabled: false },
    credential: { configured: false, writable: true },
    runtime: { id: definition.id, state: 'disconnected' as const, tools: [] },
  }))

  const prevFetch = globalThis.fetch
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ connectors: mockConnectors }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch

  try {
    await mountWithWindow(async ({ container, render }) => {
      await render(<ConnectorsSettingsPage t={(k) => dictionaries.zh[k]} />)
      const text = container.textContent ?? ''
      assert.ok(text.includes('连接器'))
      assert.ok(text.includes('GitHub'))
      assert.ok(text.includes('Gitea'))
      assert.ok(text.includes('GitLab'))
      assert.ok(text.includes('Gmail'))
      assert.ok(text.includes('Google Workspaces'))
      assert.ok(text.includes('Vault Server'))
      assert.ok(text.includes('Cloudflare'))
      assert.ok(text.includes('AWS Lightsail'))
      assert.ok(text.includes('GCP'))
      assert.ok(text.includes('Linode VPS'))
    })
  } finally {
    globalThis.fetch = prevFetch
  }
})

test('Vault Server drawer tests unsaved baseUrl/token and supports ~/.vault-token import', async () => {
  const mockConnectors = BUILTIN_CONNECTORS.map((definition) => ({
    definition,
    settings: { enabled: false },
    credential: { configured: false, writable: true },
    runtime: { id: definition.id, state: 'disconnected' as const, tools: [] },
  }))

  const requests: Array<{ url: string; body: Record<string, unknown> }> = []
  const prevFetch = globalThis.fetch
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const target = String(url)
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {}
    if (init?.method === 'POST') {
      requests.push({ url: target, body })
    }
    if (target === '/plugins/connectors/test') {
      return new Response(JSON.stringify({
        result: { state: 'connected', latencyMs: 12, message: 'Connected (root)' },
        connectors: mockConnectors,
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (target === '/plugins/connectors/vault/local-token') {
      return new Response(JSON.stringify({
        ok: true,
        imported: { accountLabel: 'root', source: 'vault-token-file', baseUrl: 'https://vault.svc.plus' },
        connectors: mockConnectors,
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    return new Response(JSON.stringify({ connectors: mockConnectors }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  }) as typeof fetch

  try {
    await mountWithWindow(async ({ win, container, render }) => {
      await render(<ConnectorsSettingsPage t={(k) => dictionaries.zh[k]} />)

      const vaultRow = Array.from(container.querySelectorAll('.dsh-conn-row')).find((el) =>
        (el.textContent ?? '').includes('Vault Server'),
      )
      assert.ok(vaultRow)
      const connectBtn = vaultRow.querySelector('button')
      assert.ok(connectBtn)

      await act(async () => {
        connectBtn.click()
      })

      const inputs = Array.from(container.querySelectorAll('.dsh-conn-drawer input')) as HTMLInputElement[]
      const baseUrlInput = inputs.find((el) => el.value.includes('127.0.0.1:8200'))
      const tokenInput = inputs.find((el) => el.type === 'password')
      assert.ok(baseUrlInput)
      assert.ok(tokenInput)

      const setReactInputValue = (el: HTMLInputElement, value: string) => {
        const tracker = (el as unknown as { _valueTracker?: { setValue: (v: string) => void } })._valueTracker
        const prev = el.value
        el.value = value
        if (tracker) tracker.setValue(prev)
        el.dispatchEvent(new win.Event('input', { bubbles: true }))
      }

      await act(async () => {
        setReactInputValue(baseUrlInput, 'https://vault.svc.plus')
        setReactInputValue(tokenInput, 'hvs.CAESIJ_ui_draft_token')
      })

      const buttons = Array.from(container.querySelectorAll('.dsh-conn-drawer button'))
      const testBtn = buttons.find((b) => (b.textContent ?? '').includes('测试连接'))
      const importBtn = buttons.find((b) => (b.textContent ?? '').includes('~/.vault-token'))
      assert.ok(testBtn)
      assert.ok(importBtn)

      await act(async () => {
        testBtn.click()
      })
      assert.equal(requests[0]?.url, '/plugins/connectors/test')
      assert.equal((requests[0]?.body.settings as Record<string, unknown>)?.baseUrl, 'https://vault.svc.plus')
      assert.equal(requests[0]?.body.token, 'hvs.CAESIJ_ui_draft_token')

      await act(async () => {
        importBtn.click()
      })
      assert.equal(requests[1]?.url, '/plugins/connectors/vault/local-token')
      assert.equal(requests[1]?.body.baseUrl, 'https://vault.svc.plus')
    })
  } finally {
    globalThis.fetch = prevFetch
  }
})

test('Custom MCP drawer supports switching to JSON / Batch List mode and importing multiple servers', async () => {
  const mockConnectors = BUILTIN_CONNECTORS.map((definition) => ({
    definition,
    settings: { enabled: false },
    credential: { configured: false, writable: true },
    runtime: { id: definition.id, state: 'disconnected' as const, tools: [] },
  }))

  const requests: Array<{ url: string; body: Record<string, unknown> }> = []
  const prevFetch = globalThis.fetch
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const target = String(url)
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {}
    if (init?.method === 'POST') {
      requests.push({ url: target, body })
    }
    return new Response(JSON.stringify({ connectors: mockConnectors }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  }) as typeof fetch

  try {
    await mountWithWindow(async ({ win, container, render }) => {
      await render(<ConnectorsSettingsPage t={(k) => dictionaries.zh[k]} />)
      const addCustomBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        (b.textContent ?? '').includes('+ 自定义 MCP'),
      )
      assert.ok(addCustomBtn)
      await act(async () => {
        addCustomBtn.click()
      })

      const jsonTab = container.querySelector('[data-dsh-conn-custom-mode="json"]') as HTMLButtonElement | null
      assert.ok(jsonTab)
      assert.ok((jsonTab.textContent ?? '').includes('JSON / 批量导入'))
      await act(async () => {
        jsonTab.click()
      })

      const textarea = container.querySelector('[data-dsh-conn-json-input="true"]') as HTMLTextAreaElement | null
      assert.ok(textarea)
      const tracker = (textarea as unknown as { _valueTracker?: { setValue: (v: string) => void } })._valueTracker
      const prev = textarea.value
      textarea.value = JSON.stringify({
        mcpServers: {
          obsyAgentTeams: {
            type: 'http',
            url: 'https://agent-api.guance.com/mcp',
            headers: { Authorization: 'Bearer sample-tok' },
          },
          'opencost-homelab': {
            type: 'http',
            url: 'https://opencost.svc.plus/mcp',
            headers: { Authorization: 'Basic YWRtaW46cGFzcw==' },
          },
        },
      })
      if (tracker) tracker.setValue(prev)
      await act(async () => {
        textarea.dispatchEvent(new win.Event('input', { bubbles: true }))
      })

      const batchBtn = container.querySelector('[data-dsh-conn-batch-import="true"]') as HTMLButtonElement | null
      assert.ok(batchBtn)
      assert.equal(batchBtn.disabled, false)
      await act(async () => {
        batchBtn.click()
      })

      assert.equal(requests.filter((r) => r.url === '/plugins/connectors/custom').length, 2)
      assert.equal(requests.filter((r) => r.url === '/plugins/connectors/token').length, 2)
    })
  } finally {
    globalThis.fetch = prevFetch
  }
})
