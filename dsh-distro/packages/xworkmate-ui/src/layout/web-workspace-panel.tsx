/**
 * Unified embedded web workspace panel for one-click sidebar switching between
 * Beakro (Guance Observability) and Slack inside XWorkmate.
 */
import { useEffect, useRef, useState, type FormEvent, type ReactElement } from 'react'
import {
  controlEmbeddedWebPane,
  hasEmbeddedWebPaneSupport,
  hideEmbeddedWebPane,
  openExternalUrl,
  showEmbeddedWebPane,
} from './native-bridge-client.js'

export type WebWorkspaceAppId = 'beakro' | 'slack'

export interface WebWorkspaceQuickLink {
  readonly id: string
  readonly labelZh: string
  readonly labelEn: string
  readonly url: string
}

export interface WebWorkspaceAppDefinition {
  readonly id: WebWorkspaceAppId
  readonly panelKey: string
  readonly labelZh: string
  readonly labelEn: string
  readonly defaultUrl: string
  readonly allowedHostSuffixes: readonly string[]
  readonly supportsIframe: boolean
  readonly quickLinks: readonly WebWorkspaceQuickLink[]
  readonly descriptionZh: string
  readonly descriptionEn: string
}

export const WEB_WORKSPACE_URLS_STORAGE_KEY = 'xworkmate.web-workspace.urls.v1'
export const WEB_WORKSPACE_NAVIGATE_EVENT = 'xworkmate:web-workspace-navigate'

export const WEB_WORKSPACE_APPS: readonly WebWorkspaceAppDefinition[] = Object.freeze([
  {
    id: 'beakro',
    panelKey: 'beakro-web',
    labelZh: 'Beakro 观测',
    labelEn: 'Beakro',
    defaultUrl: 'https://beakro.guance.com/',
    allowedHostSuffixes: ['guance.com'],
    supportsIframe: true,
    quickLinks: [
      { id: 'beakro-home', labelZh: 'Beakro 工作台', labelEn: 'Beakro Home', url: 'https://beakro.guance.com/' },
    ],
    descriptionZh: '观测云 Guance 监控指标、告警与 FinOps 账单控制台',
    descriptionEn: 'Guance Observability metrics, alerts, and FinOps billing console',
  },
  {
    id: 'slack',
    panelKey: 'slack-web',
    labelZh: 'Slack 协同',
    labelEn: 'Slack',
    defaultUrl: 'https://app.slack.com/client/T0CS4JEK4TA/C0CS9HY21HQ',
    allowedHostSuffixes: ['slack.com'],
    supportsIframe: false,
    quickLinks: [
      {
        id: 'slack-client',
        labelZh: 'Slack #finops',
        labelEn: 'Slack #finops',
        url: 'https://app.slack.com/client/T0CS4JEK4TA/C0CS9HY21HQ',
      },
      { id: 'slack-apps', labelZh: 'Slack Apps / Manifest', labelEn: 'Slack Apps / Manifest', url: 'https://api.slack.com/apps' },
    ],
    descriptionZh: 'Slack #finops 频道实时协作与审批 Thread 工作区',
    descriptionEn: 'Slack #finops collaboration and approval thread workspace',
  },
])

export function getWebWorkspaceApp(appId: WebWorkspaceAppId): WebWorkspaceAppDefinition {
  const match = WEB_WORKSPACE_APPS.find((item) => item.id === appId)
  if (!match) {
    throw new Error(`Unknown web workspace app id: ${String(appId)}`)
  }
  return match
}

export type ValidateWebWorkspaceUrlResult =
  | { readonly ok: true; readonly url: string }
  | { readonly ok: false; readonly error: string }

/**
 * Validates that a custom URL for [appId] is strictly `https://` without
 * embedded credentials and matches the app's allowlisted host suffixes.
 */
