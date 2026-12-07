import { ServiceUrlValidationError } from '@ai-workspace-lab/dsh-xworkmate-account'
import { describe, expect, it } from 'vitest'
import {
  BridgeEndpointError,
  isDisallowedBridgeMappingPath,
  resolveManagedBridgeRpcEndpoint,
} from '../src/endpoint.js'

describe('resolveManagedBridgeRpcEndpoint', () => {
  it('enforces unified /acp/rpc endpoint on HTTPS remote hosts', () => {
    expect(resolveManagedBridgeRpcEndpoint('https://bridge.svc.plus')).toBe(
      'https://bridge.svc.plus/acp/rpc',
    )
    expect(resolveManagedBridgeRpcEndpoint('https://bridge.svc.plus/')).toBe(
      'https://bridge.svc.plus/acp/rpc',
    )
    expect(resolveManagedBridgeRpcEndpoint('https://bridge.svc.plus/acp')).toBe(
      'https://bridge.svc.plus/acp/rpc',
    )
    expect(resolveManagedBridgeRpcEndpoint('https://bridge.svc.plus/acp/rpc')).toBe(
      'https://bridge.svc.plus/acp/rpc',
    )
    expect(resolveManagedBridgeRpcEndpoint('https://bridge.svc.plus/tenant')).toBe(
      'https://bridge.svc.plus/tenant/acp/rpc',
    )
  })

  it('allows loopback http only on 127.0.0.1:<port> or localhost:<port>', () => {
    expect(resolveManagedBridgeRpcEndpoint('http://127.0.0.1:8080')).toBe(
      'http://127.0.0.1:8080/acp/rpc',
    )
    expect(resolveManagedBridgeRpcEndpoint('http://localhost:9443/')).toBe(
      'http://localhost:9443/acp/rpc',
    )
  })

  it('rejects non-HTTPS remote URLs', () => {
    expect(() => resolveManagedBridgeRpcEndpoint('http://bridge.svc.plus')).toThrow(
      ServiceUrlValidationError,
    )
    expect(() => resolveManagedBridgeRpcEndpoint('http://10.0.0.5:8080')).toThrow(
      ServiceUrlValidationError,
    )
    expect(() => resolveManagedBridgeRpcEndpoint('http://localhost')).toThrow(
      ServiceUrlValidationError,
    )
  })

  it('explicitly rejects /acp-server/* and /gateway/* paths', () => {
    expect(isDisallowedBridgeMappingPath('/acp-server')).toBe(true)
    expect(isDisallowedBridgeMappingPath('/acp-server/codex/acp/rpc')).toBe(true)
    expect(isDisallowedBridgeMappingPath('/gateway/openai')).toBe(true)
    expect(isDisallowedBridgeMappingPath('/gateway/acp/rpc')).toBe(true)
    expect(isDisallowedBridgeMappingPath('/acp/rpc')).toBe(false)

    expect(() => resolveManagedBridgeRpcEndpoint('https://bridge.svc.plus/acp-server/codex')).toThrow(
      BridgeEndpointError,
    )
    expect(() => resolveManagedBridgeRpcEndpoint('https://bridge.svc.plus/gateway/default')).toThrow(
      BridgeEndpointError,
    )
  })
})
