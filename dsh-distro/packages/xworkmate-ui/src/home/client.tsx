/**
 * Browser half of @ai-workspace-lab/xworkmate-ui.
 * Mounts AttachedScenarioBar above the composer (`conversation.input.dock`) and
 * the collapsible, rotating Inspiration Mode ("灵感参考") panel below the
 * composer card (`conversation.hero.frame`), wired to dsh-chat-import, dsh-deja,
 * dsh-agent-teams, and ds-harness-remote.
 */
import {
  createElement,
  useEffect,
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
  attachScenarioToTaskSession,
  mergeAgentTeamScenarios,
  openExternalUrl,
  readAttachedScenario,
  readCustomScenarioTemplates,
  subscribeScenarioStateChanges,
  writeAttachedScenario,
  type AgentTeamScenarioCatalogRegistry,
  type AgentTeamScenarioTemplate,
  type AttachedScenarioRecord,
} from '../layout/index.js'
import {
  HomeHero,
  dispatchStarterCardAction,
  type StarterActionHandlers,
} from './home-hero.js'
import {
  getDefaultHomeSlots,
  readHomeSlots,
  type HomeSlotCard,
} from './home-slots-store.js'
import {
  AttachedScenarioBar,
  HomeSlotManagerDrawer,
  type HomeManagerTab,
} from './home-slot-manager.js'
import {
  INSPIRATION_AUTOPLAY_INTERVAL_MS,
  buildInspirationSlides,
  readInspirationCollapsed,
  stepSlideIndex,
  writeInspirationCollapsed,
} from './inspiration-carousel.js'

import { HOME_INJECTED_CSS } from './home-styles.js'

export * from './index.js'

interface LayoutServiceLike {
  selectPanel(panelId: string | null): void
  openRightbar?(track: boolean, fullscreen: boolean): void
}

interface InputActionsLike {
  setDraft?(text: string): void
}

export interface HomeClientContext {
  slots: {
    inject(slotName: string, factory: () => () => void): () => void
    register(options: Record<string, unknown>, component: (props: any) => ReactElement | null): () => void
  }
  locale: {
    subscribe(listener: () => void): () => void
    getSnapshot(): { active: string }
  }
  layout?: LayoutServiceLike
  get<T = unknown>(name: string): T | undefined
  effect(fn: () => (() => void) | void, label?: string): void
}

export function insertPromptIntoTaskSession(
  ctx: Pick<HomeClientContext, 'layout' | 'get'>,
  prompt: string,
  whenDraftExists: 'append' | 'replace' = 'append',
  inputActions?: InputActionsLike,
): void {
  const layout = ctx.layout ?? ctx.get<LayoutServiceLike>('layout')
  layout?.selectPanel?.(null)

  const uiWorkspace = ctx.get<{
    startSession?: (id?: string, opts?: { prompt?: string; whenDraftExists?: 'replace' | 'append' | 'keep' }) => void
  }>('uiWorkspace')

  if (whenDraftExists === 'replace' && typeof inputActions?.setDraft === 'function') {
    inputActions.setDraft(prompt)
    return
  }
  if (typeof uiWorkspace?.startSession === 'function') {
    uiWorkspace.startSession(undefined, { prompt, whenDraftExists })
    return
  }
  if (typeof inputActions?.setDraft === 'function') {
    inputActions.setDraft(prompt)
    return
  }
  const uiConversation = ctx.get<{ setDraft?: (text: string) => void }>('uiConversation')
  uiConversation?.setDraft?.(prompt)
}

