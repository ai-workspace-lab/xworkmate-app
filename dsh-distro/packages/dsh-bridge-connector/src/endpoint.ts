import { validateServiceUrl } from '@ai-workspace-lab/dsh-xworkmate-account'

export class BridgeEndpointError extends Error {
  readonly code = 'invalid_bridge_endpoint'

  constructor(message: string) {
    super(message)
    this.name = 'BridgeEndpointError'
  }
}

/**
 * Checks whether a path references disallowed provider-specific mapping prefixes
 * (`/acp-server/*` or `/gateway/*`), matching XWorkmate's AcpEndpointPaths policy.
 */
export function isDisallowedBridgeMappingPath(rawPath: string): boolean {
  let path = rawPath.trim()
  if (!path || path === '/') return false
  if (!path.startsWith('/')) {
    path = `/${path}`
  }
  path = path.replace(/\/+$/, '')
  if (path.endsWith('/acp/rpc')) {
    path = path.slice(0, -'/acp/rpc'.length)
  } else if (path.endsWith('/acp')) {
    path = path.slice(0, -'/acp'.length)
  }
  path = path.replace(/\/+$/, '')
  return (
    path === '/acp-server' ||
    path.startsWith('/acp-server/') ||
    path === '/gateway' ||
    path.startsWith('/gateway/')
  )
}

function normalizeBridgeBasePath(rawPath: string): string {
  let path = rawPath.trim()
  if (!path || path === '/') return ''
  if (!path.startsWith('/')) {
    path = `/${path}`
  }
  path = path.replace(/\/+$/, '')
  if (!path || path === '/') return ''

  if (path.endsWith('/acp/rpc')) {
    path = path.slice(0, -'/acp/rpc'.length)
  } else if (path.endsWith('/acp')) {
    path = path.slice(0, -'/acp'.length)
  }

  path = path.replace(/\/+$/, '')
  return path === '/' ? '' : path
}

/**
 * Resolves the unified managed bridge RPC endpoint (`${bridgeServerUrl}/acp/rpc`).
 * - Enforces HTTPS for all remote hosts (loopback HTTP allowed only for 127.0.0.1:<port> / localhost:<port>).
 * - Explicitly rejects `/acp-server/*` and `/gateway/*` paths.
 * - Never constructs non-`/acp/rpc` endpoints.
 */
export function resolveManagedBridgeRpcEndpoint(rawServerUrl: string): string {
  const validatedBase = validateServiceUrl(rawServerUrl, { label: 'Bridge' })
  const parsed = new URL(validatedBase)

  if (isDisallowedBridgeMappingPath(parsed.pathname)) {
    throw new BridgeEndpointError(
      'Disallowed bridge path (/acp-server/* or /gateway/*); managed bridge must use unified /acp/rpc',
    )
  }

  const basePath = normalizeBridgeBasePath(parsed.pathname)
  const rpcPath = basePath ? `${basePath}/acp/rpc` : '/acp/rpc'
  return `${parsed.origin}${rpcPath}`
}
