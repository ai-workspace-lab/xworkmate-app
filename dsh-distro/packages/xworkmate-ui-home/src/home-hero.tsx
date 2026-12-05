/**
 * XWorkmate × DeepSeek Harness collapsible bottom Inspiration Mode ("灵感参考")
 * carousel combining Home starter slots and Bot Team Scenario Catalog templates.
 */
import type { KeyboardEvent, ReactElement, ReactNode } from 'react'
import {
  CURATED_AGENT_TEAM_SCENARIOS,
  isNativeShellAvailable,
  openExternalUrl,
  pickDirectory,
  type AgentTeamScenarioTemplate,
  type AttachedScenarioRecord,
} from '@ai-workspace-lab/xworkmate-ui-layout'
import type { HomeSlotCard } from './home-slots-store.js'
import { AttachedScenarioBar } from './home-slot-manager.js'
import {
  buildInspirationSlides,
  stepSlideIndex,
  type InspirationCardItem,
} from './inspiration-carousel.js'

export type StarterCardId = 'chat-import' | 'deja-recall' | 'agent-teams' | 'remote-desktop'

export type StarterCardAction =
  | { readonly type: 'open-chat-import'; readonly pluginId: 'dsh-chat-import' }
  | { readonly type: 'run-deja-recall'; readonly pluginId: 'dsh-deja'; readonly command: '/deja' }
  | { readonly type: 'launch-agent-teams'; readonly pluginId: '@nanmicoder/dsh-agent-teams'; readonly panelId: 'bot-team' }
  | { readonly type: 'open-remote-desktop'; readonly pluginId: 'ds-harness-remote'; readonly url: 'https://ai-desktop.svc.plus' }

export interface StarterCardDefinition {
  readonly id: StarterCardId
  readonly titleZh: string
  readonly titleEn: string
  readonly descriptionZh: string
  readonly descriptionEn: string
  readonly badge: string
  readonly pluginId: string
  readonly action: StarterCardAction
}

export const XWORKMATE_HOME_STARTER_CARDS: readonly StarterCardDefinition[] = Object.freeze([
  {
    id: 'chat-import',
    titleZh: '导入历史会话',
    titleEn: 'Import Chat History',
    descriptionZh: '从 Claude Code、Codex、Cursor 等 25+ 工具一键导入可续聊会话。',
    descriptionEn: 'Import resumable sessions from Claude Code, Codex, Cursor, and 25+ tools.',
    badge: 'dsh-chat-import',
    pluginId: 'dsh-chat-import',
    action: { type: 'open-chat-import', pluginId: 'dsh-chat-import' },
  },
  {
    id: 'deja-recall',
    titleZh: '跨会话记忆召回',
    titleEn: 'Cross-Session Recall',
    descriptionZh: '通过 /deja 本地索引瞬时召回过往决策、错误排查与上下文。',
    descriptionEn: 'Recall prior decisions and debugging context via local /deja memory index.',
    badge: '/deja',
    pluginId: 'dsh-deja',
    action: { type: 'run-deja-recall', pluginId: 'dsh-deja', command: '/deja' },
  },
  {
    id: 'agent-teams',
    titleZh: '启动 Bot 团队',
    titleEn: 'Launch Bot Team',
    descriptionZh: '调度多智能体协同树（Captain + 成员任务队列与消息总线）。',
    descriptionEn: 'Orchestrate multi-agent collaboration with @nanmicoder/dsh-agent-teams.',
    badge: 'AgentTeams',
    pluginId: '@nanmicoder/dsh-agent-teams',
    action: { type: 'launch-agent-teams', pluginId: '@nanmicoder/dsh-agent-teams', panelId: 'bot-team' },
  },
  {
    id: 'remote-desktop',
    titleZh: '远程桌面 / 设备协同',
    titleEn: 'Remote Desktop & Devices',
    descriptionZh: '通过 ds-harness-remote 加密隧道连接 ai-desktop.svc.plus 远程节点。',
    descriptionEn: 'Connect to remote workspaces via ds-harness-remote and ai-desktop.svc.plus.',
    badge: 'ai-desktop.svc.plus',
    pluginId: 'ds-harness-remote',
    action: {
      type: 'open-remote-desktop',
      pluginId: 'ds-harness-remote',
      url: 'https://ai-desktop.svc.plus',
    },
  },
])

