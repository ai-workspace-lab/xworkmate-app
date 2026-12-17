/** XWorkmate navigation, Bot Team panel, Scenario Catalog, and the session terminal entry. */
import {
  createElement,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from 'react'
import {
  CURATED_AGENT_TEAM_SCENARIOS,
  createAgentTeamScenarioCatalogRegistry,
  readPinnedScenarioIds,
  togglePinnedScenarioId,
  writePinnedScenarioIds,
  type AgentTeamScenarioCatalogRegistry,
  type AgentTeamScenarioTemplate,
} from './agent-teams-catalog.js'
import {
  AgentTeamScenarioDetailView,
  AgentTeamsCatalogSection,
} from './agent-teams-catalog-view.js'
import {
  HOME_SCENARIO_SLOTS_STORAGE_KEY,
  attachScenarioToTaskSession,
  notifyScenarioStateChanged,
} from './scenario-memory-synthesizer.js'

import { LAYOUT_INJECTED_CSS } from './workbench-styles.js'
import {
  WebWorkspacePanel,
  requestWebWorkspaceNavigation,
  type WebWorkspaceAppId,
} from './web-workspace-panel.js'

export * from './index.js'

interface LocaleServiceLike {
  subscribe(listener: () => void): () => void
  getSnapshot(): { active: string }
}

interface UiWorkspaceServiceLike {
  startSession?(
    workspaceId?: string,
    options?: {
      readonly prompt?: string
      readonly whenDraftExists?: 'replace' | 'append' | 'keep'
    },
  ): void
}

interface UiConversationServiceLike {
  setDraft?(text: string): void
}

interface CordisClientContext {
  slots: {
    inject(slotName: string, factory: () => () => void): () => void
    register(options: Record<string, unknown>, component: (props: any) => ReactElement | null): () => void
  }
  layout: {
    selectPanel(panelId: string | null): void
  }
  get<T = unknown>(name: string): T | undefined
  provide?(name: string, value: unknown): () => void
  effect(fn: () => (() => void) | void, label?: string): void
}

function BotTeamIcon({ size = 16 }: { size?: number }): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2.5" y="5" width="11" height="8.5" rx="2.5" />
      <path d="M8 2.5V5M5.75 9v1m4.5-1v1M1 9h1.5m11 0H15" />
    </svg>
  )
}

function pinScenarioToHomeStorage(template: AgentTeamScenarioTemplate, locale: 'zh' | 'en'): void {
  if (typeof window === 'undefined') return
  try {
    const raw = window.localStorage.getItem(HOME_SCENARIO_SLOTS_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    const list: Array<Record<string, unknown>> = Array.isArray(parsed)
      ? parsed.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).slots)
        ? ((parsed as Record<string, unknown>).slots as unknown[]).filter(
            (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'),
          )
        : []

    const nextSlot = {
      id: `scenario:${template.id}`,
      kind: 'scenario',
      scenarioId: template.id,
      titleZh: template.titleZh,
      titleEn: template.titleEn,
      descriptionZh: template.summaryZh,
      descriptionEn: template.summaryEn,
      badge: locale === 'zh' ? template.badgeZh : template.badgeEn,
      pluginId: template.recommendedPlugins[0]?.id ?? '@nanmicoder/dsh-agent-teams',
      promptZh: template.promptZh,
      promptEn: template.promptEn,
    }

    const padded = [...list]
    while (padded.length < 4) {
      padded.push({})
    }
    const existingIndex = padded.findIndex((item) => item?.scenarioId === template.id)
    const targetIndex = existingIndex >= 0 ? existingIndex : 3
    padded[targetIndex] = nextSlot
    window.localStorage.setItem(HOME_SCENARIO_SLOTS_STORAGE_KEY, JSON.stringify({ version: 1, slots: padded.slice(0, 4) }))
    notifyScenarioStateChanged('home')
  } catch (error) {
    console.warn('[xworkmate-ui] Failed pinning scenario to home slots:', error)
  }
}

