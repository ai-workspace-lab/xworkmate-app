export const DEFAULT_XCONNECT_CONTROLLER_URL = 'https://accounts.svc.plus'
export const DEFAULT_XCONNECT_BINARY = 'xconnect-one'

export interface XConnectOnePluginMetadata {
  readonly id: 'xconnect-one'
  readonly name: '@ai-workspace-lab/dsh-xconnect-one'
  readonly builtIn: true
  readonly removable: false
  readonly userToggleable: true
}

export interface XConnectOneStatus {
  readonly enabled: boolean
  readonly connected: boolean
  readonly binaryAvailable: boolean
  readonly binaryPath: string | null
  readonly controllerUrl: string
  readonly gatewayUrl: string
  readonly deviceIdPresent: boolean
  readonly lastCheckedAt: string | null
  readonly lastError: string | null
  readonly summary: string
  readonly metadata: XConnectOnePluginMetadata
}

export interface XConnectOneCommandResult {
  readonly exitCode: number
  readonly stdout: string
  readonly stderr: string
}

export interface XConnectOneDiagnoseResult {
  readonly ok: boolean
  readonly summary: string
  readonly details: string
  readonly checkedAt: string
}

export interface XConnectOneJoinInput {
  readonly gatewayUrl?: string
  readonly inviteToken?: string
}

export interface XConnectOneConfig {
  readonly enabled: boolean
  readonly controllerUrl: string
  readonly gatewayUrl: string
  readonly binaryPath?: string
  readonly commandTimeoutMs: number
}
