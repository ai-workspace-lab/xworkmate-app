/**
 * Clean wrapper over `window.xworkmateNative` (injected when running inside the
 * XWorkmate Flutter desktop shell) with safe browser fallbacks when absent.
 */

export interface PickDirectoryOptions {
  readonly title?: string
  readonly initialPath?: string
}

export interface PlatformInfo {
  readonly platform: 'darwin' | 'win32' | 'linux' | 'web'
  readonly arch: string
  readonly isNativeShell: boolean
  readonly appVersion?: string
  readonly osVersion?: string
}

export type EmbeddedWebPaneId = 'beakro' | 'slack'

export type EmbeddedWebPaneAction = 'reload' | 'goBack' | 'goForward' | 'navigate'

export interface EmbeddedWebPaneShowParams {
  readonly id: EmbeddedWebPaneId
  readonly url: string
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

export interface EmbeddedWebPaneControlParams {
  readonly id: EmbeddedWebPaneId
  readonly action: EmbeddedWebPaneAction
  readonly url?: string
}

export interface XWorkmateNativeBridge {
  pickDirectory?: (options?: PickDirectoryOptions) => Promise<string | null> | string | null
  openExternalUrl?: (url: string) => Promise<boolean | void> | boolean | void
  getPlatformInfo?: () => Promise<PlatformInfo> | PlatformInfo
  revealInFinder?: (path: string) => Promise<boolean | void> | boolean | void
  showEmbeddedWebPane?: (params: EmbeddedWebPaneShowParams) => Promise<{ readonly shown?: boolean } | boolean | void>
  hideEmbeddedWebPane?: () => Promise<{ readonly hidden?: boolean } | boolean | void>
  controlEmbeddedWebPane?: (params: EmbeddedWebPaneControlParams) => Promise<{ readonly handled?: boolean } | boolean | void>
}

interface DirectoryPickerWindow {
  xworkmateNative?: XWorkmateNativeBridge
  showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<{ name: string }>
  open?: (url?: string, target?: string, features?: string) => unknown
}

function getBridgeWindow(): DirectoryPickerWindow | undefined {
  if (typeof window === 'undefined') return undefined
  return window as unknown as DirectoryPickerWindow
}

/**
 * Returns true when running inside the Flutter desktop shell with `window.xworkmateNative`.
 */
export function isNativeShellAvailable(): boolean {
  const win = getBridgeWindow()
  return win?.xworkmateNative !== undefined && win.xworkmateNative !== null
}

/**
 * Pick a workspace directory via Flutter native dialog, falling back to the
 * browser File System Access API (`showDirectoryPicker`) or `null` when unavailable.
 */
export async function pickDirectory(options?: PickDirectoryOptions): Promise<string | null> {
  const win = getBridgeWindow()
  const nativePick = win?.xworkmateNative?.pickDirectory
  if (typeof nativePick === 'function') {
    const result = await nativePick(options)
    return typeof result === 'string' && result.trim().length > 0 ? result.trim() : null
  }

  if (typeof win?.showDirectoryPicker === 'function') {
    try {
      const handle = await win.showDirectoryPicker({ mode: 'readwrite' })
      return typeof handle?.name === 'string' && handle.name.trim().length > 0
        ? handle.name.trim()
        : null
    } catch {
      return null
    }
  }

  return null
}

/**
 * Open an `http:` or `https:` URL in the host OS browser (native shell) or a new tab.
 */
export async function openExternalUrl(rawUrl: string): Promise<boolean> {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    return false
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false
  }

  const win = getBridgeWindow()
  const nativeOpen = win?.xworkmateNative?.openExternalUrl
  if (typeof nativeOpen === 'function') {
    const res = await nativeOpen(parsed.href)
    return res !== false
  }

  if (typeof win?.open === 'function') {
    win.open(parsed.href, '_blank', 'noopener,noreferrer')
    return true
  }

  return false
}

