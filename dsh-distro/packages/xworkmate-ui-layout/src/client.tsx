/** XWorkmate navigation, Bot Team panel, Scenario Catalog, and the session terminal entry. */
import {
  createElement,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import {
  CURATED_AGENT_TEAM_SCENARIOS,
  createAgentTeamScenarioCatalogRegistry,
  dispatchAgentTeamScenarioLaunch,
  type AgentTeamScenarioCatalogRegistry,
  type AgentTeamScenarioTemplate,
} from './agent-teams-catalog.js'
import { AgentTeamsCatalogSection } from './agent-teams-catalog-view.js'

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

const LAYOUT_INJECTED_CSS = `
.xw-bot-team-panel {
  padding: calc(16px + var(--dsh-frame-top-clearance, 0px)) 24px 28px;
  background: var(--xw-canvas-bg, #FFFFFF);
  color: var(--xw-text-primary, #1C1B1F);
  height: 100%;
  box-sizing: border-box;
  overflow: auto;
}
body[data-ds-dark-theme] .xw-bot-team-panel {
  --xw-canvas-bg: #141422;
  --xw-surface-primary: #1B2030;
  --xw-surface-secondary: #22293B;
  --xw-border-subtle: #2B3347;
  --xw-text-primary: #F3F4F6;
  --xw-text-secondary: #9CA3AF;
  --xw-hover-bg: #2A3248;
  --xw-accent-primary: #4B8FE8;
  --xw-accent-muted: rgba(75, 143, 232, 0.16);
  --xw-warn-bg: rgba(245, 158, 11, 0.16);
  --xw-warn-text: #FBBF24;
}
.xw-bot-team-stack {
  max-width: 1120px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.xw-bot-team-cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 12px;
}
.xw-panel-card {
  max-width: 1120px;
  padding: 18px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  border-radius: 14px;
  background: var(--xw-surface-primary, #FFF);
  line-height: 1.5;
}
.xw-chip-btn {
  padding: 8px 12px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  border-radius: 8px;
  background: var(--xw-surface-secondary, #F4F6FA);
  color: inherit;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.xw-chip-btn:hover {
  background: var(--xw-hover-bg, #EAEEF6);
}
.xw-catalog-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.xw-catalog-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}
.xw-catalog-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-catalog-count {
  font-size: 11px;
  font-weight: 500;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--xw-accent-muted, #E8F0FB);
  color: var(--xw-accent-primary, #0B57D0);
}
.xw-catalog-subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--xw-text-secondary, #667085);
}
.xw-catalog-header-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-catalog-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.xw-catalog-filters {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.xw-filter-pill {
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: transparent;
  color: var(--xw-text-secondary, #667085);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.xw-filter-pill.is-active {
  background: var(--xw-accent-muted, #E8F0FB);
  border-color: var(--xw-accent-primary, #0B57D0);
  color: var(--xw-accent-primary, #0B57D0);
  font-weight: 600;
}
.xw-catalog-search {
  min-width: 220px;
  flex: 1 1 220px;
  max-width: 320px;
  padding: 7px 11px;
  border-radius: 9px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-secondary, #F4F6FA);
  color: inherit;
  font: inherit;
  font-size: 12px;
}
.xw-catalog-import-drawer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: 10px;
  border: 1px dashed var(--xw-border-subtle, #CBD5E1);
  background: var(--xw-surface-secondary, #F8FAFC);
}
.xw-catalog-import-help {
  font-size: 12px;
  color: var(--xw-text-secondary, #667085);
}
.xw-catalog-import-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--xw-border-subtle, #CBD5E1);
  background: var(--xw-surface-primary, #FFFFFF);
  color: inherit;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  resize: vertical;
}
.xw-catalog-import-error {
  font-size: 12px;
  color: #DC2626;
}
.xw-catalog-import-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-catalog-grid,
.xw-catalog-slot-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 12px;
}
.xw-scenario-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 12px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-secondary, #F8FAFC);
}
.xw-scenario-card.is-pinned {
  border-color: var(--xw-accent-primary, #0B57D0);
  box-shadow: 0 2px 10px rgba(11, 87, 208, 0.08);
}
.xw-scenario-card-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.xw-scenario-meta-right {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.xw-scenario-pin-btn {
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--xw-border-subtle, #CBD5E1);
  background: var(--xw-surface-primary, #FFFFFF);
  color: var(--xw-text-secondary, #667085);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}
.xw-scenario-pin-btn:hover {
  background: var(--xw-hover-bg, #EAEEF6);
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-scenario-pin-btn.is-pinned {
  background: var(--xw-accent-muted, #E8F0FB);
  border-color: var(--xw-accent-primary, #0B57D0);
  color: var(--xw-accent-primary, #0B57D0);
  font-weight: 600;
}
.xw-scenario-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--xw-accent-muted, #E8F0FB);
  color: var(--xw-accent-primary, #0B57D0);
}
.xw-scenario-gate-chip {
  font-size: 11px;
  font-weight: 500;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--xw-warn-bg, #FEF3C7);
  color: var(--xw-warn-text, #92400E);
}
.xw-scenario-custom-wrap {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.xw-scenario-custom-chip {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--xw-border-subtle, #CBD5E1);
  color: var(--xw-text-secondary, #667085);
}
.xw-scenario-plugin-source-chip {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--xw-border-subtle, #CBD5E1);
  background: var(--xw-surface-primary, #FFFFFF);
  color: var(--xw-text-secondary, #667085);
}
.xw-scenario-remove-btn {
  border: none;
  background: transparent;
  color: var(--xw-text-secondary, #667085);
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  padding: 2px 4px;
}
.xw-scenario-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}
.xw-scenario-summary {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--xw-text-secondary, #667085);
}
.xw-scenario-roles {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 11px;
}
.xw-scenario-role-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.xw-scenario-role-arrow {
  color: var(--xw-text-secondary, #667085);
}
.xw-scenario-role-chip {
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--xw-surface-primary, #FFFFFF);
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
}
.xw-scenario-deliverable {
  font-size: 12px;
  padding: 7px 9px;
  border-radius: 8px;
  background: var(--xw-surface-primary, #FFFFFF);
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
}
.xw-scenario-plugins {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.xw-scenario-plugin-chip {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--xw-surface-primary, #FFFFFF);
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  color: var(--xw-text-secondary, #667085);
}
.xw-scenario-plugin-chip.is-required {
  color: var(--xw-accent-primary, #0B57D0);
  border-color: var(--xw-accent-primary, #0B57D0);
}
.xw-scenario-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: auto;
  padding-top: 4px;
}
.xw-scenario-btn-primary {
  padding: 8px 12px;
  border-radius: 8px;
  border: none;
  background: var(--xw-accent-primary, #0B57D0);
  color: #FFFFFF;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.xw-scenario-btn-primary:hover {
  opacity: 0.92;
}
.xw-catalog-empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px;
  border-radius: 10px;
  border: 1px dashed var(--xw-border-subtle, #CBD5E1);
  color: var(--xw-text-secondary, #667085);
  font-size: 13px;
}
@media (max-width: 640px) {
  .xw-bot-team-panel {
    padding: calc(12px + var(--dsh-frame-top-clearance, 0px)) 12px 20px;
  }
  .xw-panel-card {
    padding: 14px;
  }
  .xw-catalog-grid,
  .xw-catalog-slot-grid,
  .xw-bot-team-cards-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .xw-catalog-search {
    max-width: none;
    width: 100%;
  }
}
/* The pinned DSH sidebar lays out footer slots horizontally at both widths. */
:is([class$="_collapsed"], [class*="_collapsed "]) [class$="_footerActions"],
.xw-settings-launcher[data-xw-collapsed="true"] {
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
:is([class$="_collapsed"], [class*="_collapsed "]) [class$="_footerActions"] > * {
  max-width: 28px;
  flex-shrink: 0;
}
[data-dsh-bottom-toggle] { display: none !important; }
.xw-session-terminal-row { display: flex; justify-content: flex-end; padding-block: 3px; }
.xw-session-terminal {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 8px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  border-radius: 8px;
  background: var(--xw-surface-primary, #FFF);
  color: var(--xw-text-secondary, #667085);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.xw-session-terminal:hover { background: var(--xw-hover-bg, #EAEEF6); }
.xw-session-terminal:focus-visible { outline: 2px solid var(--xw-accent-primary, #0B57D0); }
[data-composer-card] button[aria-label='提交'],
[data-composer-card] button[aria-label='Submit'] {
  background: var(--xw-accent-primary, #0B57D0);
  color: #FFFFFF;
}
`

function BotTeamIcon({ size = 16 }: { size?: number }): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2.5" y="5" width="11" height="8.5" rx="2.5" />
      <path d="M8 2.5V5M5.75 9v1m4.5-1v1M1 9h1.5m11 0H15" />
    </svg>
  )
}

