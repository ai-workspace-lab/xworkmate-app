'use strict'

const http = require('node:http')
const https = require('node:https')

const DEFAULT_XCONNECT_GATEWAY_URL = (
  process.env.XCONNECT_GATEWAY_URL ||
  process.env.XWORKMATE_GATEWAY_URL ||
  'https://bridge.svc.plus/acp/rpc'
).trim().replace(/\/+$/, '')

const DEFAULT_XCONNECT_CONTROLLER_URL = 'https://accounts.svc.plus'
const PROBE_TIMEOUT_MS = 5000

const SECRET_PATTERN = /(Bearer\s+[A-Za-z0-9._-]+)|((?:token|secret|password|api[_-]?key)\s*[=:]\s*[^\s,;]+)/gi

function scrubText(value) {
  return String(value || '').replace(SECRET_PATTERN, '[REDACTED]')
}

/**
 * Validates that a remote XConnect Gateway URL uses strict HTTPS without
 * embedded userInfo credentials.
 */
function validateGatewayUrl(raw) {
  const trimmed = typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : ''
  if (!trimmed) {
    return { valid: false, url: '', error: 'XConnect Gateway URL is empty' }
  }
  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    return { valid: false, url: '', error: 'Invalid XConnect Gateway URL syntax' }
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) {
    return {
      valid: false,
      url: '',
      error: 'XConnect Gateway requires an https:// URL without embedded credentials',
    }
  }
  return { valid: true, url: parsed.toString().replace(/\/+$/, ''), error: null }
}

function safeHostService(ctx, key) {
  try {
    return ctx && typeof ctx.get === 'function' ? ctx.get(key) ?? null : null
  } catch {
    return null
  }
}

function readXConnectOneState(ctx) {
  const svc = safeHostService(ctx, 'xconnectOne')
  if (!svc || typeof svc.getStatus !== 'function') {
    return {
      available: false,
      enabled: false,
      connected: false,
      controllerUrl: DEFAULT_XCONNECT_CONTROLLER_URL,
      gatewayUrl: '',
      summary: 'xconnect-one plugin not mounted',
      lastError: null,
    }
  }
  try {
    const s = svc.getStatus() || {}
    return {
      available: true,
      enabled: s.enabled === true,
      connected: s.connected === true,
      controllerUrl: typeof s.controllerUrl === 'string' && s.controllerUrl ? s.controllerUrl : DEFAULT_XCONNECT_CONTROLLER_URL,
      gatewayUrl: typeof s.gatewayUrl === 'string' ? s.gatewayUrl.trim() : '',
      summary: scrubText(s.summary || ''),
      lastError: s.lastError ? scrubText(s.lastError) : null,
    }
  } catch (error) {
    return {
      available: true,
      enabled: false,
      connected: false,
      controllerUrl: DEFAULT_XCONNECT_CONTROLLER_URL,
      gatewayUrl: '',
      summary: 'failed to read xconnect-one status',
      lastError: scrubText(error && error.message ? error.message : String(error)),
    }
  }
}

function readBridgeConnectorState(ctx) {
  const svc = safeHostService(ctx, 'bridgeConnector')
  if (!svc || typeof svc.getState !== 'function') {
    return { mounted: false, status: 'disconnected', connected: false, endpoint: '', lastError: null }
  }
  try {
    const s = svc.getState() || {}
    const endpoint = typeof s.endpoint === 'string' ? s.endpoint.trim() : ''
    return {
      mounted: true,
      status: typeof s.status === 'string' ? s.status : 'disconnected',
      connected: s.status === 'connected',
      endpoint,
      lastError: s.lastError ? scrubText(s.lastError) : null,
    }
  } catch (error) {
    return {
      mounted: true,
      status: 'error',
      connected: false,
      endpoint: '',
      lastError: scrubText(error && error.message ? error.message : String(error)),
    }
  }
}

function probeHttpsReachable(targetUrl, timeoutMs = PROBE_TIMEOUT_MS) {
  return new Promise((resolve) => {
    let parsed
    try {
      parsed = new URL(targetUrl)
    } catch {
      resolve({ reachable: false, error: 'Invalid URL' })
      return
    }
    const probeUrl = `${parsed.origin}/healthz`
    const transport = parsed.protocol === 'https:' ? https : http
    let settled = false
    const done = (result) => {
      if (settled) return
      settled = true
      resolve(result)
    }
    const req = transport.request(probeUrl, { method: 'GET', timeout: timeoutMs }, (res) => {
      res.resume()
      const ok = res.statusCode >= 200 && res.statusCode < 500
      done({ reachable: ok, statusCode: res.statusCode, error: ok ? null : `HTTP ${res.statusCode}` })
    })
    req.on('timeout', () => {
      req.destroy()
      done({ reachable: false, error: 'Connection timed out' })
    })
    req.on('error', (err) => {
      done({ reachable: false, error: scrubText(err && err.message ? err.message : String(err)) })
    })
    req.end()
  })
}

