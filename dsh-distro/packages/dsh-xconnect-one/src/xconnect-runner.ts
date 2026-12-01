import { spawn } from 'node:child_process'
import { accessSync, constants, existsSync } from 'node:fs'
import path from 'node:path'
import { DEFAULT_XCONNECT_BINARY, type XConnectOneCommandResult } from './types.js'

export type XConnectCommandExecutor = (
  binary: string,
  args: readonly string[],
  timeoutMs: number,
) => Promise<XConnectOneCommandResult>

export class XConnectUrlValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'XConnectUrlValidationError'
  }
}

export function validateControllerUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim()
  if (!trimmed) {
    throw new XConnectUrlValidationError('Controller URL must not be empty')
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new XConnectUrlValidationError(`Invalid controller URL: ${trimmed}`)
  }
  if (parsed.username || parsed.password) {
    throw new XConnectUrlValidationError('Embedded credentials in controller URL are forbidden')
  }
  const host = parsed.hostname.toLowerCase()
  const isLoopback = host === '127.0.0.1' || host === 'localhost' || host === '::1'
  if (parsed.protocol === 'https:') {
    return trimmed.replace(/\/+$/, '')
  }
  if (parsed.protocol === 'http:' && isLoopback) {
    return trimmed.replace(/\/+$/, '')
  }
  throw new XConnectUrlValidationError(
    'Remote controller URL must use https:// (http:// is allowed only for loopback)',
  )
}

export function validateOptionalGatewayUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim()
  if (!trimmed) {
    return ''
  }
  return validateControllerUrl(trimmed)
}

/** Redact invite tokens, bearer tokens, and xconnect:// join URLs from logs/UI. */
export function redactXConnectSecrets(input: string, extraSecrets: readonly string[] = []): string {
  let output = input
  for (const secret of extraSecrets) {
    const trimmed = secret.trim()
    if (trimmed) {
      output = output.replaceAll(trimmed, '[REDACTED]')
    }
  }
  output = output.replace(/xconnect:\/\/join\/[^\s"']+/gi, 'xconnect://join/[REDACTED]')
  output = output.replace(/(Bearer\s+)[A-Za-z0-9._\-+/=]+/gi, '$1[REDACTED]')
  output = output.replace(/(--token(?:=|\s+))\S+/gi, '$1[REDACTED]')
  output = output.replace(/([?&]token=)[^&\s"']+/gi, '$1[REDACTED]')
  return output
}

function isExecutable(filePath: string): boolean {
  try {
    if (!existsSync(filePath)) return false
    if (process.platform === 'win32') return true
    accessSync(filePath, constants.X_OK)
    return true
  } catch {
    return false
  }
}

export function discoverXConnectOneBinary(
  explicitPath?: string,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const candidates: string[] = []
  if (explicitPath && explicitPath.trim()) {
    candidates.push(explicitPath.trim())
  }
  const envBin = (env.XCONNECT_ONE_BIN ?? '').trim()
  if (envBin) {
    candidates.push(envBin)
  }

  for (const candidate of candidates) {
    if (isExecutable(candidate)) {
      return candidate
    }
  }

  const exeName = process.platform === 'win32' ? `${DEFAULT_XCONNECT_BINARY}.exe` : DEFAULT_XCONNECT_BINARY
  const pathDirs = (env.PATH ?? '').split(path.delimiter).filter(Boolean)
  for (const dir of pathDirs) {
    const candidate = path.join(dir, exeName)
    if (isExecutable(candidate)) {
      return candidate
    }
  }
  if (process.platform === 'darwin') {
    for (const brewDir of ['/opt/homebrew/bin', '/usr/local/bin']) {
      const candidate = path.join(brewDir, exeName)
      if (isExecutable(candidate)) {
        return candidate
      }
    }
  }
  return null
}

export const defaultXConnectCommandExecutor: XConnectCommandExecutor = (
  binary: string,
  args: readonly string[],
  timeoutMs: number,
) =>
  new Promise((resolve) => {
    const child = spawn(binary, [...args], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    })

    let stdout = ''
    let stderr = ''
    let settled = false

    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      child.kill('SIGTERM')
      resolve({
        exitCode: 124,
        stdout,
        stderr: stderr ? `${stderr}\nCommand timed out after ${timeoutMs}ms` : `Command timed out after ${timeoutMs}ms`,
      })
    }, timeoutMs)

    child.stdout?.on('data', (chunk: Buffer | string) => {
      stdout += String(chunk)
    })
    child.stderr?.on('data', (chunk: Buffer | string) => {
      stderr += String(chunk)
    })
    child.on('error', (error: Error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({
        exitCode: 127,
        stdout,
        stderr: error.message,
      })
    })
    child.on('close', (code: number | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({
        exitCode: code ?? 1,
        stdout,
        stderr,
      })
    })
  })