export function BotTeamPanel({
  onOpenAgentTeams,
  onOpenMarket,
  onLaunchScenario,
  onPinToHome,
  onSynthesizeViaAgent,
  onOpenSidebarWebApp,
  registry,
  locale = 'zh',
  initialActiveScenarioId = null,
  renderSlot,
}: {
  onOpenAgentTeams: () => void
  onOpenMarket?: () => void
  onLaunchScenario?: (template: AgentTeamScenarioTemplate) => void
  onPinToHome?: (template: AgentTeamScenarioTemplate) => void
  onSynthesizeViaAgent?: (prompt: string) => void
  onOpenSidebarWebApp?: (appId: WebWorkspaceAppId, url?: string) => void
  registry?: AgentTeamScenarioCatalogRegistry
  locale?: 'zh' | 'en'
  initialActiveScenarioId?: string | null
  renderSlot?: (slotName: string, ownerProps: Record<string, unknown>) => ReactNode
}): ReactElement {
  const isZh = locale === 'zh'
  const [activeScenario, setActiveScenario] = useState<AgentTeamScenarioTemplate | null>(() => {
    if (!initialActiveScenarioId) return null
    const pool = registry ? registry.getSnapshot() : CURATED_AGENT_TEAM_SCENARIOS
    return pool.find((item) => item.id === initialActiveScenarioId) ?? null
  })
  const [pinnedIds, setPinnedIds] = useState<readonly string[]>([])

  useEffect(() => {
    const loadedPins = readPinnedScenarioIds()
    if (loadedPins.length > 0) {
      setPinnedIds(loadedPins)
    }
  }, [])

  const handleTogglePin = (templateId: string): void => {
    const nextPinned = togglePinnedScenarioId(pinnedIds, templateId)
    setPinnedIds(nextPinned)
    writePinnedScenarioIds(nextPinned)
  }

  const catalogSlot = !activeScenario && typeof renderSlot === 'function' ? renderSlot('bot-team.catalog', {}) : null
  const isSreScenario = activeScenario?.id === 'sre-closed-loop'
  const statusCardsSlot =
    isSreScenario && typeof renderSlot === 'function'
      ? renderSlot('bot-team.status-cards', { scenarioId: activeScenario.id })
      : null
  const liveSectionSlot =
    isSreScenario && typeof renderSlot === 'function'
      ? renderSlot('bot-team.sections', { scenarioId: activeScenario.id })
      : null
  const detailSlot =
    activeScenario && typeof renderSlot === 'function'
      ? renderSlot('bot-team.scenario-detail', { scenarioId: activeScenario.id, template: activeScenario })
      : null

  return (
    <section className="xw-bot-team-panel" data-xw-panel="bot-team">
      <div className="xw-bot-team-stack">
        {activeScenario ? (
          <AgentTeamScenarioDetailView
            template={activeScenario}
            locale={locale}
            isPinned={pinnedIds.includes(activeScenario.id)}
            onBack={() => setActiveScenario(null)}
            onTogglePin={handleTogglePin}
            onPinToHome={onPinToHome}
            onLaunchTemplate={onLaunchScenario}
            onOpenSidebarWebApp={onOpenSidebarWebApp}
            statusCardsSlot={statusCardsSlot}
            liveSectionSlot={liveSectionSlot}
            detailSlot={detailSlot}
          />
        ) : (
          <>
            <div className="xw-panel-card">
              <h2 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 600 }}>Bot 团队 · Agent Teams</h2>
              <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--xw-text-secondary, #667085)' }}>
                {isZh
                  ? '多智能体协同由 @nanmicoder/dsh-agent-teams 驱动；点击下方场景卡片可进入对应团队详情、实时运行面板与连接器状态，并支持插件通过 bot-team.catalog / bot-team.scenario-detail 扩展。'
                  : 'Multi-agent collaboration powered by @nanmicoder/dsh-agent-teams; click any scenario card to inspect its detail workflow and runtime status, extensible via bot-team.catalog and bot-team.scenario-detail.'}
              </p>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="xw-chip-btn"
                  onClick={onOpenAgentTeams}
                >
                  {isZh ? '打开 AgentTeams 实时监控' : 'Open AgentTeams Monitor'}
                </button>
                {onOpenMarket && (
                  <button
                    type="button"
                    className="xw-chip-btn"
                    onClick={onOpenMarket}
                  >
                    {isZh ? '打开插件市场' : 'Open Plugin Market'}
                  </button>
                )}
              </div>
            </div>
            <AgentTeamsCatalogSection
              locale={locale}
              registry={registry}
              pinnedIds={pinnedIds}
              onTogglePin={handleTogglePin}
              onSelectTemplate={(template) => setActiveScenario(template)}
              extraSlotCards={catalogSlot}
              onLaunchTemplate={onLaunchScenario}
              onPinToHome={onPinToHome}
              onSynthesizeViaAgent={onSynthesizeViaAgent}
              onOpenMarket={onOpenMarket}
            />
          </>
        )}
      </div>
    </section>
  )
}

