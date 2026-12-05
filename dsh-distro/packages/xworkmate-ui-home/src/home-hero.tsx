/**
 * XWorkmate × DeepSeek Harness empty-state home hero, workspace picker pill,
 * and 4 starter cards wired to real distro plugins.
 */
import type { ReactElement, ReactNode } from 'react'
import {
  isNativeShellAvailable,
  openExternalUrl,
  pickDirectory,
  type AttachedScenarioRecord,
} from '@ai-workspace-lab/xworkmate-ui-layout'
import type { HomeSlotCard } from './home-slots-store.js'
import { AttachedScenarioBar } from './home-slot-manager.js'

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
  readonly attachedScenario?: AttachedScenarioRecord | null
  readonly onReinsertScenario?: () => void
  readonly onDetachScenario?: () => void
  readonly controls?: ReactNode
}

export function HomeHero({
  locale = 'zh',
  onStarterAction,
  slots,
  onSlotClick,
  attachedScenario,
  onReinsertScenario,
  onDetachScenario,
  controls,
}: HomeHeroProps): ReactElement {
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

  return (
    <div className="xw-home-root" data-xw-home-root="true">
      {attachedScenario && (
        <AttachedScenarioBar
          attached={attachedScenario}
          locale={locale}
          onReinsert={onReinsertScenario}
          onDetach={onDetachScenario}
        />
      )}
      <div className="xw-starter-grid" data-xw-starter-grid="true">
        {effectiveSlots.map((slot, index) => {
          const cardAttr = slot.kind === 'builtin' && slot.builtinCardId ? slot.builtinCardId : slot.id
          return (
            <button
              key={`${slot.id}-${index}`}
              type="button"
              className="xw-starter-card"
              data-xw-starter-card={cardAttr}
              data-xw-starter-slot-kind={slot.kind}
              onClick={() => {
                if (onSlotClick) {
                  onSlotClick(slot, index)
                  return
                }
                if (slot.builtinCardId) {
                  onStarterAction?.(slot.builtinCardId)
                }
              }}
            >
              <div className="xw-starter-card-header">
                <span className="xw-starter-card-title">
                  {locale === 'zh' ? slot.titleZh : slot.titleEn}
                </span>
                <span className="xw-starter-card-badge">{slot.badge}</span>
              </div>
              <p className="xw-starter-card-desc">
                {locale === 'zh' ? slot.descriptionZh : slot.descriptionEn}
              </p>
            </button>
          )
        })}
      </div>
      {controls && <div className="xw-home-hero-controls">{controls}</div>}
    </div>
  )
}
