import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'

import { bestEffortFailed } from './best-effort.ts'

const MAX_SIGNATURES = 1_000
const signatures = new Map<string, Record<string, unknown>>()
let loaded = false
let writes: Promise<void> = Promise.resolve()

function storagePath(): string {
  const home = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh')
  return join(home, 'storages', 'dsh-aistudio', 'thought-signatures.json')
}

async function atomicWriteFile(filePath: string, data: string): Promise<void> {
  const dir = dirname(filePath)
  await mkdir(dir, { recursive: true })
  const tmp = join(dir, `.${basename(filePath)}.${randomUUID()}.tmp`)
  try {
    await writeFile(tmp, data, 'utf8')
    await rename(tmp, filePath)
  } catch (error) {
    await rm(tmp, { force: true }).catch((err: unknown) => bestEffortFailed('thoughtSignatures:rm-tmp', err))
    throw error
  }
}

function ensureLoaded(): void {
  if (loaded) return
  loaded = true
  try {
    const parsed = JSON.parse(readFileSync(storagePath(), 'utf8')) as { entries?: unknown }
    if (typeof parsed.entries !== 'object' || parsed.entries === null || Array.isArray(parsed.entries)) return
    for (const [id, value] of Object.entries(parsed.entries)) {
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        signatures.set(id, value as Record<string, unknown>)
      }
    }
  } catch (error) {
    bestEffortFailed('thoughtSignatures:load', error)
  }
}

function persist(): void {
  const payload = JSON.stringify({ entries: Object.fromEntries(signatures) })
  writes = writes
    .then(() => atomicWriteFile(storagePath(), payload))
    .catch((err: unknown) => bestEffortFailed('thoughtSignatures:persist', err))
}

/** Remember provider `extra_content` (including `google.thought_signature`) for a tool call id. */
export function rememberToolCallExtraContent(id: string, extraContent: unknown): void {
  if (id === '' || typeof extraContent !== 'object' || extraContent === null || Array.isArray(extraContent)) return
  ensureLoaded()
  if (signatures.has(id)) signatures.delete(id)
  signatures.set(id, extraContent as Record<string, unknown>)
  while (signatures.size > MAX_SIGNATURES) {
    const oldest = signatures.keys().next().value
    if (oldest === undefined) break
    signatures.delete(oldest)
  }
  persist()
}

/** Retrieve previously captured `extra_content` for a tool call id, if any. */
export function getToolCallExtraContent(id: string): Record<string, unknown> | undefined {
  if (id === '') return undefined
  ensureLoaded()
  return signatures.get(id)
}

export function clearThoughtSignatures(): void {
  loaded = true
  signatures.clear()
}

export async function flushThoughtSignatures(): Promise<void> {
  await writes
}