export function validateWebWorkspaceUrl(
  appId: WebWorkspaceAppId,
  rawUrl: string,
  locale: 'zh' | 'en' = 'zh',
): ValidateWebWorkspaceUrlResult {
  const isZh = locale === 'zh'
  const app = getWebWorkspaceApp(appId)
  const trimmed = rawUrl.trim()
  if (!trimmed) {
    return { ok: false, error: isZh ? '请输入有效的 HTTPS 地址。' : 'Please enter a valid HTTPS URL.' }
  }
  if (/[\s\x00-\x1F\x7F]/.test(trimmed)) {
    return {
      ok: false,
      error: isZh ? 'URL 不能包含空白或控制字符。' : 'URL must not contain whitespace or control characters.',
    }
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return { ok: false, error: isZh ? 'URL 格式无效。' : 'Malformed URL.' }
  }
  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: isZh ? '仅支持 https:// 安全地址。' : 'Only https:// URLs are allowed.',
    }
  }
  if (parsed.username || parsed.password) {
    return {
      ok: false,
      error: isZh ? 'URL 不允许包含内嵌账号密码。' : 'URLs must not include embedded credentials.',
    }
  }
  const host = parsed.hostname.toLowerCase()
  const hostAllowed = app.allowedHostSuffixes.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`),
  )
  if (!hostAllowed) {
    return {
      ok: false,
      error: isZh
        ? `域名 "${host}" 不在 ${app.labelZh} 允许列表（${app.allowedHostSuffixes.join(', ')}）内。`
        : `Host "${host}" is outside ${app.labelEn} allowlist (${app.allowedHostSuffixes.join(', ')}).`,
    }
  }
  return { ok: true, url: parsed.href }
}

function resolveBrowserStorage(
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null,
): Pick<Storage, 'getItem' | 'setItem'> | null {
  if (storage !== undefined) return storage
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function readStoredWebWorkspaceUrls(
  storage?: Pick<Storage, 'getItem'> | null,
): Partial<Record<WebWorkspaceAppId, string>> {
  const target = storage !== undefined ? storage : resolveBrowserStorage(undefined)
  if (!target) return {}
  try {
    const raw = target.getItem(WEB_WORKSPACE_URLS_STORAGE_KEY)
    if (!raw || !raw.trim()) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown>
    if (!parsed || typeof parsed !== 'object') return {}
    const out: Partial<Record<WebWorkspaceAppId, string>> = {}
    for (const app of WEB_WORKSPACE_APPS) {
      const candidate = parsed[app.id]
      if (typeof candidate === 'string') {
        const validated = validateWebWorkspaceUrl(app.id, candidate)
        if (validated.ok) {
          out[app.id] = validated.url
        }
      }
    }
    return out
  } catch {
    return {}
  }
}

export function writeStoredWebWorkspaceUrl(
  appId: WebWorkspaceAppId,
  url: string,
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null,
): boolean {
  const validated = validateWebWorkspaceUrl(appId, url)
  if (!validated.ok) return false
  const target = storage !== undefined ? storage : resolveBrowserStorage(undefined)
  if (!target) return false
  try {
    const current = readStoredWebWorkspaceUrls(target)
    const next = { ...current, [appId]: validated.url }
    target.setItem(WEB_WORKSPACE_URLS_STORAGE_KEY, JSON.stringify(next))
    return true
  } catch {
    return false
  }
}

/**
 * Validates, persists, and broadcasts an in-sidebar web navigation request for
 * `beakro` or `slack` so Scenario Detail / Quick Actions can open URLs directly
 * inside the XWorkmate sidebar pane.
 */
export function requestWebWorkspaceNavigation(
  appId: WebWorkspaceAppId,
  url: string,
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null,
): boolean {
  const validated = validateWebWorkspaceUrl(appId, url)
  if (!validated.ok) return false
  writeStoredWebWorkspaceUrl(appId, validated.url, storage)
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      const event =
        typeof CustomEvent === 'function'
          ? new CustomEvent(WEB_WORKSPACE_NAVIGATE_EVENT, { detail: { appId, url: validated.url } })
          : ({ type: WEB_WORKSPACE_NAVIGATE_EVENT } as unknown as Event)
      window.dispatchEvent(event)
    } catch {
      // Ignore event dispatch errors in restricted environments.
    }
  }
  return true
}

export interface WebWorkspacePanelProps {
  readonly appId: WebWorkspaceAppId
  readonly locale?: 'zh' | 'en'
  readonly onSwitchApp?: (nextAppId: WebWorkspaceAppId) => void
  readonly onBackToChat?: () => void
  readonly storage?: Pick<Storage, 'getItem' | 'setItem'> | null
}

export function WebWorkspacePanel({
  appId,
  locale = 'zh',
  onSwitchApp,
  onBackToChat,
  storage,
}: WebWorkspacePanelProps): ReactElement {
  const isZh = locale === 'zh'
  const app = getWebWorkspaceApp(appId)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)

  const [activeUrl, setActiveUrl] = useState<string>(() => {
    const stored = readStoredWebWorkspaceUrls(storage)
    return stored[appId] ?? app.defaultUrl
  })
  const [urlDraft, setUrlDraft] = useState<string>(activeUrl)
  const [urlError, setUrlError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState<number>(0)

  const nativeSupported = hasEmbeddedWebPaneSupport()

  useEffect(() => {
    const stored = readStoredWebWorkspaceUrls(storage)
    const nextUrl = stored[appId] ?? app.defaultUrl
    setActiveUrl(nextUrl)
    setUrlDraft(nextUrl)
    setUrlError(null)
  }, [app.defaultUrl, appId, storage])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return undefined
    }
    const onNavigate = (event: Event): void => {
      const detail = (event as CustomEvent<{ appId?: WebWorkspaceAppId; url?: string }>).detail
      if (!detail || detail.appId !== appId || typeof detail.url !== 'string') return
      const check = validateWebWorkspaceUrl(appId, detail.url, locale)
      if (!check.ok) return
      setUrlError(null)
      setActiveUrl(check.url)
      setUrlDraft(check.url)
      if (nativeSupported) {
        void controlEmbeddedWebPane({ id: appId, action: 'navigate', url: check.url })
      } else {
        setReloadNonce((n) => n + 1)
      }
    }
    window.addEventListener(WEB_WORKSPACE_NAVIGATE_EVENT, onNavigate)
    return () => {
      window.removeEventListener(WEB_WORKSPACE_NAVIGATE_EVENT, onNavigate)
    }
  }, [appId, locale, nativeSupported])

  useEffect(() => {
    if (!nativeSupported) return undefined

    const syncBounds = (): void => {
      const el = viewportRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height) || rect.width <= 0 || rect.height <= 0) {
        return
      }
      void showEmbeddedWebPane({
        id: appId,
        url: activeUrl,
        left: Math.max(0, Math.round(rect.left)),
        top: Math.max(0, Math.round(rect.top)),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      })
    }

    syncBounds()

    let resizeObserver: ResizeObserver | undefined
    if (typeof ResizeObserver === 'function' && viewportRef.current) {
      resizeObserver = new ResizeObserver(() => {
        syncBounds()
      })
      resizeObserver.observe(viewportRef.current)
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', syncBounds)
    }

    return () => {
      resizeObserver?.disconnect()
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('resize', syncBounds)
      }
      void hideEmbeddedWebPane()
    }
  }, [activeUrl, appId, nativeSupported])

  const handleNavigateSubmit = (event: FormEvent): void => {
    event.preventDefault()
    const check = validateWebWorkspaceUrl(appId, urlDraft, locale)
    if (!check.ok) {
      setUrlError(check.error)
      return
    }
    setUrlError(null)
    setActiveUrl(check.url)
    setUrlDraft(check.url)
    writeStoredWebWorkspaceUrl(appId, check.url, storage)
    if (nativeSupported) {
      void controlEmbeddedWebPane({ id: appId, action: 'navigate', url: check.url })
    } else {
      setReloadNonce((n) => n + 1)
    }
  }

  const handleResetDefault = (): void => {
    setUrlError(null)
    setActiveUrl(app.defaultUrl)
    setUrlDraft(app.defaultUrl)
    writeStoredWebWorkspaceUrl(appId, app.defaultUrl, storage)
    if (nativeSupported) {
      void controlEmbeddedWebPane({ id: appId, action: 'navigate', url: app.defaultUrl })
    } else {
      setReloadNonce((n) => n + 1)
    }
  }

  const handleQuickLink = (targetUrl: string): void => {
    const check = validateWebWorkspaceUrl(appId, targetUrl, locale)
    if (!check.ok) {
      setUrlError(check.error)
      return
    }
    setUrlError(null)
    setActiveUrl(check.url)
    setUrlDraft(check.url)
    writeStoredWebWorkspaceUrl(appId, check.url, storage)
    if (nativeSupported) {
      void controlEmbeddedWebPane({ id: appId, action: 'navigate', url: check.url })
    } else {
      setReloadNonce((n) => n + 1)
    }
  }

  const handleControl = (action: 'reload' | 'goBack' | 'goForward'): void => {
    if (nativeSupported) {
      void controlEmbeddedWebPane({ id: appId, action })
      return
    }
    if (action === 'reload') {
      setReloadNonce((n) => n + 1)
    }
  }

  return (
    <section
      className="xw-web-pane-shell"
      data-xw-panel={app.panelKey}
      data-xw-web-pane={app.id}
    >
      <header className="xw-web-pane-toolbar" data-xw-web-pane-toolbar={app.id}>
        <div className="xw-web-pane-switcher" role="tablist" aria-label={isZh ? '外部 Web 工作区切换' : 'Web Workspace Switcher'}>
          {WEB_WORKSPACE_APPS.map((item) => {
            const active = item.id === appId
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`xw-filter-pill${active ? ' is-active' : ''}`}
                data-xw-web-switch={item.id}
                onClick={() => {
                  if (!active) {
                    onSwitchApp?.(item.id)
                  }
                }}
              >
                {isZh ? item.labelZh : item.labelEn}
              </button>
            )
          })}
          {app.quickLinks.map((link) => (
            <button
              key={link.id}
              type="button"
              className="xw-chip-btn"
              data-xw-web-quicklink={link.id}
              onClick={() => handleQuickLink(link.url)}
            >
              {isZh ? link.labelZh : link.labelEn}
            </button>
          ))}
          {onBackToChat && (
            <button
              type="button"
              className="xw-chip-btn"
              data-xw-web-back-chat="true"
              onClick={onBackToChat}
            >
              {isZh ? '← 返回对话' : '← Back to Chat'}
            </button>
          )}
        </div>

        <div className="xw-web-pane-nav-controls">
          <button
            type="button"
            className="xw-chip-btn"
            data-xw-web-back={app.id}
            title={isZh ? '后退' : 'Back'}
            onClick={() => handleControl('goBack')}
          >
            ‹
          </button>
          <button
            type="button"
            className="xw-chip-btn"
            data-xw-web-forward={app.id}
            title={isZh ? '前进' : 'Forward'}
            onClick={() => handleControl('goForward')}
          >
            ›
          </button>
          <button
            type="button"
            className="xw-chip-btn"
            data-xw-web-reload={app.id}
            title={isZh ? '刷新' : 'Reload'}
            onClick={() => handleControl('reload')}
          >
            ↻
          </button>
        </div>

        <form className="xw-web-pane-url-form" onSubmit={handleNavigateSubmit}>
          <input
            type="url"
            className="xw-catalog-search xw-web-pane-url-input"
            data-xw-web-url-input={app.id}
            value={urlDraft}
            aria-label={isZh ? `${app.labelZh} 地址` : `${app.labelEn} URL`}
            onChange={(event) => {
              setUrlDraft(event.target.value)
              if (urlError) setUrlError(null)
            }}
          />
          <button
            type="submit"
            className="xw-chip-btn"
            data-xw-web-go={app.id}
          >
            {isZh ? '打开' : 'Go'}
          </button>
          <button
            type="button"
            className="xw-chip-btn"
            data-xw-web-reset={app.id}
            onClick={handleResetDefault}
          >
            {isZh ? '默认' : 'Reset'}
          </button>
          <button
            type="button"
            className="xw-chip-btn"
            data-xw-web-external={app.id}
            onClick={() => {
              void openExternalUrl(activeUrl)
            }}
          >
            {isZh ? '浏览器打开 ↗' : 'Open External ↗'}
          </button>
        </form>
      </header>

      {urlError && (
        <div className="xw-web-pane-error" role="alert" data-xw-web-url-error={app.id}>
          {urlError}
        </div>
      )}

      <div
        ref={viewportRef}
        className="xw-web-pane-viewport"
        data-xw-web-pane-viewport={app.id}
        data-xw-web-native={nativeSupported ? 'true' : 'false'}
      >
        {nativeSupported ? (
          <div className="xw-web-pane-native-placeholder" data-xw-web-native-host={app.id}>
            <div className="xw-web-pane-fallback-title">
              {isZh ? `${app.labelZh} 原生内嵌窗口已挂载` : `${app.labelEn} Native Embedded Pane Active`}
            </div>
            <p className="xw-web-pane-fallback-desc">{activeUrl}</p>
          </div>
        ) : app.supportsIframe ? (
          <iframe
            ref={iframeRef}
            key={`${app.id}:${reloadNonce}:${activeUrl}`}
            src={activeUrl}
            title={isZh ? app.labelZh : app.labelEn}
            className="xw-web-pane-iframe"
            data-xw-web-iframe={app.id}
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="xw-web-pane-fallback-card" data-xw-web-fallback={app.id}>
            <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 600 }}>
              {isZh ? app.labelZh : app.labelEn}
            </h3>
            <p className="xw-web-pane-fallback-desc">
              {isZh
                ? 'Slack Web（app.slack.com）启用了 X-Frame-Options: SAMEORIGIN，纯浏览器 iframe 无法直接嵌入。在 XWorkmate 桌面端将通过原生隔离 WebView 直接内嵌显示；当前环境可点击下方按钮在浏览器打开。'
                : 'Slack Web (app.slack.com) enforces X-Frame-Options: SAMEORIGIN and blocks browser iframes. XWorkmate Desktop embeds it natively via an isolated WebView; in browser mode, open it externally below.'}
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                className="xw-scenario-btn-primary"
                data-xw-web-fallback-open={app.id}
                onClick={() => {
                  void openExternalUrl(activeUrl)
                }}
              >
                {isZh ? '在浏览器中打开 Slack ↗' : 'Open Slack in Browser ↗'}
              </button>
              {onSwitchApp && (
                <button
                  type="button"
                  className="xw-chip-btn"
                  data-xw-web-fallback-switch="beakro"
                  onClick={() => onSwitchApp('beakro')}
                >
                  {isZh ? '切换到 Beakro 观测' : 'Switch to Beakro'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