function ConnectedBotTeamPanel({
  ctx,
  registry,
  onOpenAgentTeams,
  onOpenMarket,
  onLaunchScenario,
  onPinToHome,
  onSynthesizeViaAgent,
  onOpenSidebarWebApp,
  renderSlot,
}: {
  ctx: CordisClientContext
  registry: AgentTeamScenarioCatalogRegistry
  onOpenAgentTeams: () => void
  onOpenMarket: () => void
  onLaunchScenario: (template: AgentTeamScenarioTemplate, locale?: 'zh' | 'en') => void
  onPinToHome: (template: AgentTeamScenarioTemplate, locale?: 'zh' | 'en') => void
  onSynthesizeViaAgent: (prompt: string) => void
  onOpenSidebarWebApp?: (appId: WebWorkspaceAppId, url?: string) => void
  renderSlot?: (slotName: string, ownerProps: Record<string, unknown>) => ReactNode
}): ReactElement {
  const localeService = ctx.get<LocaleServiceLike>('locale')
  const activeLocale = useSyncExternalStore(
    (listener) => (localeService?.subscribe ? localeService.subscribe(listener) : () => undefined),
    () => localeService?.getSnapshot?.()?.active ?? 'zh',
    () => 'zh',
  )
  const resolvedLocale: 'zh' | 'en' = activeLocale.startsWith('zh') ? 'zh' : 'en'

  return createElement(BotTeamPanel, {
    locale: resolvedLocale,
    registry,
    onOpenAgentTeams,
    onOpenMarket,
    onLaunchScenario: (template) => onLaunchScenario(template, resolvedLocale),
    onPinToHome: (template) => onPinToHome(template, resolvedLocale),
    onSynthesizeViaAgent,
    onOpenSidebarWebApp,
    renderSlot,
  })
}

function ConnectedWebWorkspacePanel({
  ctx,
  appId,
  onSwitchApp,
  onBackToChat,
}: {
  ctx: CordisClientContext
  appId: WebWorkspaceAppId
  onSwitchApp: (nextAppId: WebWorkspaceAppId) => void
  onBackToChat: () => void
}): ReactElement {
  const localeService = ctx.get<LocaleServiceLike>('locale')
  const activeLocale = useSyncExternalStore(
    (listener) => (localeService?.subscribe ? localeService.subscribe(listener) : () => undefined),
    () => localeService?.getSnapshot?.()?.active ?? 'zh',
    () => 'zh',
  )
  const resolvedLocale: 'zh' | 'en' = activeLocale.startsWith('zh') ? 'zh' : 'en'

  return createElement(WebWorkspacePanel, {
    appId,
    locale: resolvedLocale,
    onSwitchApp,
    onBackToChat,
  })
}

interface TerminalSidebar {
  getTab(type: string): unknown
  isTabEnabled(type: string): boolean
  openTab(seed: { type: 'terminal-bottom'; target: 'bottom' }, scope: { sessionId: string }): void
}

export function SessionTerminalButton({ ctx, sessionId }: { ctx: CordisClientContext; sessionId?: string }): ReactElement | null {
  const sidebar = ctx.get<TerminalSidebar>('betterSidebar')
  if (!sessionId || !sidebar?.getTab('terminal-bottom') || !sidebar.isTabEnabled('terminal-bottom') || !ctx.get('webTerminals')) return null

  return (
    <button
      type="button"
      className="xw-session-terminal"
      data-xw-session-terminal
      title="会话终端"
      aria-label="会话终端"
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => sidebar.openTab({ type: 'terminal-bottom', target: 'bottom' }, { sessionId })}
    >
      <span className="xw-session-terminal-icon" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor"
          strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="1.75" y="2.5" width="12.5" height="11" rx="2" />
          <path d="m4.5 6 2 2-2 2m4 0h3" />
        </svg>
      </span>
      <span className="xw-session-terminal-label">会话终端</span>
    </button>
  )
}

export const inject = ['slots', 'layout']