export function createHomeStarterHandlers(
  ctx: Pick<HomeClientContext, 'layout' | 'get'>,
  inputActions?: InputActionsLike,
): StarterActionHandlers {
  const resolveLayout = (): LayoutServiceLike | undefined => ctx.layout ?? ctx.get<LayoutServiceLike>('layout')

  return {
    openChatImport: () => {
      const layout = resolveLayout()
      layout?.selectPanel?.(null)

      const sidebarRight = ctx.get<{ openTab?: (kind: string) => void }>('sidebarRight')
      if (typeof sidebarRight?.openTab === 'function') {
        try {
          sidebarRight.openTab('chat-import')
          return
        } catch (error) {
          console.warn('[xworkmate-ui] sidebarRight.openTab("chat-import") failed:', error)
        }
      }

      if (typeof document !== 'undefined') {
        const trigger = document.querySelector<HTMLButtonElement>(
          'button[title*="导入会话"], button[aria-label*="导入会话"], button[title*="Import"], button[aria-label*="Import"]',
        )
        if (trigger && typeof trigger.click === 'function') {
          trigger.click()
          return
        }
      }

      layout?.openRightbar?.(true, false)
    },
    insertComposerCommand: (command) => {
      insertPromptIntoTaskSession(ctx, command, 'append', inputActions)
    },
    openBotTeamPanel: (panelId) => {
      resolveLayout()?.selectPanel(panelId)
    },
    openRemoteUrl: (url) => openExternalUrl(url),
  }
}

function slotCardToTemplate(slot: HomeSlotCard): AgentTeamScenarioTemplate {
  return {
    id: slot.scenarioId ?? slot.id,
    category: 'engineering',
    badgeZh: slot.badge,
    badgeEn: slot.badge,
    titleZh: slot.titleZh,
    titleEn: slot.titleEn,
    summaryZh: slot.descriptionZh,
    summaryEn: slot.descriptionEn,
    deliverableZh: slot.descriptionZh,
    deliverableEn: slot.descriptionEn,
    hasHumanGate: false,
    roles: [],
    recommendedPlugins: [{ id: slot.pluginId, label: slot.badge }],
    promptZh: slot.promptZh || `${slot.titleZh}：${slot.descriptionZh}`,
    promptEn: slot.promptEn || `${slot.titleEn}: ${slot.descriptionEn}`,
    source: 'custom',
  }
}

function useResolvedLocale(ctx: HomeClientContext): 'zh' | 'en' {
  const locale = useSyncExternalStore(
    (listener) => ctx.locale.subscribe(listener),
    () => ctx.locale.getSnapshot().active,
    () => 'zh',
  )
  return locale.startsWith('zh') ? 'zh' : 'en'
}

function ConnectedAttachedScenarioBar({
  ctx,
  inputActions,
}: {
  ctx: HomeClientContext
  inputActions?: InputActionsLike
}): ReactElement | null {
  const resolvedLocale = useResolvedLocale(ctx)
  const [attachedScenario, setAttachedScenario] = useState<AttachedScenarioRecord | null>(null)

  useEffect(() => {
    const refresh = (): void => {
      setAttachedScenario(readAttachedScenario())
    }
    refresh()
    return subscribeScenarioStateChanges(refresh)
  }, [])

  if (!attachedScenario) return null

  return (
    <AttachedScenarioBar
      attached={attachedScenario}
      locale={resolvedLocale}
      onReinsert={() => {
        const outcome = attachScenarioToTaskSession(
          {
            id: attachedScenario.id,
            badgeZh: attachedScenario.badgeZh,
            badgeEn: attachedScenario.badgeEn,
            titleZh: attachedScenario.titleZh,
            titleEn: attachedScenario.titleEn,
            deliverableZh: attachedScenario.deliverableZh ?? '',
            deliverableEn: attachedScenario.deliverableEn ?? '',
            roles: [],
            promptZh: attachedScenario.promptZh,
            promptEn: attachedScenario.promptEn,
          },
          {
            startSessionWithPrompt: (prompt, whenDraftExists = 'append') => {
              insertPromptIntoTaskSession(ctx, prompt, whenDraftExists, inputActions)
            },
            selectConversationPanel: () => (ctx.layout ?? ctx.get<LayoutServiceLike>('layout'))?.selectPanel(null),
          },
          resolvedLocale,
          { mode: 'append' },
        )
        setAttachedScenario(outcome.attached)
      }}
      onDetach={() => {
        writeAttachedScenario(null)
        setAttachedScenario(null)
      }}
    />
  )
}