export function BotTeamPanel({
  onOpenAgentTeams,
  onOpenMarket,
  onLaunchScenario,
  registry,
  locale = 'zh',
  renderSlot,
}: {
  onOpenAgentTeams: () => void
  onOpenMarket?: () => void
  onLaunchScenario?: (template: AgentTeamScenarioTemplate) => void
  registry?: AgentTeamScenarioCatalogRegistry
  locale?: 'zh' | 'en'
  renderSlot?: (slotName: string, ownerProps: Record<string, unknown>) => ReactNode
}): ReactElement {
  const isZh = locale === 'zh'
  const catalogSlot = typeof renderSlot === 'function' ? renderSlot('bot-team.catalog', {}) : null
  const statusCards = typeof renderSlot === 'function' ? renderSlot('bot-team.status-cards', {}) : null
  const sections = typeof renderSlot === 'function' ? renderSlot('bot-team.sections', {}) : null
  return (
    <section className="xw-bot-team-panel" data-xw-panel="bot-team">
      <div className="xw-bot-team-stack">
        <div className="xw-panel-card">
          <h2 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 600 }}>Bot 团队 · Agent Teams</h2>
          <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--xw-text-secondary, #667085)' }}>
            {isZh
              ? '多智能体协同由 @nanmicoder/dsh-agent-teams 驱动；开放插槽 bot-team.catalog / bot-team.status-cards / bot-team.sections 支持第三方插件直接扩展场景模板与实时状态卡片。'
              : 'Multi-agent collaboration powered by @nanmicoder/dsh-agent-teams with open slots (bot-team.catalog, bot-team.status-cards, bot-team.sections) for external plugins.'}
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
          extraSlotCards={catalogSlot}
          onLaunchTemplate={onLaunchScenario}
          onOpenMarket={onOpenMarket}
        />
        {statusCards && <div className="xw-bot-team-cards-grid">{statusCards}</div>}
        {sections}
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
  renderSlot,
}: {
  ctx: CordisClientContext
  registry: AgentTeamScenarioCatalogRegistry
  onOpenAgentTeams: () => void
  onOpenMarket: () => void
  onLaunchScenario: (template: AgentTeamScenarioTemplate, locale?: 'zh' | 'en') => void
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
    renderSlot,
  })
}