export function apply(ctx: CordisClientContext): void {
  if (typeof document !== 'undefined') {
    ctx.effect(() => {
      const style = document.createElement('style')
      style.dataset.plugin = '@ai-workspace-lab/xworkmate-ui'
      style.textContent = LAYOUT_INJECTED_CSS
      document.head.appendChild(style)
      return () => {
        style.remove()
      }
    }, 'xworkmate-ui: polish styles')
  }

  const catalogRegistry = createAgentTeamScenarioCatalogRegistry(CURATED_AGENT_TEAM_SCENARIOS)
  if (typeof ctx.provide === 'function') {
    ctx.provide('agentTeamsCatalog', catalogRegistry)
  }

  const openAgentTeams = (): void => {
    ctx.layout.selectPanel(null)
    const tryOpen = (): boolean => {
      const sidebarRight = ctx.get<{ openTab?: (kind: string) => void }>('sidebarRight')
      if (typeof sidebarRight?.openTab !== 'function') return false
      try {
        sidebarRight.openTab('agent-teams')
        return true
      } catch (error) {
        console.warn('[xworkmate-ui] deferred openTab("agent-teams") retry:', error)
        return false
      }
    }
    if (!tryOpen() && typeof setTimeout === 'function') {
      setTimeout(() => {
        tryOpen()
      }, 0)
    }
  }

  const openMarket = (): void => {
    ctx.layout.selectPanel('plugins')
  }

  const dispatchPromptToTaskSession = (prompt: string, whenDraftExists: 'append' | 'replace' = 'append'): void => {
    const uiWorkspace = ctx.get<UiWorkspaceServiceLike>('uiWorkspace')
    const uiConversation = ctx.get<UiConversationServiceLike>('uiConversation')
    if (uiWorkspace?.startSession) {
      uiWorkspace.startSession(undefined, { prompt, whenDraftExists })
    } else if (uiConversation?.setDraft) {
      uiConversation.setDraft(prompt)
    }
    ctx.layout.selectPanel(null)
  }

  const handleLaunchScenario = (template: AgentTeamScenarioTemplate, locale: 'zh' | 'en' = 'zh'): void => {
    const uiWorkspace = ctx.get<UiWorkspaceServiceLike>('uiWorkspace')
    const uiConversation = ctx.get<UiConversationServiceLike>('uiConversation')
    attachScenarioToTaskSession(
      template,
      {
        startSessionWithPrompt: uiWorkspace?.startSession
          ? (prompt, whenDraftExists = 'append') => uiWorkspace.startSession?.(undefined, { prompt, whenDraftExists })
          : undefined,
        setComposerDraft: uiConversation?.setDraft
          ? (prompt) => uiConversation.setDraft?.(prompt)
          : undefined,
        selectConversationPanel: () => ctx.layout.selectPanel(null),
      },
      locale,
      { mode: 'append' },
    )
  }

  const handlePinToHome = (template: AgentTeamScenarioTemplate, locale: 'zh' | 'en' = 'zh'): void => {
    pinScenarioToHomeStorage(template, locale)
  }

  const handleSynthesizeViaAgent = (prompt: string): void => {
    dispatchPromptToTaskSession(prompt, 'append')
  }

  const handleOpenSidebarWebApp = (appId: WebWorkspaceAppId, url?: string): void => {
    if (url) {
      requestWebWorkspaceNavigation(appId, url)
    }
    ctx.layout.selectPanel(appId === 'beakro' ? 'beakro-web' : 'slack-web')
  }

  ctx.slots.inject('main', () =>
    ctx.slots.register(
      {
        name: 'main',
        key: 'bot-team',
        children: {
          'bot-team.catalog': { kind: 'list', scope: 'root' },
          'bot-team.scenario-detail': { kind: 'list', scope: 'root' },
          'bot-team.status-cards': { kind: 'list', scope: 'root' },
          'bot-team.sections': { kind: 'list', scope: 'root' },
        },
      },
      ({ renderSlot }: { renderSlot?: (slotName: string, ownerProps: Record<string, unknown>) => ReactNode }) =>
        createElement(ConnectedBotTeamPanel, {
          ctx,
          registry: catalogRegistry,
          onOpenAgentTeams: openAgentTeams,
          onOpenMarket: openMarket,
          onLaunchScenario: handleLaunchScenario,
          onPinToHome: handlePinToHome,
          onSynthesizeViaAgent: handleSynthesizeViaAgent,
          onOpenSidebarWebApp: handleOpenSidebarWebApp,
          renderSlot,
        }),
    ),
  )

  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register(
      { name: 'sidebar.panellist', id: 'bot-team', order: 5, label: () => 'Bot 团队' },
      ({ size }: { size?: number }) => <BotTeamIcon size={size} />,
    ),
  )

  const handleSwitchWebApp = (nextAppId: WebWorkspaceAppId): void => {
    ctx.layout.selectPanel(nextAppId === 'beakro' ? 'beakro-web' : 'slack-web')
  }

  const handleBackToChat = (): void => {
    ctx.layout.selectPanel(null)
  }

  ctx.slots.inject('main', () =>
    ctx.slots.register(
      { name: 'main', key: 'beakro-web' },
      () =>
        createElement(ConnectedWebWorkspacePanel, {
          ctx,
          appId: 'beakro',
          onSwitchApp: handleSwitchWebApp,
          onBackToChat: handleBackToChat,
        }),
    ),
  )

  ctx.slots.inject('main', () =>
    ctx.slots.register(
      { name: 'main', key: 'slack-web' },
      () =>
        createElement(ConnectedWebWorkspacePanel, {
          ctx,
          appId: 'slack',
          onSwitchApp: handleSwitchWebApp,
          onBackToChat: handleBackToChat,
        }),
    ),
  )

  ctx.slots.inject('conversation.input.left', () =>
    ctx.slots.register(
      { name: 'conversation.input.left', id: 'xworkmate-session-terminal', order: -10 },
      ({ sessionId }: { sessionId?: string }) => createElement(SessionTerminalButton, { ctx, sessionId }),
    ),
  )
}