function inferBrowserPlatform(): PlatformInfo['platform'] {
  if (typeof navigator === 'undefined') return 'web'
  const ua = `${navigator.platform ?? ''} ${navigator.userAgent ?? ''}`.toLowerCase()
  if (ua.includes('mac')) return 'darwin'
  if (ua.includes('win')) return 'win32'
  if (ua.includes('linux')) return 'linux'
  return 'web'
}

/**
 * Query host platform metadata via native shell, or infer safely from browser globals.
 */
export async function getPlatformInfo(): Promise<PlatformInfo> {
  const win = getBridgeWindow()
  const nativeInfo = win?.xworkmateNative?.getPlatformInfo
  if (typeof nativeInfo === 'function') {
    const info = await nativeInfo()
    return {
      ...info,
      isNativeShell: true,
    }
  }

  return {
    platform: inferBrowserPlatform(),
    arch: 'unknown',
    isNativeShell: false,
  }
}

/**
 * Reveal a local file or directory in Finder / Explorer when running in the native shell.
 * Returns `false` safely in standard browser environments.
 */
export async function revealInFinder(targetPath: string): Promise<boolean> {
  if (typeof targetPath !== 'string' || targetPath.trim().length === 0) {
    return false
  }

  const win = getBridgeWindow()
  const nativeReveal = win?.xworkmateNative?.revealInFinder
  if (typeof nativeReveal === 'function') {
    const res = await nativeReveal(targetPath.trim())
    return res !== false
  }

  return false
}

/**
 * Returns true when running inside the Flutter desktop shell with embedded web pane support.
 */
export function hasEmbeddedWebPaneSupport(): boolean {
  const win = getBridgeWindow()
  const bridge = win?.xworkmateNative
  return Boolean(
    bridge &&
      typeof bridge.showEmbeddedWebPane === 'function' &&
      typeof bridge.hideEmbeddedWebPane === 'function' &&
      typeof bridge.controlEmbeddedWebPane === 'function',
  )
}

/**
 * Show or reposition a warm native embedded web pane (`beakro` or `slack`).
 */
export async function showEmbeddedWebPane(params: EmbeddedWebPaneShowParams): Promise<boolean> {
  const win = getBridgeWindow()
  const fn = win?.xworkmateNative?.showEmbeddedWebPane
  if (typeof fn !== 'function') {
    return false
  }
  const res = await fn(params)
  if (typeof res === 'boolean') return res
  if (res && typeof res === 'object' && 'shown' in res) {
    return res.shown !== false
  }
  return true
}

/**
 * Hide any active native embedded web pane while keeping its session warm.
 */
export async function hideEmbeddedWebPane(): Promise<boolean> {
  const win = getBridgeWindow()
  const fn = win?.xworkmateNative?.hideEmbeddedWebPane
  if (typeof fn !== 'function') {
    return false
  }
  const res = await fn()
  if (typeof res === 'boolean') return res
  if (res && typeof res === 'object' && 'hidden' in res) {
    return res.hidden !== false
  }
  return true
}

/**
 * Dispatch reload / back / forward / navigate actions to a native embedded web pane.
 */
export async function controlEmbeddedWebPane(params: EmbeddedWebPaneControlParams): Promise<boolean> {
  const win = getBridgeWindow()
  const fn = win?.xworkmateNative?.controlEmbeddedWebPane
  if (typeof fn !== 'function') {
    return false
  }
  const res = await fn(params)
  if (typeof res === 'boolean') return res
  if (res && typeof res === 'object' && 'handled' in res) {
    return res.handled !== false
  }
  return true
}

export const nativeBridgeClient = Object.freeze({
  isNativeShellAvailable,
  hasEmbeddedWebPaneSupport,
  pickDirectory,
  openExternalUrl,
  getPlatformInfo,
  revealInFinder,
  showEmbeddedWebPane,
  hideEmbeddedWebPane,
  controlEmbeddedWebPane,
})
