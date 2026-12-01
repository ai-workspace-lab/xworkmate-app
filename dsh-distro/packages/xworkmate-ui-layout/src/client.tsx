/** XWorkmate navigation, workbench panels, and the session terminal entry. */
import { createElement, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export * from './index.js'

interface CordisClientContext {
  slots: {
    inject(slotName: string, factory: () => () => void): () => void
    register(options: Record<string, unknown>, component: (props: any) => ReactElement | null): () => void
  }
  layout: {
    selectPanel(panelId: string | null): void
  }
  get<T = unknown>(name: string): T | undefined
  effect(fn: () => (() => void) | void, label?: string): void
}

const LAYOUT_INJECTED_CSS = `
.xw-workbench-panel, .xw-bot-team-panel {
  padding: calc(16px + var(--dsh-frame-top-clearance, 0px)) 24px 24px;
  background: var(--xw-canvas-bg, #FFFFFF);
  color: var(--xw-text-primary, #1C1B1F);
  height: 100%;
  box-sizing: border-box;
  overflow: auto;
}
.xw-panel-card {
  max-width: 700px;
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
  cursor: pointer;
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

function NavigationIcon({ size = 16, kind }: { size?: number; kind: 'workbench' | 'bot-team' }): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === 'workbench' ? (
        <><rect x="2" y="2.5" width="12" height="11" rx="2" /><path d="M2 6h12m-7 0v7" /></>
      ) : (
        <><rect x="2.5" y="5" width="11" height="8.5" rx="2.5" /><path d="M8 2.5V5M5.75 9v1m4.5-1v1M1 9h1.5m11 0H15" /></>
      )}
    </svg>
  )
}

function WorkbenchPanel(): ReactElement {
  return (
    <section className="xw-workbench-panel" data-xw-panel="workbench">
      <div className="xw-panel-card">
        <h2 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 600 }}>工作台 · Workbench</h2>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--xw-text-secondary, #667085)' }}>
          XWorkmate 统一工作区与任务看板入口（兼容 @linxin666/dsh-client-ui-task-board）。
        </p>
      </div>
    </section>
  )
}

function BotTeamPanel({ onOpenAgentTeams }: { onOpenAgentTeams: () => void }): ReactElement {
  return (
    <section className="xw-bot-team-panel" data-xw-panel="bot-team">
      <div className="xw-panel-card">
        <h2 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 600 }}>Bot 团队 · Agent Teams</h2>
        <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--xw-text-secondary, #667085)' }}>
          多智能体协同由 @nanmicoder/dsh-agent-teams 驱动；预留 dsh-dbot 角色任务编排区。
        </p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="xw-chip-btn"
            onClick={onOpenAgentTeams}
          >
            打开 AgentTeams 实时监控
          </button>
          <div
            data-xw-dbot-section="reserved"
            style={{
              padding: '10px 14px',
              borderRadius: 10,
              border: '1px dashed var(--xw-border-subtle, #E4E8F0)',
              fontSize: 12,
              color: 'var(--xw-text-secondary, #667085)',
            }}
          >
            dsh-dbot（即将上线）· 长任务与群聊 Bot 托管
          </div>
        </div>
      </div>
    </section>
  )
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

  const openAgentTeams = (): void => {
    const sidebarRight = ctx.get<{ openTab?: (kind: string) => void }>('sidebarRight')
    sidebarRight?.openTab?.('agent-teams')
  }

  ctx.slots.inject('main', () =>
    ctx.slots.register({ name: 'main', key: 'workbench' }, () => createElement(WorkbenchPanel)),
  )

  ctx.slots.inject('main', () =>
    ctx.slots.register(
      { name: 'main', key: 'bot-team' },
      () => createElement(BotTeamPanel, { onOpenAgentTeams: openAgentTeams }),
    ),
  )

  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register(
      { name: 'sidebar.panellist', id: 'workbench', order: 1, label: () => '工作台' },
      ({ size }: { size?: number }) => <NavigationIcon size={size} kind="workbench" />,
    ),
  )

  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register(
      { name: 'sidebar.panellist', id: 'bot-team', order: 5, label: () => 'Bot 团队' },
      ({ size }: { size?: number }) => <NavigationIcon size={size} kind="bot-team" />,
    ),
  )

  ctx.slots.inject('conversation.hero.frame', () =>
    ctx.slots.register(
      { name: 'conversation.hero.frame', id: 'xworkmate-session-terminal-frame' },
      ({ children }: { children: ReactNode }) => createElement(SessionTerminalFrame, { ctx, children }),
    ),
  )
}
