/**
 * XWorkmate lightweight left-column + center-column shell, navigation mapping,
 * session grouping, top bar, and composer toolbar alignment on top of DSH Cordis slots.
 *
 * Right-hand workbench drawer is delegated exclusively to `dsh-better-sidebar`
 * (no custom file tree, terminal, git panel, or detail drawer is rendered here).
 */
import { useEffect, useMemo, useState, type ReactElement, type ReactNode } from 'react'
import { XWorkmateBrandMark } from '@ai-workspace-lab/xworkmate-ui-brand'

export const SIDEBAR_DEFAULT_WIDTH = 280
export const SIDEBAR_MIN_WIDTH = 264
export const SIDEBAR_MAX_WIDTH = 420
export const SIDEBAR_COLLAPSED_WIDTH = 0
export const PREFERRED_WORKBENCH_SIDEBAR = 'dsh-better-sidebar' as const

export type PrimaryNavId = 'workbench' | 'new-conversation' | 'bot-team' | 'schedules'

export interface NavEntryDefinition {
  readonly id: PrimaryNavId
  readonly labelZh: string
  readonly labelEn: string
  /** DSH main-slot key (`null` focuses the conversation panel). */
  readonly panelId: string | null
  readonly pluginTarget: string
  readonly shortcutHint?: string
}

/**
 * Canonical 4 primary navigation entries matching the XWorkmate sidebar screenshot
 * and mapped to real DSH panels.
 */
export const XWORKMATE_NAV_ITEMS: readonly NavEntryDefinition[] = Object.freeze([
  {
    id: 'workbench',
    labelZh: '工作台',
    labelEn: 'Workbench',
    panelId: 'workbench',
    pluginTarget: '@linxin666/dsh-client-ui-task-board',
  },
  {
    id: 'new-conversation',
    labelZh: '新对话',
    labelEn: 'New conversation',
    panelId: null,
    pluginTarget: '@deepseek-ai/dsh-client-ui-conversation',
    shortcutHint: 'Mod+N',
  },
  {
    id: 'bot-team',
    labelZh: 'Bot 团队',
    labelEn: 'Bot team',
    panelId: 'bot-team',
    pluginTarget: '@nanmicoder/dsh-agent-teams',
  },
  {
    id: 'schedules',
    labelZh: '定时任务',
    labelEn: 'Scheduled tasks',
    panelId: 'schedules',
    pluginTarget: '@deepseek-ai/dsh-client-ui-schedule',
  },
])

export type SessionExecutionGroupId = 'local' | 'gateway' | 'remote'

export interface SessionGroupMeta {
  readonly id: SessionExecutionGroupId
  readonly label: string
  readonly labelZh: string
}

export const XWORKMATE_SESSION_GROUPS: readonly SessionGroupMeta[] = Object.freeze([
  { id: 'local', label: 'Local DSH', labelZh: 'Local DSH' },
  { id: 'gateway', label: 'bridge.svc.plus Gateway', labelZh: 'bridge.svc.plus Gateway' },
  { id: 'remote', label: 'ds-harness-remote', labelZh: 'ds-harness-remote' },
])

export interface SidebarSessionItem {
  readonly id: string
  readonly title: string
  readonly preview?: string
  readonly group: SessionExecutionGroupId
  readonly updatedAt?: number
  readonly pending?: boolean
}

export type TranscriptRenderMode = 'rendered' | 'raw' | 'compact'

export interface RemoteServiceStatus {
  readonly id: 'local' | 'bridge' | 'aiDesktop' | 'xconnectOne'
  readonly label: string
  readonly endpoint: string
  readonly connected: boolean
}

export const BUILT_IN_PLUGIN_POLICY = Object.freeze({
  defaultEnabled: true,
  userToggleable: true,
  removable: false,
} as const)

export function isBuiltInPluginRemovable(plugin: {
  readonly builtIn?: boolean
  readonly removable?: boolean
}): boolean {
  if (plugin.builtIn === true || plugin.removable === false) {
    return false
  }
  return true
}

export interface NavActionHandlers {
  selectPanel: (panelId: string | null) => void
  startSession?: () => void
  openAgentTeams?: () => void
  toggleTaskBoard?: () => void
}

export interface BetterSidebarToggleTarget {
  betterSidebar?: {
    openTab?: (tab: { kind: string }) => void
    toggle?: () => void
    isExpanded?: () => boolean
  }
  sidebarRight?: {
    isExpanded?: () => boolean
    toggle?: () => void
    openTab?: (kind: string, options?: Record<string, unknown>) => void
    close?: () => void
  }
  layout?: {
    openRightbar: (track: boolean, fullscreen: boolean) => void
    closeRightbar: () => void
  }
}

