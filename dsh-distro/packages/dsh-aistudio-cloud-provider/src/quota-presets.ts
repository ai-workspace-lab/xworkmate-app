export type AccountTier = 'free' | 'tier1' | 'tier2' | 'tier3' | 'custom'

export interface AccountQuotaConfig {
  /** Requests per minute cap (0 or undefined = unlimited). */
  rpm?: number
  /** Requests per day cap (0 or undefined = unlimited). */
  rpd?: number
  /** Tokens per minute cap (0 or undefined = unlimited). */
  tpm?: number
  /** Tokens per day cap (0 or undefined = unlimited). */
  tpd?: number
  /** Monthly spend cap in USD (0 or undefined = unlimited). */
  monthlyUsd?: number
}

export const DEFAULT_MONTHLY_USD_QUOTA = 10

export const TIER_QUOTA_PRESETS: Readonly<Record<Exclude<AccountTier, 'custom'>, Required<AccountQuotaConfig>>> = {
  free: { rpm: 15, rpd: 250, tpm: 250_000, tpd: 0, monthlyUsd: DEFAULT_MONTHLY_USD_QUOTA },
  tier1: { rpm: 300, rpd: 0, tpm: 1_000_000, tpd: 0, monthlyUsd: DEFAULT_MONTHLY_USD_QUOTA },
  tier2: { rpm: 1_000, rpd: 0, tpm: 2_000_000, tpd: 0, monthlyUsd: DEFAULT_MONTHLY_USD_QUOTA },
  tier3: { rpm: 2_000, rpd: 0, tpm: 4_000_000, tpd: 0, monthlyUsd: DEFAULT_MONTHLY_USD_QUOTA },
}