export interface StarterActionHandlers {
  readonly openChatImport?: () => void
  readonly insertComposerCommand?: (command: string) => void
  readonly openBotTeamPanel?: (panelId: 'bot-team') => void
  readonly openRemoteUrl?: (url: string) => Promise<boolean> | boolean | void
}

/**
 * Dispatch the real distro action associated with a starter card.
 */
export async function dispatchStarterCardAction(
  cardId: StarterCardId,
  handlers: StarterActionHandlers,
): Promise<StarterCardDefinition> {
  const card = XWORKMATE_HOME_STARTER_CARDS.find((item) => item.id === cardId)
  if (!card) {
    throw new Error(`Unknown home starter card id: ${String(cardId)}`)
  }

  switch (card.action.type) {
    case 'open-chat-import':
      handlers.openChatImport?.()
      break
    case 'run-deja-recall':
      handlers.insertComposerCommand?.(`${card.action.command} `)
      break
    case 'launch-agent-teams':
      handlers.openBotTeamPanel?.(card.action.panelId)
      break
    case 'open-remote-desktop':
      if (handlers.openRemoteUrl) {
        await handlers.openRemoteUrl(card.action.url)
      } else {
        await openExternalUrl(card.action.url)
      }
      break
  }

  return card
}

/**
 * Pick a workspace directory via Flutter native bridge when present,
 * otherwise delegate to DSH's directory picker callback.
 */
export async function pickWorkspaceDirectory(
  dshDirectoryPicker?: () => Promise<string | null>,
): Promise<string | null> {
  if (isNativeShellAvailable()) {
    const picked = await pickDirectory({ title: '选择工作区目录' })
    if (picked !== null) return picked
  }
  if (dshDirectoryPicker) {
    return dshDirectoryPicker()
  }
  return pickDirectory({ title: '选择工作区目录' })
}

export interface HomeHeroProps {
  readonly locale?: 'zh' | 'en'
  readonly onStarterAction?: (cardId: StarterCardId) => void
  readonly slots?: readonly HomeSlotCard[]
  readonly onSlotClick?: (slot: HomeSlotCard, index: number) => void
  readonly catalogTemplates?: readonly AgentTeamScenarioTemplate[]
  readonly onScenarioClick?: (template: AgentTeamScenarioTemplate) => void
  readonly onOpenCatalogPanel?: () => void
  readonly collapsed?: boolean
  readonly onToggleCollapsed?: () => void
  readonly activeSlide?: number
  readonly onSlideChange?: (index: number) => void
  readonly autoPlay?: boolean
  readonly onToggleAutoPlay?: () => void
  readonly onPauseChange?: (paused: boolean) => void
  readonly attachedScenario?: AttachedScenarioRecord | null
  readonly onReinsertScenario?: () => void
  readonly onDetachScenario?: () => void
  readonly showAttachedBar?: boolean
  readonly controls?: ReactNode
  readonly drawer?: ReactNode
}