interface TerminalSidebar {
  getTab(type: string): unknown
  isTabEnabled(type: string): boolean
  openTab(seed: { type: 'terminal-bottom'; target: 'bottom' }, scope: { sessionId: string }): void
}

export function SessionTerminalButton({ ctx, sessionId }: { ctx: CordisClientContext; sessionId: string }): ReactElement | null {
  const sidebar = ctx.get<TerminalSidebar>('betterSidebar')
  if (!sidebar?.getTab('terminal-bottom') || !sidebar.isTabEnabled('terminal-bottom') || !ctx.get('webTerminals')) return null

  return (
    <div className="xw-session-terminal-row">
      <button
        type="button"
        className="xw-session-terminal"
        data-xw-session-terminal
        onClick={() => sidebar.openTab({ type: 'terminal-bottom', target: 'bottom' }, { sessionId })}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor"
          strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="1.75" y="2.5" width="12.5" height="11" rx="2" />
          <path d="m4.5 6 2 2-2 2m4 0h3" />
        </svg>
        会话终端
      </button>
    </div>
  )
}

function SessionTerminalFrame({ ctx, children }: { ctx: CordisClientContext; children: ReactNode }): ReactElement {
  const frame = useRef<HTMLDivElement>(null)
  const [placement, setPlacement] = useState<{ node: HTMLDivElement; sessionId: string } | null>(null)

  useLayoutEffect(() => {
    const root = frame.current
    const content = root?.closest('[data-conversation-content]')
    if (!root || !content) return

    const node = document.createElement('div')
    const attach = () => {
      const sessionId = content.getAttribute('data-conversation-session')
      // DSH does not render the session-scoped Composer slot before model configuration.
      const dock = root.querySelector('[data-composer-dock]')
      if (!sessionId || !dock) {
        node.remove()
        setPlacement(null)
        return
      }
      if (node.parentElement !== dock) dock.append(node)
      setPlacement((current) => current?.sessionId === sessionId ? current : { node, sessionId })
    }

    const observer = new MutationObserver(attach)
    observer.observe(root, { subtree: true, childList: true })
    observer.observe(content, { attributes: true, attributeFilter: ['data-conversation-session'] })
    attach()
    return () => {
      observer.disconnect()
      node.remove()
    }
  }, [])

  return (
    <div ref={frame} style={{ display: 'contents' }}>
      {children}
      {placement && createPortal(<SessionTerminalButton ctx={ctx} sessionId={placement.sessionId} />, placement.node)}
    </div>
  )
}