/**
 * Route workbench/drawer toggles directly to `dsh-better-sidebar` (via
 * `betterSidebar` / `sidebarRight` / `ctx.layout` without any legacy custom drawer).
 */
export function toggleBetterSidebarDrawer(target: BetterSidebarToggleTarget): 'opened' | 'closed' | 'toggled' {
  if (target.betterSidebar?.toggle) {
    target.betterSidebar.toggle()
    return 'toggled'
  }
  if (target.sidebarRight?.toggle) {
    target.sidebarRight.toggle()
    return 'toggled'
  }
  if (target.sidebarRight?.isExpanded?.()) {
    target.sidebarRight.close?.()
    target.layout?.closeRightbar()
    return 'closed'
  }
  if (target.betterSidebar?.openTab) {
    target.betterSidebar.openTab({ kind: 'files' })
  } else if (target.sidebarRight?.openTab) {
    target.sidebarRight.openTab('files')
  }
  target.layout?.openRightbar(true, false)
  return 'opened'
}

/** Clamp sidebar width within XWorkmate/DSH [264, 420] px bounds. */
export function clampSidebarWidth(widthPx: number): number {
  if (!Number.isFinite(widthPx)) return SIDEBAR_DEFAULT_WIDTH
  return Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, Math.round(widthPx)))
}

/**
 * Execute the real DSH panel/session action corresponding to one of the 4
 * primary sidebar navigation entries.
 */
export function dispatchNavAction(navId: PrimaryNavId, handlers: NavActionHandlers): NavEntryDefinition {
  const entry = XWORKMATE_NAV_ITEMS.find((item) => item.id === navId)
  if (!entry) {
    throw new Error(`Unknown XWorkmate primary nav id: ${String(navId)}`)
  }

  switch (entry.id) {
    case 'workbench':
      handlers.selectPanel(entry.panelId)
      handlers.toggleTaskBoard?.()
      break
    case 'new-conversation':
      handlers.selectPanel(null)
      handlers.startSession?.()
      break
    case 'bot-team':
      handlers.selectPanel(entry.panelId)
      handlers.openAgentTeams?.()
      break
    case 'schedules':
      handlers.selectPanel(entry.panelId)
      break
  }

  return entry
}

/** Filter and group sidebar sessions into Local DSH / bridge.svc.plus / ds-harness-remote. */
export function filterAndGroupSessions(
  sessions: readonly SidebarSessionItem[],
  query: string,
): readonly { group: SessionGroupMeta; items: readonly SidebarSessionItem[] }[] {
  const needle = query.trim().toLowerCase()
  const filtered = needle.length === 0
    ? sessions
    : sessions.filter((item) =>
        `${item.title}\n${item.preview ?? ''}\n${item.id}`.toLowerCase().includes(needle),
      )

  return XWORKMATE_SESSION_GROUPS.map((group) => ({
    group,
    items: filtered.filter((item) => item.group === group.id),
  }))
}

export interface XWorkmateShellProps {
  readonly locale?: 'zh' | 'en'
  readonly sidebarWidth?: number
  readonly sidebarCollapsed?: boolean
  readonly onToggleSidebar?: () => void
  readonly activeNavId?: PrimaryNavId
  readonly onSelectNav?: (navId: PrimaryNavId) => void
  readonly sessions?: readonly SidebarSessionItem[]
  readonly currentSessionId?: string
  readonly onSelectSession?: (sessionId: string) => void
  readonly onCreateTask?: () => void
  readonly onDejaRecall?: (query: string) => void
  readonly accountStatus?: {
    readonly signedIn: boolean
    readonly displayName?: string
    readonly domain?: string
  }
  readonly onOpenSettings?: () => void
  readonly onRunWorkflow?: () => void
  readonly transcriptMode?: TranscriptRenderMode
  readonly onTranscriptModeChange?: (mode: TranscriptRenderMode) => void
  readonly connectionLabel?: string
  readonly connected?: boolean
  readonly serviceStatuses?: readonly RemoteServiceStatus[]
  readonly betterSidebarOpen?: boolean
  readonly onToggleBetterSidebar?: () => void
  readonly composerFooterSlot?: ReactNode
  readonly children?: ReactNode
}