/**
 * Adapter integrating dsh-mobile-plugin with XWorkmate's XConnect Gateway
 * (`dsh-xconnect-one` + `dsh-bridge-connector` / `https://bridge.svc.plus/acp/rpc`),
 * replacing legacy WNLUO AI-HUB / ZeroNews / Tailcat / Cloudflare transports.
 */
function createXConnectGatewayAdapter({ ctx, getState, warn = () => {} } = {}) {
  let lastCheckedAt = null
  let lastError = null
  let lastProbeConnected = null

  function configuredEndpoint() {
    const state = typeof getState === 'function' ? getState() || {} : {}
    const custom = typeof state.xconnectGatewayUrl === 'string' ? state.xconnectGatewayUrl.trim() : ''
    const bridge = readBridgeConnectorState(ctx)
    if (custom) {
      const check = validateGatewayUrl(custom)
      if (check.valid) return check.url
    }
    if (bridge.endpoint) {
      const check = validateGatewayUrl(bridge.endpoint)
      if (check.valid) return check.url
    }
    return DEFAULT_XCONNECT_GATEWAY_URL
  }

  function isEnabled() {
    const state = typeof getState === 'function' ? getState() || {} : {}
    return state.xconnectGatewayEnabled !== false
  }

  function statusSnapshot() {
    const enabled = isEnabled()
    const endpoint = configuredEndpoint()
    const overlay = readXConnectOneState(ctx)
    const bridge = readBridgeConnectorState(ctx)
    const effectiveConnected = enabled && (
      bridge.connected ||
      overlay.connected ||
      lastProbeConnected === true
    )
    const effectiveStatus = !enabled
      ? 'disabled'
      : effectiveConnected
        ? 'connected'
        : (lastError || bridge.lastError || overlay.lastError)
          ? 'error'
          : 'ready'

    return {
      configured: Boolean(endpoint),
      enabled,
      connected: effectiveConnected,
      status: effectiveStatus,
      endpoint,
      controllerUrl: overlay.controllerUrl,
      overlayAvailable: overlay.available,
      overlayEnabled: overlay.enabled,
      overlayConnected: overlay.connected,
      overlayGatewayUrl: overlay.gatewayUrl,
      overlaySummary: overlay.summary,
      bridgeMounted: bridge.mounted,
      bridgeStatus: bridge.status,
      protocol: 'xconnect-gateway',
      lastCheckedAt,
      lastError: lastError || bridge.lastError || overlay.lastError || null,
    }
  }

  async function checkHealth() {
    lastCheckedAt = new Date().toISOString()
    if (!isEnabled()) {
      lastProbeConnected = false
      lastError = null
      return statusSnapshot()
    }
    const endpoint = configuredEndpoint()
    const validation = validateGatewayUrl(endpoint)
    if (!validation.valid) {
      lastProbeConnected = false
      lastError = validation.error
      return statusSnapshot()
    }

    const xconnectSvc = safeHostService(ctx, 'xconnectOne')
    if (xconnectSvc && typeof xconnectSvc.refreshStatus === 'function') {
      try {
        await xconnectSvc.refreshStatus()
      } catch (error) {
        warn('xconnect-one refreshStatus warning: %s', scrubText(error?.message || error))
      }
    }

    const bridgeSvc = safeHostService(ctx, 'bridgeConnector')
    if (bridgeSvc && typeof bridgeSvc.ping === 'function') {
      try {
        const res = await bridgeSvc.ping()
        lastProbeConnected = Boolean(res && res.status === 'connected')
        lastError = res && res.lastError ? scrubText(res.lastError) : null
        return statusSnapshot()
      } catch (error) {
        warn('bridgeConnector ping warning: %s', scrubText(error?.message || error))
      }
    }

    const probe = await probeHttpsReachable(validation.url)
    lastProbeConnected = probe.reachable
    lastError = probe.error || null
    return statusSnapshot()
  }

  function gatewayRoutes() {
    if (!isEnabled()) return []
    const routes = []
    const seen = new Set()
    const pushUrl = (raw, label) => {
      const check = validateGatewayUrl(raw)
      if (!check.valid || seen.has(check.url)) return
      seen.add(check.url)
      routes.push({ url: check.url, name: label, transport: 'http' })
    }
    pushUrl(configuredEndpoint(), 'XConnect Gateway')
    const overlay = readXConnectOneState(ctx)
    if (overlay.enabled && overlay.gatewayUrl) {
      pushUrl(overlay.gatewayUrl, 'Xconnect-one')
    }
    return routes
  }

  return {
    statusSnapshot,
    checkHealth,
    gatewayRoutes,
  }
}

module.exports = {
  DEFAULT_XCONNECT_GATEWAY_URL,
  DEFAULT_XCONNECT_CONTROLLER_URL,
  validateGatewayUrl,
  createXConnectGatewayAdapter,
}
