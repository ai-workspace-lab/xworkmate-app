/**
 * Browser half of @ai-workspace-lab/xworkmate-ui-home.
 * Mounts HomeHero into DSH empty-state conversation dock / home slot
 * and wires starter cards to dsh-chat-import, dsh-deja, dsh-agent-teams, and ds-harness-remote.
 */
import { createElement, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactElement, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  HomeHero,
  dispatchStarterCardAction,
  type StarterCardId,
} from './home-hero.js'

export * from './index.js'

interface HomeClientContext {
  slots: {
    inject(slotName: string, factory: () => () => void): () => void
    register(options: Record<string, unknown>, component: (props: any) => ReactElement | null): () => void
  }
  locale: {
    subscribe(listener: () => void): () => void
    getSnapshot(): { active: string }
  }
  layout?: {
    selectPanel(panelId: string | null): void
    openRightbar(track: boolean, fullscreen: boolean): void
  }
  get<T = unknown>(name: string): T | undefined
  effect(fn: () => (() => void) | void, label?: string): void
}

const HOME_INJECTED_CSS = `
.xw-starter-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  width: 100%;
  margin: 0 auto 4px;
}

.xw-starter-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  padding: 9px 12px;
  min-width: 0;
  border-radius: 14px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-primary, #FFFFFF);
  color: var(--xw-text-primary, #1C1B1F);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;
}

.xw-starter-card:hover {
  border-color: var(--xw-accent-primary, #0B57D0);
  background: var(--xw-surface-secondary, #F4F6FA);
  transform: translateY(-1px);
  box-shadow: 0 6px 18px rgba(11, 87, 208, 0.08);
}

.xw-starter-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: 8px;
}

.xw-starter-card-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--xw-text-primary, #1C1B1F);
}

.xw-starter-card-badge {
  font-size: 11px;
  font-weight: 500;
  padding: 2px 8px;
  overflow-wrap: anywhere;
  border-radius: 999px;
  background: var(--xw-accent-muted, #E8F0FB);
  color: var(--xw-accent-primary, #0B57D0);
}

.xw-starter-card-desc {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--xw-text-secondary, #667085);
}

[data-conversation-content]:not([data-content-phase="hero"]) .xw-starter-grid { display: none; }
.xw-starter-card:focus-visible { outline: 2px solid var(--xw-accent-primary); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) {
  .xw-starter-card { transition: none; }
  .xw-starter-card:hover { transform: none; }
}
`

function ConnectedHomeHero({ ctx }: { ctx: HomeClientContext }): ReactElement {
  const locale = useSyncExternalStore(
    (listener) => ctx.locale.subscribe(listener),
    () => ctx.locale.getSnapshot().active,
    () => 'zh',
  )

  const handleStarterAction = (cardId: StarterCardId): void => {
    void dispatchStarterCardAction(cardId, {
      openChatImport: () => {
        const betterSidebar = ctx.get<{ openTab?: (tab: { kind: string }) => void }>('betterSidebar')
        const sidebarRight = ctx.get<{ openTab?: (kind: string) => void }>('sidebarRight')
        if (betterSidebar?.openTab) {
          betterSidebar.openTab({ kind: 'chat-import' })
        } else {
          sidebarRight?.openTab?.('chat-import')
        }
        ctx.layout?.openRightbar(true, false)
      },
      insertComposerCommand: (command) => {
        const input = ctx.get<{ setDraft?: (text: string) => void }>('uiConversation')
        input?.setDraft?.(command)
      },
      openBotTeamPanel: (panelId) => {
        ctx.layout?.selectPanel(panelId)
        const sidebarRight = ctx.get<{ openTab?: (kind: string) => void }>('sidebarRight')
        sidebarRight?.openTab?.('agent-teams')
      },
    })
  }

  return (
    <HomeHero
      locale={locale.startsWith('zh') ? 'zh' : 'en'}
      onStarterAction={handleStarterAction}
    />
  )
}

function HomeFrame({ ctx, children, hero }: {
  ctx: HomeClientContext
  children: ReactNode
  hero: boolean
}): ReactElement {
  const frame = useRef<HTMLDivElement>(null)
  const [portal, setPortal] = useState<HTMLDivElement | null>(null)

  useLayoutEffect(() => {
    setPortal(null)
    const root = frame.current
    if (!hero || !root) return

    const node = document.createElement('div')
    const attach = () => {
      // The native input dock is session-scoped and is absent before Workspace selection.
      const composer = root.closest('[data-conversation-content]')
      const input = root.querySelector('[data-composer-card]')
      if (composer?.hasAttribute('data-conversation-session') || !input?.parentElement) {
        node.remove()
        setPortal(null)
        return
      }
      if (node.parentElement !== input.parentElement) input.before(node)
      setPortal(node)
    }
    const observer = new MutationObserver(attach)
    observer.observe(root, { childList: true, subtree: true })
    attach()
    return () => {
      observer.disconnect()
      node.remove()
    }
  }, [hero])

  return (
    <div ref={frame} style={{ display: 'contents' }}>
      {children}
      {portal && createPortal(<ConnectedHomeHero ctx={ctx} />, portal)}
    </div>
  )
}

export const inject = ['slots', 'locale']

export function apply(ctx: HomeClientContext): void {
  if (typeof document !== 'undefined') {
    ctx.effect(() => {
      const style = document.createElement('style')
      style.dataset.plugin = '@ai-workspace-lab/xworkmate-ui-home'
      style.textContent = HOME_INJECTED_CSS
      document.head.appendChild(style)
      return () => {
        style.remove()
      }
    }, 'xworkmate-ui-home: stylesheet')
  }

  ctx.slots.inject('conversation.hero.frame', () =>
    ctx.slots.register(
      { name: 'conversation.hero.frame', id: 'xworkmate-home-frame' },
      ({ children, hero }: { children: ReactNode; hero: boolean }) =>
        createElement(HomeFrame, { ctx, children, hero }),
    ),
  )

  ctx.slots.inject('conversation.input.dock', () =>
    ctx.slots.register(
      { name: 'conversation.input.dock', id: 'xworkmate-home-hero', order: -100 },
      () => createElement(ConnectedHomeHero, { ctx }),
    ),
  )
}