export function HomeHero({
  locale = 'zh',
  onStarterAction,
  slots,
  onSlotClick,
  catalogTemplates = CURATED_AGENT_TEAM_SCENARIOS,
  onScenarioClick,
  onOpenCatalogPanel,
  collapsed = false,
  onToggleCollapsed,
  activeSlide = 0,
  onSlideChange,
  autoPlay = true,
  onToggleAutoPlay,
  onPauseChange,
  attachedScenario,
  onReinsertScenario,
  onDetachScenario,
  showAttachedBar = true,
  controls,
  drawer,
}: HomeHeroProps): ReactElement {
  const isZh = locale === 'zh'
  const effectiveSlots: readonly HomeSlotCard[] =
    slots ??
    XWORKMATE_HOME_STARTER_CARDS.map((card) => ({
      id: card.id,
      kind: 'builtin',
      builtinCardId: card.id,
      titleZh: card.titleZh,
      titleEn: card.titleEn,
      descriptionZh: card.descriptionZh,
      descriptionEn: card.descriptionEn,
      badge: card.badge,
      pluginId: card.pluginId,
    }))

  const slides = buildInspirationSlides(effectiveSlots, catalogTemplates, locale)
  const safeSlide = slides.length > 0 ? stepSlideIndex(activeSlide, 0, slides.length) : 0
  const currentSlide = slides[safeSlide]
  const hasMultipleSlides = slides.length > 1

  const handleCardActivate = (item: InspirationCardItem): void => {
    if (item.kind === 'home-slot' && item.slot) {
      if (onSlotClick) {
        onSlotClick(item.slot, item.slotIndex ?? 0)
        return
      }
      if (item.slot.builtinCardId) {
        onStarterAction?.(item.slot.builtinCardId)
      }
      return
    }
    if (item.kind === 'scenario' && item.scenario) {
      onScenarioClick?.(item.scenario)
    }
  }

  const handleSectionKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (collapsed || !hasMultipleSlides) return
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      onSlideChange?.(stepSlideIndex(safeSlide, -1, slides.length))
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      onSlideChange?.(stepSlideIndex(safeSlide, 1, slides.length))
    }
  }

  return (
    <section
      className={collapsed ? 'xw-home-root is-collapsed' : 'xw-home-root'}
      data-xw-home-root="true"
      data-xw-inspiration-collapsed={collapsed ? 'true' : 'false'}
      aria-label={isZh ? '灵感参考' : 'Inspiration'}
      onMouseEnter={() => onPauseChange?.(true)}
      onMouseLeave={() => onPauseChange?.(false)}
      onFocus={() => onPauseChange?.(true)}
      onBlur={() => onPauseChange?.(false)}
      onKeyDown={handleSectionKeyDown}
    >
      {showAttachedBar && attachedScenario && (
        <AttachedScenarioBar
          attached={attachedScenario}
          locale={locale}
          onReinsert={onReinsertScenario}
          onDetach={onDetachScenario}
        />
      )}

      <div className="xw-inspiration-header">
        <div className="xw-inspiration-header-left">
          <button
            type="button"
            className="xw-inspiration-title-btn"
            onClick={() => {
              if (collapsed) onToggleCollapsed?.()
            }}
            aria-label={isZh ? '灵感参考' : 'Inspiration'}
          >
            <span className="xw-inspiration-spark" aria-hidden="true">✦</span>
            <span>{isZh ? '灵感参考' : 'Inspiration'}</span>
          </button>

          {!collapsed && hasMultipleSlides && (
            <div className="xw-carousel-tabs" role="tablist" aria-label={isZh ? '灵感分组' : 'Inspiration slides'}>
              {slides.map((slide, index) => {
                const selected = index === safeSlide
                return (
                  <button
                    key={slide.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    className={selected ? 'xw-carousel-tab is-active' : 'xw-carousel-tab'}
                    data-xw-carousel-tab={slide.id}
                    onClick={() => onSlideChange?.(index)}
                  >
                    {isZh ? slide.labelZh : slide.labelEn}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="xw-inspiration-header-right">
          {!collapsed && hasMultipleSlides && (
            <div className="xw-carousel-nav">
              <button
                type="button"
                className="xw-carousel-nav-btn"
                data-xw-carousel-prev="true"
                aria-label={isZh ? '上一组灵感' : 'Previous slide'}
                title={isZh ? '上一组' : 'Previous'}
                onClick={() => onSlideChange?.(stepSlideIndex(safeSlide, -1, slides.length))}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M7.5 2.5 4 6l3.5 3.5" />
                </svg>
              </button>
              <span className="xw-carousel-counter" aria-live="polite">
                {safeSlide + 1}/{slides.length}
              </span>
              <button
                type="button"
                className="xw-carousel-nav-btn"
                data-xw-carousel-next="true"
                aria-label={isZh ? '下一组灵感' : 'Next slide'}
                title={isZh ? '下一组' : 'Next'}
                onClick={() => onSlideChange?.(stepSlideIndex(safeSlide, 1, slides.length))}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4.5 2.5 8 6 4.5 9.5" />
                </svg>
              </button>
              <button
                type="button"
                className={autoPlay ? 'xw-carousel-nav-btn is-active' : 'xw-carousel-nav-btn'}
                data-xw-carousel-autoplay="true"
                aria-pressed={autoPlay}
                aria-label={autoPlay ? (isZh ? '暂停轮播' : 'Pause rotation') : (isZh ? '开启轮播' : 'Start rotation')}
                title={autoPlay ? (isZh ? '暂停轮播' : 'Pause rotation') : (isZh ? '开启轮播' : 'Start rotation')}
                onClick={() => onToggleAutoPlay?.()}
              >
                {autoPlay ? (
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                    <rect x="3" y="2.5" width="2" height="7" rx="0.6" />
                    <rect x="7" y="2.5" width="2" height="7" rx="0.6" />
                  </svg>
                ) : (
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                    <path d="M3.5 2.5 9.5 6l-6 3.5V2.5Z" />
                  </svg>
                )}
              </button>
            </div>
          )}

          {!collapsed && onOpenCatalogPanel && (
            <button
              type="button"
              className="xw-home-mini-btn"
              data-xw-inspiration-open-catalog="true"
              onClick={onOpenCatalogPanel}
            >
              {isZh ? '全部场景' : 'All Scenarios'}
            </button>
          )}

          <button
            type="button"
            className="xw-inspiration-toggle-btn"
            data-xw-inspiration-toggle="true"
            aria-expanded={!collapsed}
            onClick={() => onToggleCollapsed?.()}
          >
            <span>{collapsed ? (isZh ? '展开' : 'Show') : (isZh ? '收起' : 'Hide')}</span>
            <svg
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              style={collapsed ? undefined : { transform: 'rotate(180deg)' }}
            >
              <path d="M2.5 4.5 6 8l3.5-3.5" />
            </svg>
          </button>
        </div>
      </div>

      {!collapsed && currentSlide && (
        <>
          <div className="xw-inspiration-viewport" key={currentSlide.id}>
            <div
              className="xw-starter-grid"
              data-xw-starter-grid="true"
              data-xw-inspiration-slide={currentSlide.id}
            >
              {currentSlide.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="xw-starter-card"
                  data-xw-starter-card={item.cardAttr}
                  data-xw-starter-slot-kind={item.kind === 'home-slot' ? item.slot?.kind : 'scenario'}
                  onClick={() => handleCardActivate(item)}
                >
                  <div className="xw-starter-card-header">
                    <span className="xw-starter-card-title">
                      {isZh ? item.titleZh : item.titleEn}
                    </span>
                    <span className="xw-starter-card-badge">{item.badge}</span>
                  </div>
                  <p className="xw-starter-card-desc">
                    {isZh ? item.descriptionZh : item.descriptionEn}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {(hasMultipleSlides || controls) && (
            <div className="xw-inspiration-footer">
              <div className="xw-carousel-dots">
                {hasMultipleSlides &&
                  slides.map((slide, index) => {
                    const active = index === safeSlide
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        className={active ? 'xw-carousel-dot is-active' : 'xw-carousel-dot'}
                        data-xw-carousel-dot={String(index)}
                        aria-label={isZh ? `切换到第 ${index + 1} 组：${slide.labelZh}` : `Go to slide ${index + 1}: ${slide.labelEn}`}
                        aria-current={active ? 'true' : undefined}
                        onClick={() => onSlideChange?.(index)}
                      />
                    )
                  })}
              </div>
              {controls && <div className="xw-home-hero-controls">{controls}</div>}
            </div>
          )}

          {drawer}
        </>
      )}
    </section>
  )
}
