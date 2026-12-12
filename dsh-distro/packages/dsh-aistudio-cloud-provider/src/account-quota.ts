import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'

import { bestEffortFailed } from './best-effort.ts'
import type { AccountQuotaConfig } from './config.ts'

export type QuotaDimension = 'rpm' | 'rpd' | 'tpm' | 'tpd' | 'monthlyUsd'

export interface AccountQuotaCounters {
  minuteStartMs: number
  minuteRequests: number
  minuteTokens: number
  dayKey: string
  dayRequests: number
  dayTokens: number
  monthKey: string
  monthRequests: number
  monthTokens: number
  monthUsd: number
}

export interface QuotaCheckResult {
  readonly allowed: boolean
  readonly exceeded?: QuotaDimension
  readonly retryAfterMs?: number
  readonly reason?: string
}

export interface AccountQuotaSnapshot {
  readonly minuteRequests: number
  readonly minuteTokens: number
  readonly dayRequests: number
  readonly dayTokens: number
  readonly monthRequests: number
  readonly monthTokens: number
  readonly monthUsd: number
  readonly quota: AccountQuotaConfig
  readonly exceeded?: QuotaDimension
  readonly reason?: string
  readonly resetsAt?: string
}

const MINUTE_MS = 60_000
const MAX_STORED_ACCOUNTS = 200

function defaultQuotaPath(): string {
  const home = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh')
  return join(home, 'storages', 'dsh-aistudio', 'account-quotas.json')
}

function utcDayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10)
}

function utcMonthKey(now: number): string {
  return new Date(now).toISOString().slice(0, 7)
}

function nextUtcMidnightMs(now: number): number {
  const d = new Date(now)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0)
}

function nextUtcMonthMs(now: number): number {
  const d = new Date(now)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1, 0, 0, 0, 0)
}

async function atomicWriteFile(filePath: string, data: string): Promise<void> {
  const dir = dirname(filePath)
  await mkdir(dir, { recursive: true })
  const tmp = join(dir, `.${basename(filePath)}.${randomUUID()}.tmp`)
  try {
    await writeFile(tmp, data, 'utf8')
    await rename(tmp, filePath)
  } catch (error) {
    await rm(tmp, { force: true }).catch((err: unknown) => bestEffortFailed('accountQuota:rm-tmp', err))
    throw error
  }
}

function freshCounters(now: number): AccountQuotaCounters {
  return {
    minuteStartMs: now,
    minuteRequests: 0,
    minuteTokens: 0,
    dayKey: utcDayKey(now),
    dayRequests: 0,
    dayTokens: 0,
    monthKey: utcMonthKey(now),
    monthRequests: 0,
    monthTokens: 0,
    monthUsd: 0,
  }
}

function rollWindows(entry: AccountQuotaCounters, now: number): AccountQuotaCounters {
  const day = utcDayKey(now)
  const month = utcMonthKey(now)
  if (now - entry.minuteStartMs >= MINUTE_MS) {
    entry.minuteStartMs = now
    entry.minuteRequests = 0
    entry.minuteTokens = 0
  }
  if (entry.dayKey !== day) {
    entry.dayKey = day
    entry.dayRequests = 0
    entry.dayTokens = 0
  }
  if (entry.monthKey !== month) {
    entry.monthKey = month
    entry.monthRequests = 0
    entry.monthTokens = 0
    entry.monthUsd = 0
  }
  return entry
}

function cap(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0
}

export class AccountQuotaTracker {
  private readonly filePath: string
  private readonly entries = new Map<string, AccountQuotaCounters>()
  private writes: Promise<void> = Promise.resolve()

  constructor(quotaPath?: string) {
    this.filePath = quotaPath ?? defaultQuotaPath()
    this.load()
  }

  private getOrCreate(keyId: string, now: number): AccountQuotaCounters {
    const existing = this.entries.get(keyId)
    if (existing !== undefined) return rollWindows(existing, now)
    const created = freshCounters(now)
    this.entries.set(keyId, created)
    return created
  }

  check(keyId: string, quota: AccountQuotaConfig, now = Date.now()): QuotaCheckResult {
    const entry = this.getOrCreate(keyId, now)
    const rpm = cap(quota.rpm)
    if (rpm > 0 && entry.minuteRequests >= rpm) {
      return {
        allowed: false,
        exceeded: 'rpm',
        retryAfterMs: Math.max(1_000, entry.minuteStartMs + MINUTE_MS - now),
        reason: `quota exceeded (rpm: ${entry.minuteRequests}/${rpm})`,
      }
    }
    const tpm = cap(quota.tpm)
    if (tpm > 0 && entry.minuteTokens >= tpm) {
      return {
        allowed: false,
        exceeded: 'tpm',
        retryAfterMs: Math.max(1_000, entry.minuteStartMs + MINUTE_MS - now),
        reason: `quota exceeded (tpm: ${entry.minuteTokens}/${tpm})`,
      }
    }
    const rpd = cap(quota.rpd)
    if (rpd > 0 && entry.dayRequests >= rpd) {
      return {
        allowed: false,
        exceeded: 'rpd',
        retryAfterMs: Math.max(1_000, nextUtcMidnightMs(now) - now),
        reason: `quota exceeded (rpd: ${entry.dayRequests}/${rpd})`,
      }
    }
    const tpd = cap(quota.tpd)
    if (tpd > 0 && entry.dayTokens >= tpd) {
      return {
        allowed: false,
        exceeded: 'tpd',
        retryAfterMs: Math.max(1_000, nextUtcMidnightMs(now) - now),
        reason: `quota exceeded (tpd: ${entry.dayTokens}/${tpd})`,
      }
    }
    const monthlyUsd = cap(quota.monthlyUsd)
    if (monthlyUsd > 0 && entry.monthUsd >= monthlyUsd) {
      return {
        allowed: false,
        exceeded: 'monthlyUsd',
        retryAfterMs: Math.max(1_000, nextUtcMonthMs(now) - now),
        reason: `quota exceeded (monthly: $${entry.monthUsd.toFixed(2)}/$${monthlyUsd.toFixed(2)})`,
      }
    }
    return { allowed: true }
  }

