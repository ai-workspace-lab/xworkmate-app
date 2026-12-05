/**
 * Browser half of @ai-workspace-lab/xworkmate-ui-home.
 * Mounts HomeHero into DSH empty-state conversation dock / home slot
 * and wires starter cards to dsh-chat-import, dsh-deja, dsh-agent-teams, and ds-harness-remote.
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
} from '@ai-workspace-lab/xworkmate-ui-layout'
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
  HomeSlotManagerDrawer,
  type HomeManagerTab,
} from './home-slot-manager.js'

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
          console.warn('[xworkmate-ui-home] sidebarRight.openTab("chat-import") failed:', error)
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
.xw-home-root {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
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

[data-conversation-content]:not([data-content-phase="hero"]) .xw-starter-grid,
[data-conversation-content]:not([data-content-phase="hero"]) .xw-home-hero-controls { display: none; }
.xw-starter-card:focus-visible { outline: 2px solid var(--xw-accent-primary); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) {
  .xw-starter-card { transition: none; }
  .xw-starter-card:hover { transform: none; }
}

.xw-attached-scenario-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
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
  margin-top: 6px;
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
body[data-ds-dark-theme] .xw-home-manager {
  background: var(--xw-surface-secondary, #1E2433);
  border-color: var(--xw-border-subtle, #2A3244);
}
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

function ConnectedHomeHero({
  ctx,
  inputActions,
}: {
  ctx: HomeClientContext
  inputActions?: InputActionsLike
}): ReactElement {
  const locale = useSyncExternalStore(
    (listener) => ctx.locale.subscribe(listener),
    () => ctx.locale.getSnapshot().active,
    () => 'zh',
  )
  const resolvedLocale: 'zh' | 'en' = locale.startsWith('zh') ? 'zh' : 'en'
  const isZh = resolvedLocale === 'zh'

  const catalogRegistry = ctx.get<AgentTeamScenarioCatalogRegistry>('agentTeamsCatalog')
  const pluginTemplates = useSyncExternalStore(
    (listener) => (catalogRegistry ? catalogRegistry.subscribe(listener) : () => undefined),
    () => (catalogRegistry ? catalogRegistry.getPluginTemplates() : []),
    () => [],
  )

  const [slots, setSlots] = useState<readonly HomeSlotCard[]>(() => getDefaultHomeSlots())
  const [customTemplates, setCustomTemplates] = useState<readonly AgentTeamScenarioTemplate[]>([])
  const [attachedScenario, setAttachedScenario] = useState<AttachedScenarioRecord | null>(null)
  const [managerOpen, setManagerOpen] = useState(false)
  const [managerTab, setManagerTab] = useState<HomeManagerTab>('slots')

  useEffect(() => {
    const refreshFromStorage = (): void => {
      setSlots(readHomeSlots())
      setCustomTemplates(readCustomScenarioTemplates())
      setAttachedScenario(readAttachedScenario())
    }
    refreshFromStorage()
    return subscribeScenarioStateChanges(refreshFromStorage)
  }, [])

  const allCatalogTemplates = mergeAgentTeamScenarios(
    CURATED_AGENT_TEAM_SCENARIOS,
    customTemplates,
    pluginTemplates,
  )

  const attachTemplate = (template: AgentTeamScenarioTemplate): void => {
    const outcome = attachScenarioToTaskSession(
      template,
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
  }

  const handleSlotClick = (slot: HomeSlotCard): void => {
    if (slot.kind === 'builtin' && slot.builtinCardId) {
      void dispatchStarterCardAction(slot.builtinCardId, createHomeStarterHandlers(ctx, inputActions))
      return
    }

    const matched =
      (slot.scenarioId
        ? allCatalogTemplates.find((item) => item.id === slot.scenarioId)
        : undefined) ?? slotCardToTemplate(slot)
    attachTemplate(matched)
  }

  const dispatchMemoryPrompt = (prompt: string): void => {
    insertPromptIntoTaskSession(ctx, prompt, 'append', inputActions)
  }

  const openManager = (tab: HomeManagerTab): void => {
    if (managerOpen && managerTab === tab) {
      setManagerOpen(false)
      return
    }
    setManagerTab(tab)
    setManagerOpen(true)
  }

  const controls = (
    <>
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
      {managerOpen && (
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
      )}
    </>
  )

  return (
    <HomeHero
      locale={resolvedLocale}
      slots={slots}
      onSlotClick={handleSlotClick}
      attachedScenario={attachedScenario}
      onReinsertScenario={() => {
        if (!attachedScenario) return
        attachTemplate({
          id: attachedScenario.id,
          category: 'engineering',
          badgeZh: attachedScenario.badgeZh,
          badgeEn: attachedScenario.badgeEn,
          titleZh: attachedScenario.titleZh,
          titleEn: attachedScenario.titleEn,
          summaryZh: attachedScenario.deliverableZh ?? '',
          summaryEn: attachedScenario.deliverableEn ?? '',
          deliverableZh: attachedScenario.deliverableZh ?? '',
          deliverableEn: attachedScenario.deliverableEn ?? '',
          hasHumanGate: false,
          roles: [],
          recommendedPlugins: [],
          promptZh: attachedScenario.promptZh,
          promptEn: attachedScenario.promptEn,
        })
      }}
      onDetachScenario={() => {
        writeAttachedScenario(null)
        setAttachedScenario(null)
      }}
      controls={controls}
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

export const inject = ['slots', 'locale', 'layout']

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
      (props?: { inputActions?: InputActionsLike }) =>
        createElement(ConnectedHomeHero, { ctx, inputActions: props?.inputActions }),
    ),
  )
}
