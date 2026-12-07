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

export interface XWorkmateNativeBridge {
  pickDirectory?: (options?: PickDirectoryOptions) => Promise<string | null> | string | null
  openExternalUrl?: (url: string) => Promise<boolean | void> | boolean | void
  getPlatformInfo?: () => Promise<PlatformInfo> | PlatformInfo
  revealInFinder?: (path: string) => Promise<boolean | void> | boolean | void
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

export const nativeBridgeClient = Object.freeze({
  isNativeShellAvailable,
  pickDirectory,
  openExternalUrl,
  getPlatformInfo,
  revealInFinder,
})
