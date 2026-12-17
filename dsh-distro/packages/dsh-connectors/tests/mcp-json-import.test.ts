import assert from 'node:assert/strict'
import test from 'node:test'

import {
  exportCustomConnectorsJson,
  parseMcpJsonImport,
  slugifyMcpConnectorId,
} from '../src/mcp-json-import.ts'
import type { ConnectorView } from '../src/types.ts'

test('slugifyMcpConnectorId converts camelCase, avoids builtin IDs, and normalizes invalid prefixes', () => {
  assert.equal(slugifyMcpConnectorId('obsyAgentTeams'), 'obsy-agent-teams')
  assert.equal(slugifyMcpConnectorId('opencost-homelab'), 'opencost-homelab')
  assert.equal(slugifyMcpConnectorId('github'), 'github-mcp')
  assert.equal(slugifyMcpConnectorId('123server'), 'mcp-123server')
})

test('parseMcpJsonImport parses mcpServers object with Bearer, Basic, and extra headers', () => {
  const result = parseMcpJsonImport(
    JSON.stringify({
      mcpServers: {
        obsyAgentTeams: {
          type: 'http',
          url: 'https://agent-api.guance.com/mcp',
          headers: {
            Authorization: 'Bearer test-token-123',
            'x-workspace-uuid': 'wksp_abc',
            'accept-language': 'zh',
          },
        },
        'opencost-homelab': {
          serverUrl: 'https://opencost.svc.plus/mcp',
          headers: {
            Authorization: 'Basic YWRtaW46c2VjcmV0',
          },
        },
      },
    }),
  )

  assert.equal(result.ok, true)
  assert.equal(result.skipped.length, 0)
  assert.equal(result.items.length, 2)

  assert.deepEqual(result.items[0]?.spec, {
    id: 'obsy-agent-teams',
    name: 'obsyAgentTeams',
    mcpUrl: 'https://agent-api.guance.com/mcp',
    authMethod: 'token',
    enabled: true,
  })
  assert.equal(result.items[0]?.token, 'test-token-123')
  assert.deepEqual(result.items[0]?.extraHeaders, {
    'x-workspace-uuid': 'wksp_abc',
    'accept-language': 'zh',
  })

  assert.deepEqual(result.items[1]?.spec, {
    id: 'opencost-homelab',
    name: 'opencost-homelab',
    mcpUrl: 'https://opencost.svc.plus/mcp',
    authMethod: 'header',
    headerName: 'Authorization',
    enabled: true,
  })
  assert.equal(result.items[1]?.token, 'Basic YWRtaW46c2VjcmV0')
})

test('parseMcpJsonImport parses batch arrays and skips stdio command servers gracefully', () => {
  const result = parseMcpJsonImport(
    JSON.stringify([
      {
        id: 'linear-mcp',
        name: 'Linear MCP',
        mcpUrl: 'https://mcp.linear.app/mcp/',
        headers: { 'X-API-Key': 'lin_key_123' },
      },
      {
        name: 'local-stdio',
        command: 'npx',
        args: ['-y', '@your/mcp-server'],
      },
    ]),
  )

  assert.equal(result.ok, true)
  assert.equal(result.items.length, 1)
  assert.equal(result.items[0]?.spec.id, 'linear-mcp')
  assert.equal(result.items[0]?.spec.mcpUrl, 'https://mcp.linear.app/mcp')
  assert.equal(result.items[0]?.spec.authMethod, 'header')
  assert.equal(result.items[0]?.spec.headerName, 'X-API-Key')
  assert.equal(result.skipped.length, 1)
  assert.equal(result.skipped[0]?.rawName, 'local-stdio')
})

test('parseMcpJsonImport handles invalid JSON cleanly and exportCustomConnectorsJson redacts auth', () => {
  const invalid = parseMcpJsonImport('{broken')
  assert.equal(invalid.ok, false)

  const sample: ConnectorView[] = [
    {
      definition: {
        id: 'opencost-homelab',
        name: 'OpenCost Homelab MCP',
        shortDescEn: '',
        shortDescZh: '',
        category: 'custom',
        source: 'custom',
        authMethods: ['header'],
        defaultMcpUrl: 'https://opencost.svc.plus/mcp',
        defaultAuthHeader: 'Authorization',
        fields: [],
        supportsMcp: true,
      },
      settings: {
        enabled: true,
        authMethod: 'header',
        headerName: 'Authorization',
        mcpUrl: 'https://opencost.svc.plus/mcp',
      },
      credential: { configured: true, kind: 'api-key', writable: true },
      runtime: { id: 'opencost-homelab', state: 'connected', tools: [] },
    },
  ]

  const exported = JSON.parse(exportCustomConnectorsJson(sample)) as {
    mcpServers: Record<string, { url: string; headers?: Record<string, string> }>
  }
  assert.equal(exported.mcpServers['opencost-homelab']?.url, 'https://opencost.svc.plus/mcp')
  assert.equal(exported.mcpServers['opencost-homelab']?.headers?.Authorization, 'Basic <REDACTED>')
})
