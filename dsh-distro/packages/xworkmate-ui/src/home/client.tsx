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

const HOME_INJECTED_CSS = `
.xw-inspiration-host {
  width: 100%;
  max-width: var(--dsh-composer-card-max-width, 760px);
  margin: 8px auto 0;
  box-sizing: border-box;
}

.xw-home-root {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.xw-home-root.is-collapsed {
  gap: 0;
}

.xw-inspiration-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  min-height: 28px;
}

.xw-inspiration-header-left,
.xw-inspiration-header-right,
.xw-carousel-tabs,
.xw-carousel-nav,
.xw-carousel-dots {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.xw-inspiration-title-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border: none;
  border-radius: var(--dsw-radius-sm, 8px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, var(--xw-text-secondary, #667085));
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.xw-inspiration-title-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, var(--xw-hover-bg, #EAEEF6));
  color: var(--dsw-alias-label-primary, var(--xw-text-primary, #1C1B1F));
}

.xw-inspiration-spark {
  color: var(--dsw-alias-state-business-primary, var(--xw-accent-primary, #0B57D0));
}

.xw-carousel-tab,
.xw-carousel-nav-btn,
.xw-inspiration-toggle-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2, var(--xw-border-subtle, #E4E8F0));
  background: var(--dsw-specific-surface-primary, var(--xw-surface-primary, #FFFFFF));
  color: var(--dsw-alias-label-secondary, var(--xw-text-secondary, #667085));
  font: inherit;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease, color 120ms ease;
}

.xw-carousel-nav-btn {
  width: 24px;
  padding: 0;
}

.xw-carousel-tab:hover,
.xw-carousel-nav-btn:hover,
.xw-inspiration-toggle-btn:hover {
  border-color: var(--dsw-alias-state-business-primary, var(--xw-accent-primary, #0B57D0));
  background: var(--dsw-alias-interactive-bg-hover, var(--xw-hover-bg, #EAEEF6));
  color: var(--dsw-alias-label-primary, var(--xw-text-primary, #1C1B1F));
}

.xw-carousel-tab.is-active,
.xw-carousel-nav-btn.is-active {
  background: var(--xw-accent-muted, #E8F0FB);
  border-color: var(--dsw-alias-state-business-primary, var(--xw-accent-primary, #0B57D0));
  color: var(--dsw-alias-state-business-primary, var(--xw-accent-primary, #0B57D0));
  font-weight: 600;
}

.xw-carousel-counter {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-caption, var(--xw-text-secondary, #667085));
  padding: 0 2px;
}

.xw-inspiration-viewport {
  width: 100%;
  animation: xw-inspiration-fade 180ms ease;
}

@keyframes xw-inspiration-fade {
  from {
    opacity: 0;
    transform: translateY(3px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.xw-starter-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  width: 100%;
  margin: 0 auto;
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
  font-size: 13px;
  font-weight: 600;
  color: var(--xw-text-primary, #1C1B1F);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.xw-starter-card-badge {
  flex: 0 0 auto;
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
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.xw-starter-card:focus-visible,
.xw-carousel-tab:focus-visible,
.xw-carousel-nav-btn:focus-visible,
.xw-inspiration-toggle-btn:focus-visible,
.xw-carousel-dot:focus-visible {
  outline: 2px solid var(--xw-accent-primary, #0B57D0);
  outline-offset: 2px;
}

.xw-inspiration-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.xw-carousel-dot {
  width: 6px;
  height: 6px;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: var(--dsw-alias-border-l2, #CBD5E1);
  cursor: pointer;
  transition: width 140ms ease, background-color 140ms ease;
}

.xw-carousel-dot.is-active {
  width: 16px;
  background: var(--dsw-alias-state-business-primary, var(--xw-accent-primary, #0B57D0));
}

@media (max-width: 600px) {
  .xw-starter-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (prefers-reduced-motion: reduce) {
  .xw-starter-card,
  .xw-inspiration-viewport,
  .xw-carousel-dot {
    animation: none;
    transition: none;
  }
  .xw-starter-card:hover {
    transform: none;
  }
}

.xw-attached-scenario-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  width: 100%;
  max-width: var(--dsh-composer-card-max-width, 760px);
  margin: 0 auto;
  box-sizing: border-box;
  padding: 6px 10px;
  border-radius: 10px;
  border: 1px solid var(--xw-accent-primary, #0B57D0);
  background: var(--xw-accent-muted, #E8F0FB);
  color: var(--xw-text-primary, #1C1B1F);
  font-size: 12px;
}
.xw-attached-scenario-info {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-attached-scenario-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--xw-accent-primary, #0B57D0);
}
.xw-attached-scenario-label {
  font-weight: 600;
}
.xw-attached-scenario-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.xw-home-hero-controls {
  margin-left: auto;
}

.xw-home-microbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  flex-wrap: wrap;
}
.xw-home-mini-btn,
.xw-home-tab-btn,
.xw-home-primary-btn {
  padding: 4px 9px;
  border-radius: 8px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-primary, #FFFFFF);
  color: var(--xw-text-secondary, #667085);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}
.xw-home-mini-btn:hover,
.xw-home-tab-btn:hover {
  border-color: var(--xw-accent-primary, #0B57D0);
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-home-tab-btn.is-active {
  background: var(--xw-accent-muted, #E8F0FB);
  border-color: var(--xw-accent-primary, #0B57D0);
  color: var(--xw-accent-primary, #0B57D0);
  font-weight: 600;
}
.xw-home-primary-btn {
  background: var(--xw-accent-primary, #0B57D0);
  border-color: transparent;
  color: #FFFFFF;
  font-weight: 600;
}
.xw-home-manager {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 2px;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-secondary, #F4F6FA);
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-home-manager-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-home-manager-tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.xw-home-slots-body,
.xw-home-section-col {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.xw-home-slot-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-primary, #FFFFFF);
}
.xw-home-slot-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-home-slot-index {
  font-size: 11px;
  font-weight: 600;
  color: var(--xw-text-secondary, #667085);
}
.xw-home-slot-name {
  font-size: 13px;
  font-weight: 600;
}
.xw-home-slot-controls,
.xw-home-edit-row,
.xw-home-actions-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}
.xw-home-edit-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 6px;
  border-top: 1px dashed var(--xw-border-subtle, #E4E8F0);
}
.xw-home-select,
.xw-home-input,
.xw-home-textarea {
  padding: 6px 9px;
  border-radius: 8px;
  border: 1px solid var(--xw-border-subtle, #CBD5E1);
  background: var(--xw-surface-primary, #FFFFFF);
  color: inherit;
  font: inherit;
  font-size: 12px;
}
.xw-home-input {
  flex: 1 1 160px;
}
.xw-home-textarea {
  width: 100%;
  box-sizing: border-box;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  resize: vertical;
}
.xw-home-help {
  font-size: 12px;
  color: var(--xw-text-secondary, #667085);
}
.xw-home-checkbox-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-home-error {
  font-size: 12px;
  color: #DC2626;
}
body[data-ds-dark-theme] .xw-carousel-tab,
body[data-ds-dark-theme] .xw-carousel-nav-btn,
body[data-ds-dark-theme] .xw-inspiration-toggle-btn,
body[data-ds-dark-theme] .xw-starter-card,
body[data-ds-dark-theme] .xw-home-slot-row,
body[data-ds-dark-theme] .xw-home-select,
body[data-ds-dark-theme] .xw-home-input,
body[data-ds-dark-theme] .xw-home-textarea,
body[data-ds-dark-theme] .xw-home-mini-btn,
body[data-ds-dark-theme] .xw-home-tab-btn {
  background: var(--xw-surface-primary, #171C28);
  border-color: var(--xw-border-subtle, #2A3244);
  color: var(--xw-text-primary, #E6E1E5);
}
body[data-ds-dark-theme] .xw-starter-card:hover {
  background: var(--xw-surface-secondary, #1E2433);
}
body[data-ds-dark-theme] .xw-carousel-tab.is-active,
body[data-ds-dark-theme] .xw-carousel-nav-btn.is-active,
body[data-ds-dark-theme] .xw-home-tab-btn.is-active {
  background: var(--xw-accent-muted, rgba(103, 158, 254, 0.16));
  border-color: var(--dsw-alias-state-business-primary, var(--xw-accent-primary, #679EFE));
  color: var(--dsw-alias-state-business-primary, var(--xw-accent-primary, #679EFE));
}
body[data-ds-dark-theme] .xw-home-manager {
  background: var(--xw-surface-secondary, #1E2433);
  border-color: var(--xw-border-subtle, #2A3244);
}
`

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