export const DEFAULT_SERVICES: readonly RemoteServiceStatus[] = [
  { id: 'local', label: 'Local DSH Host', endpoint: '127.0.0.1', connected: true },
  { id: 'xconnectOne', label: 'XConnect-One Overlay', endpoint: 'https://accounts.svc.plus', connected: false },
  { id: 'bridge', label: 'Gateway Bridge', endpoint: 'https://bridge.svc.plus', connected: true },
  { id: 'aiDesktop', label: 'Remote Desktop', endpoint: 'https://ai-desktop.svc.plus', connected: false },
]

export function XWorkmateShell({
  locale = 'zh',
  sidebarWidth = SIDEBAR_DEFAULT_WIDTH,
  sidebarCollapsed = false,
  onToggleSidebar,
  activeNavId = 'new-conversation',
  onSelectNav,
  sessions = [],
  currentSessionId,
  onSelectSession,
  onCreateTask,
  onDejaRecall,
  accountStatus = { signedIn: false, displayName: '本地操作员', domain: 'accounts.svc.plus' },
  onOpenSettings,
  onRunWorkflow,
  transcriptMode = 'rendered',
  onTranscriptModeChange,
  connectionLabel = '已连接 · 127.0.0.1',
  connected = true,
  serviceStatuses = DEFAULT_SERVICES,
  betterSidebarOpen = false,
  onToggleBetterSidebar,
  composerFooterSlot,
  children,
}: XWorkmateShellProps): ReactElement {
  const [searchQuery, setSearchQuery] = useState('')
  const [statusPopoverOpen, setStatusPopoverOpen] = useState(false)
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (typeof window === 'undefined' || !onToggleSidebar) return
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'b') {
        event.preventDefault()
        onToggleSidebar()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onToggleSidebar])

  const resolvedSidebarWidth = sidebarCollapsed ? SIDEBAR_COLLAPSED_WIDTH : clampSidebarWidth(sidebarWidth)
  const groupedSessions = useMemo(() => filterAndGroupSessions(sessions, searchQuery), [sessions, searchQuery])

  const triggerDejaRecall = (): void => {
    const cleaned = searchQuery.replace(/^\/deja\s*/i, '').trim()
    onDejaRecall?.(cleaned)
  }

  return (
    <div
      className="xw-shell"
      data-xw-shell="true"
      data-preferred-workbench-sidebar={PREFERRED_WORKBENCH_SIDEBAR}
      data-sidebar-collapsed={sidebarCollapsed ? 'true' : 'false'}
      style={{
        gridTemplateColumns: `${resolvedSidebarWidth}px minmax(400px, 1fr)`,
      }}
    >
      {!sidebarCollapsed && (
        <aside className="xw-sidebar" aria-label="XWorkmate Sidebar">
          <div className="xw-sidebar-header">
            <span className="xw-sidebar-brand">
              <XWorkmateBrandMark size={20} />
              <span>XWorkmate</span>
            </span>
            <button
              type="button"
              className="xw-icon-button"
              aria-label={locale === 'zh' ? '收起侧边栏 (Mod+B)' : 'Collapse sidebar (Mod+B)'}
              data-xw-sidebar-toggle="true"
              onClick={onToggleSidebar}
            >
              ◧
            </button>
          </div>

          <div className="xw-search-box">
            <input
              type="search"
              className="xw-search-input"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (searchQuery.startsWith('/deja') || searchQuery.trim().length > 0)) {
                  triggerDejaRecall()
                }
              }}
              placeholder={locale === 'zh' ? '搜索任务' : 'Search tasks'}
              aria-label={locale === 'zh' ? '搜索任务' : 'Search tasks'}
            />
            {onDejaRecall && (
              <button
                type="button"
                className="xw-search-deja-btn"
                title="dsh-deja /deja recall"
                onClick={triggerDejaRecall}
              >
                /deja
              </button>
            )}
          </div>

          <nav className="xw-nav-list" aria-label="Primary Navigation">
            {XWORKMATE_NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className="xw-nav-item"
                data-nav-id={item.id}
                data-active={activeNavId === item.id ? 'true' : 'false'}
                onClick={() => onSelectNav?.(item.id)}
              >
                <span>{locale === 'zh' ? item.labelZh : item.labelEn}</span>
              </button>
            ))}
          </nav>

          <div className="xw-sessions-header">
            <span>{locale === 'zh' ? '任务' : 'Tasks'}</span>
            <button
              type="button"
              className="xw-icon-button"
              aria-label={locale === 'zh' ? '新建任务' : 'New task'}
              onClick={onCreateTask}
            >
              +
            </button>
          </div>

          <div className="xw-sessions-scroll">
            {groupedSessions.map(({ group, items }) => {
              const isCollapsed = collapsedGroups[group.id] === true
              return (
                <div key={group.id} data-session-group={group.id}>
                  <button
                    type="button"
                    className="xw-group-header"
                    onClick={() =>
                      setCollapsedGroups((prev) => ({ ...prev, [group.id]: !isCollapsed }))
                    }
                  >
                    <span>{group.label}</span>
                    <span>{items.length}</span>
                  </button>
                  {!isCollapsed &&
                    items.map((session) => (
                      <button
                        key={session.id}
                        type="button"
                        className="xw-session-row"
                        data-current={session.id === currentSessionId ? 'true' : 'false'}
                        onClick={() => onSelectSession?.(session.id)}
                      >
                        <span style={{ fontSize: 13, fontWeight: 500 }}>{session.title}</span>
                        {session.preview && (
                          <span style={{ fontSize: 11, color: 'var(--xw-text-muted, #98A1B2)' }}>
                            {session.preview}
                          </span>
                        )}
                      </button>
                    ))}
                </div>
              )
            })}
          </div>

          <div className="xw-sidebar-footer">
            <span className="xw-auth-pill" data-xw-auth-status={accountStatus.signedIn ? 'signed-in' : 'local'}>
              <span className="xw-status-dot" data-connected={accountStatus.signedIn ? 'true' : 'false'} />
              <span>{accountStatus.domain ?? 'accounts.svc.plus'}</span>
            </span>
            <button
              type="button"
              className="xw-chip-btn"
              data-xw-settings-trigger="true"
              onClick={onOpenSettings}
            >
              {accountStatus.displayName ?? '本地操作员'}
            </button>
          </div>
        </aside>
      )}

      <main className="xw-center-col">
        <header className="xw-topbar">
          <div className="xw-topbar-left">
            {sidebarCollapsed && (
              <button
                type="button"
                className="xw-icon-button"
                aria-label={locale === 'zh' ? '展开侧边栏 (Mod+B)' : 'Expand sidebar (Mod+B)'}
                data-xw-sidebar-reopen="true"
                onClick={onToggleSidebar}
              >
                ◧
              </button>
            )}
            <button
              type="button"
              className="xw-chip-btn"
              data-xw-workflow-btn="true"
              onClick={onRunWorkflow}
            >
              {locale === 'zh' ? '对话工作流' : 'Conversation workflow'}
            </button>
          </div>

          <div className="xw-topbar-right">
            <select
              aria-label={locale === 'zh' ? '渲染模式' : 'Transcript mode'}
              className="xw-chip-btn"
              value={transcriptMode}
              onChange={(event) => onTranscriptModeChange?.(event.target.value as TranscriptRenderMode)}
            >
              <option value="rendered">{locale === 'zh' ? '渲染' : 'Rendered'}</option>
              <option value="raw">{locale === 'zh' ? '原始' : 'Raw'}</option>
              <option value="compact">{locale === 'zh' ? '精简' : 'Compact'}</option>
            </select>

            <div className="xw-popover">
              <button
                type="button"
                className="xw-connection-pill"
                aria-expanded={statusPopoverOpen}
                data-xw-connection-pill="true"
                onClick={() => setStatusPopoverOpen((prev) => !prev)}
              >
                <span className="xw-status-dot" data-connected={connected ? 'true' : 'false'} />
                <span>{connectionLabel}</span>
              </button>
              {statusPopoverOpen && (
                <div className="xw-popover-panel" role="dialog" aria-label="Service Status">
                  {serviceStatuses.map((svc) => (
                    <div
                      key={svc.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '4px 0',
                        fontSize: 12,
                      }}
                    >
                      <span>{svc.label}</span>
                      <span style={{ color: svc.connected ? '#34A853' : '#98A1B2' }}>
                        {svc.endpoint}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              className="xw-icon-button"
              aria-label={locale === 'zh' ? '打开工作台侧栏 (dsh-better-sidebar)' : 'Toggle dsh-better-sidebar'}
              aria-expanded={betterSidebarOpen}
              data-xw-right-drawer-toggle="dsh-better-sidebar"
              onClick={onToggleBetterSidebar}
            >
              ◨
            </button>
          </div>
        </header>

        <div className="xw-main-body">{children}</div>

        {composerFooterSlot && <div className="xw-composer-bar">{composerFooterSlot}</div>}
      </main>
    </div>
  )
}