function ConnectedHomeInspiration({
  ctx,
  hero,
}: {
  ctx: HomeClientContext
  hero: boolean
}): ReactElement {
  const resolvedLocale = useResolvedLocale(ctx)
  const isZh = resolvedLocale === 'zh'

  const catalogRegistry = ctx.get<AgentTeamScenarioCatalogRegistry>('agentTeamsCatalog')
  const pluginTemplates = useSyncExternalStore(
    (listener) => (catalogRegistry ? catalogRegistry.subscribe(listener) : () => undefined),
    () => (catalogRegistry ? catalogRegistry.getPluginTemplates() : []),
    () => [],
  )

  const [slots, setSlots] = useState<readonly HomeSlotCard[]>(() => getDefaultHomeSlots())
  const [customTemplates, setCustomTemplates] = useState<readonly AgentTeamScenarioTemplate[]>([])
  const [managerOpen, setManagerOpen] = useState(false)
  const [managerTab, setManagerTab] = useState<HomeManagerTab>('slots')
  const [collapsed, setCollapsed] = useState<boolean>(() =>
    hero ? readInspirationCollapsed(false) : true,
  )
  const [activeSlide, setActiveSlide] = useState(0)
  const [autoPlay, setAutoPlay] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true
    return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  })
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    const refreshFromStorage = (): void => {
      setSlots(readHomeSlots())
      setCustomTemplates(readCustomScenarioTemplates())
    }
    refreshFromStorage()
    return subscribeScenarioStateChanges(refreshFromStorage)
  }, [])

  useEffect(() => {
    setCollapsed(hero ? readInspirationCollapsed(false) : true)
  }, [hero])

  const allCatalogTemplates = mergeAgentTeamScenarios(
    CURATED_AGENT_TEAM_SCENARIOS,
    customTemplates,
    pluginTemplates,
  )
  const slides = buildInspirationSlides(slots, allCatalogTemplates, resolvedLocale)

  useEffect(() => {
    if (activeSlide >= slides.length && slides.length > 0) {
      setActiveSlide(0)
    }
  }, [activeSlide, slides.length])

  useEffect(() => {
    if (collapsed || !autoPlay || paused || managerOpen || slides.length <= 1) return
    const timer = setInterval(() => {
      setActiveSlide((prev) => stepSlideIndex(prev, 1, slides.length))
    }, INSPIRATION_AUTOPLAY_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [collapsed, autoPlay, paused, managerOpen, slides.length])

  const attachTemplate = (template: AgentTeamScenarioTemplate): void => {
    attachScenarioToTaskSession(
      template,
      {
        startSessionWithPrompt: (prompt, whenDraftExists = 'append') => {
          insertPromptIntoTaskSession(ctx, prompt, whenDraftExists)
        },
        selectConversationPanel: () => (ctx.layout ?? ctx.get<LayoutServiceLike>('layout'))?.selectPanel(null),
      },
      resolvedLocale,
      { mode: 'append' },
    )
  }

  const handleSlotClick = (slot: HomeSlotCard): void => {
    if (slot.kind === 'builtin' && slot.builtinCardId) {
      void dispatchStarterCardAction(slot.builtinCardId, createHomeStarterHandlers(ctx))
      return
    }

    const matched =
      (slot.scenarioId
        ? allCatalogTemplates.find((item) => item.id === slot.scenarioId)
        : undefined) ?? slotCardToTemplate(slot)
    attachTemplate(matched)
  }

  const dispatchMemoryPrompt = (prompt: string): void => {
    insertPromptIntoTaskSession(ctx, prompt, 'append')
  }

  const openManager = (tab: HomeManagerTab): void => {
    if (managerOpen && managerTab === tab) {
      setManagerOpen(false)
      return
    }
    setManagerTab(tab)
    setManagerOpen(true)
  }

  const handleToggleCollapsed = (): void => {
    setCollapsed((current) => {
      const next = !current
      if (hero) {
        writeInspirationCollapsed(next)
      }
      return next
    })
  }

  const controls = (
    <div className="xw-home-microbar">
      <button
        type="button"
        className="xw-home-mini-btn"
        data-xw-home-open-slots="true"
        onClick={() => openManager('slots')}
      >
        {isZh ? '替换 / 自定义场景' : 'Customize Slots'}
      </button>
      <button
        type="button"
        className="xw-home-mini-btn"
        data-xw-home-open-memory="true"
        onClick={() => openManager('memory')}
      >
        {isZh ? '✦ 历史记忆总结模板' : '✦ From Memory'}
      </button>
      <button
        type="button"
        className="xw-home-mini-btn"
        data-xw-home-open-import-export="true"
        onClick={() => openManager('import-export')}
      >
        {isZh ? '导入 / 导出' : 'Import / Export'}
      </button>
    </div>
  )

  const drawer = managerOpen ? (
    <HomeSlotManagerDrawer
      activeTab={managerTab}
      locale={resolvedLocale}
      slots={slots}
      catalogTemplates={allCatalogTemplates}
      onTabChange={setManagerTab}
      onSlotsChange={setSlots}
      onAttachScenarioTemplate={attachTemplate}
      onSynthesizeViaAgent={dispatchMemoryPrompt}
      onClose={() => setManagerOpen(false)}
    />
  ) : null

  return (
    <HomeHero
      locale={resolvedLocale}
      slots={slots}
      onSlotClick={handleSlotClick}
      catalogTemplates={allCatalogTemplates}
      onScenarioClick={attachTemplate}
      onOpenCatalogPanel={() => (ctx.layout ?? ctx.get<LayoutServiceLike>('layout'))?.selectPanel('bot-team')}
      collapsed={collapsed}
      onToggleCollapsed={handleToggleCollapsed}
      activeSlide={activeSlide}
      onSlideChange={(idx) => setActiveSlide(stepSlideIndex(idx, 0, slides.length))}
      autoPlay={autoPlay}
      onToggleAutoPlay={() => setAutoPlay((prev) => !prev)}
      onPauseChange={setPaused}
      showAttachedBar={false}
      controls={controls}
      drawer={drawer}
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
    if (!root || typeof document === 'undefined') return

    const node = document.createElement('div')
    node.className = 'xw-inspiration-host'
    node.dataset.xwInspirationHost = 'true'

    const attach = () => {
      const card = root.querySelector('[data-composer-card]')
      const dock = root.querySelector('[data-composer-dock]')
      const parent = card?.parentElement
      if (!card || !parent) {
        if (node.isConnected) node.remove()
        setPortal(null)
        return
      }
      const anchor = dock && dock.parentElement === parent ? dock : card
      if (node.parentElement !== parent || node.previousElementSibling !== anchor) {
        anchor.after(node)
      }
      setPortal((current) => (current === node ? current : node))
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
      {portal && createPortal(<ConnectedHomeInspiration ctx={ctx} hero={hero} />, portal)}
    </div>
  )
}

export const inject = ['slots', 'locale', 'layout']

export function apply(ctx: HomeClientContext): void {
  if (typeof document !== 'undefined') {
    ctx.effect(() => {
      const style = document.createElement('style')
      style.dataset.plugin = '@ai-workspace-lab/xworkmate-ui'
      style.textContent = HOME_INJECTED_CSS
      document.head.appendChild(style)
      return () => {
        style.remove()
      }
    }, 'xworkmate-ui: stylesheet')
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
      (props?: { inputActions?: InputActionsLike }) =>
        createElement(ConnectedAttachedScenarioBar, { ctx, inputActions: props?.inputActions }),
    ),
  )
}