export const inject = ['slots', 'layout']

export function apply(ctx: CordisClientContext): void {
  if (typeof document !== 'undefined') {
    ctx.effect(() => {
      const style = document.createElement('style')
      style.dataset.plugin = '@ai-workspace-lab/xworkmate-ui-layout'
      style.textContent = LAYOUT_INJECTED_CSS
      document.head.appendChild(style)
      return () => {
        style.remove()
      }
    }, 'xworkmate-ui-layout: polish styles')
  }

  const catalogRegistry = createAgentTeamScenarioCatalogRegistry(CURATED_AGENT_TEAM_SCENARIOS)
  if (typeof ctx.provide === 'function') {
    ctx.provide('agentTeamsCatalog', catalogRegistry)
  }

  const openAgentTeams = (): void => {
    const sidebarRight = ctx.get<{ openTab?: (kind: string) => void }>('sidebarRight')
    sidebarRight?.openTab?.('agent-teams')
  }

  const openMarket = (): void => {
    ctx.layout.selectPanel('plugins')
  }

  const handleLaunchScenario = (template: AgentTeamScenarioTemplate, locale: 'zh' | 'en' = 'zh'): void => {
    const uiWorkspace = ctx.get<UiWorkspaceServiceLike>('uiWorkspace')
    const uiConversation = ctx.get<UiConversationServiceLike>('uiConversation')
    dispatchAgentTeamScenarioLaunch(
      template,
      {
        startSessionWithPrompt: uiWorkspace?.startSession
          ? (prompt) => uiWorkspace.startSession?.(undefined, { prompt, whenDraftExists: 'replace' })
          : undefined,
        setComposerDraft: uiConversation?.setDraft
          ? (prompt) => uiConversation.setDraft?.(prompt)
          : undefined,
        selectConversationPanel: () => ctx.layout.selectPanel(null),
      },
      locale,
    )
  }

  ctx.slots.inject('main', () =>
    ctx.slots.register(
      {
        name: 'main',
        key: 'bot-team',
        children: {
          'bot-team.catalog': { kind: 'list', scope: 'root' },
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

  ctx.slots.inject('conversation.hero.frame', () =>
    ctx.slots.register(
      { name: 'conversation.hero.frame', id: 'xworkmate-session-terminal-frame' },
      ({ children }: { children: ReactNode }) => createElement(SessionTerminalFrame, { ctx, children }),
    ),
  )
}