  recordStart(keyId: string, now = Date.now()): void {
    const entry = this.getOrCreate(keyId, now)
    entry.minuteRequests += 1
    entry.dayRequests += 1
    entry.monthRequests += 1
    this.persist()
  }

  recordUsage(keyId: string, tokens: number, costUsd: number, now = Date.now()): void {
    const cleanTokens = Number.isFinite(tokens) && tokens > 0 ? Math.trunc(tokens) : 0
    const cleanUsd = Number.isFinite(costUsd) && costUsd > 0 ? costUsd : 0
    if (cleanTokens === 0 && cleanUsd === 0) return
    const entry = this.getOrCreate(keyId, now)
    entry.minuteTokens += cleanTokens
    entry.dayTokens += cleanTokens
    entry.monthTokens += cleanTokens
    entry.monthUsd += cleanUsd
    this.persist()
  }

  snapshot(keyId: string, quota: AccountQuotaConfig, now = Date.now()): AccountQuotaSnapshot {
    const entry = this.getOrCreate(keyId, now)
    const status = this.check(keyId, quota, now)
    return {
      minuteRequests: entry.minuteRequests,
      minuteTokens: entry.minuteTokens,
      dayRequests: entry.dayRequests,
      dayTokens: entry.dayTokens,
      monthRequests: entry.monthRequests,
      monthTokens: entry.monthTokens,
      monthUsd: Number(entry.monthUsd.toFixed(6)),
      quota,
      ...(status.exceeded === undefined ? {} : { exceeded: status.exceeded }),
      ...(status.reason === undefined ? {} : { reason: status.reason }),
      ...(status.retryAfterMs === undefined
        ? {}
        : { resetsAt: new Date(now + status.retryAfterMs).toISOString() }),
    }
  }

  reset(keyId?: string): void {
    if (keyId !== undefined) {
      this.entries.delete(keyId)
    } else {
      this.entries.clear()
    }
    this.persist()
  }

  async flush(): Promise<void> {
    await this.writes
  }

  private load(): void {
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, 'utf8')) as { accounts?: unknown }
      if (typeof parsed.accounts !== 'object' || parsed.accounts === null || Array.isArray(parsed.accounts)) return
      const now = Date.now()
      for (const [id, raw] of Object.entries(parsed.accounts)) {
        if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) continue
        const rec = raw as Record<string, unknown>
        // Defer window rollover to getOrCreate(keyId, now) so loaded entries preserve
        // their persisted dayKey/monthKey when evaluated against a caller timestamp.
        const entry: AccountQuotaCounters = {
          minuteStartMs: typeof rec.minuteStartMs === 'number' ? rec.minuteStartMs : now,
          minuteRequests: typeof rec.minuteRequests === 'number' ? rec.minuteRequests : 0,
          minuteTokens: typeof rec.minuteTokens === 'number' ? rec.minuteTokens : 0,
          dayKey: typeof rec.dayKey === 'string' ? rec.dayKey : utcDayKey(now),
          dayRequests: typeof rec.dayRequests === 'number' ? rec.dayRequests : 0,
          dayTokens: typeof rec.dayTokens === 'number' ? rec.dayTokens : 0,
          monthKey: typeof rec.monthKey === 'string' ? rec.monthKey : utcMonthKey(now),
          monthRequests: typeof rec.monthRequests === 'number' ? rec.monthRequests : 0,
          monthTokens: typeof rec.monthTokens === 'number' ? rec.monthTokens : 0,
          monthUsd: typeof rec.monthUsd === 'number' ? rec.monthUsd : 0,
        }
        this.entries.set(id, entry)
      }
    } catch (error) {
      bestEffortFailed('accountQuota:load', error)
    }
  }

  private persist(): void {
    if (this.entries.size > MAX_STORED_ACCOUNTS) {
      const overflow = this.entries.size - MAX_STORED_ACCOUNTS
      const keys = [...this.entries.keys()].slice(0, overflow)
      for (const k of keys) this.entries.delete(k)
    }
    const payload = JSON.stringify({ accounts: Object.fromEntries(this.entries) })
    this.writes = this.writes
      .then(() => atomicWriteFile(this.filePath, payload))
      .catch((err: unknown) => bestEffortFailed('accountQuota:persist', err))
  }
}
