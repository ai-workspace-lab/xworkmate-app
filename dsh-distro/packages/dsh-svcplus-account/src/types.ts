export const DEFAULT_ACCOUNTS_BASE_URL = 'https://accounts.svc.plus'

export type SvcPlusAccountStatus = 'signed-out' | 'mfa-required' | 'signed-in'

export type SvcPlusSyncStatus =
  | 'idle'
  | 'syncing'
  | 'ready'
  | 'missing-bridge-token'
  | 'error'

export interface SvcPlusUserProfile {
  readonly userId: string
  readonly email: string
  readonly name: string
  readonly role: string
  readonly mfaEnabled: boolean
  readonly totpEnabled: boolean
  readonly totpPending: boolean
}

export interface SvcPlusSyncedServices {
  readonly bridgeServerUrl: string | null
  readonly aiDesktopUrl: string | null
  readonly mausbotUrl: string | null
}

export interface SvcPlusTokenPresence {
  readonly session: boolean
  readonly bridge: boolean
}

/**
 * Safe public projection exposed to client UI, RPC, and state listeners.
 * Never carries session tokens, MFA tickets, or BRIDGE_AUTH_TOKEN.
 */
export interface SvcPlusAccountPublicState {
  readonly status: SvcPlusAccountStatus
  readonly accountsBaseUrl: string
  readonly user: SvcPlusUserProfile | null
  readonly mfaPending: boolean
  readonly syncStatus: SvcPlusSyncStatus
  readonly services: SvcPlusSyncedServices
  readonly tokenConfigured: SvcPlusTokenPresence
  readonly lastSyncAtMs: number | null
  readonly lastError: string | null
}

/** Host-only bridge credential bundle consumed strictly by host services. */
export interface ManagedBridgeAuth {
  readonly bridgeServerUrl: string
  readonly bridgeToken: string
}

export interface SvcPlusLoginInput {
  readonly identifier: string
  readonly password: string
  readonly accountsBaseUrl?: string
}

export interface SvcPlusVerifyMfaInput {
  readonly code: string
  readonly accountsBaseUrl?: string
}

export interface SvcPlusSyncedProfileResult {
  readonly bridgeServerUrl: string | null
  readonly bridgeToken: string | null
  readonly aiDesktopUrl: string | null
  readonly mausbotUrl: string | null
  readonly syncedAtMs: number
}

export type SvcPlusLoginResult =
  | {
      readonly status: 'mfa_required'
      readonly mfaToken: string
      readonly methods: readonly string[]
    }
  | {
      readonly status: 'authenticated'
      readonly token: string
      readonly user: SvcPlusUserProfile
      readonly expiresAtMs: number | null
    }

export interface SvcPlusAuthenticatedResult {
  readonly status: 'authenticated'
  readonly token: string
  readonly user: SvcPlusUserProfile
  readonly expiresAtMs: number | null
}

export interface SvcPlusSessionPayload {
  readonly user: SvcPlusUserProfile
  readonly expiresAtMs: number | null
}
