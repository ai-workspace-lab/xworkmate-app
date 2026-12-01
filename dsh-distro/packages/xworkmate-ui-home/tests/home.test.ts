import { describe, expect, it, vi, afterEach } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  HomeHero,
  XWORKMATE_HOME_STARTER_CARDS,
  dispatchStarterCardAction,
  pickWorkspaceDirectory,
} from '../src/index.js'

afterEach(() => {
  delete (globalThis as Record<string, unknown>).window
})

describe('@ai-workspace-lab/xworkmate-ui-home', () => {
  it('defines the 4 distro starter cards wired to real plugins', () => {
    expect(XWORKMATE_HOME_STARTER_CARDS.map((card) => card.titleZh)).toEqual([
      '导入历史会话',
      '跨会话记忆召回',
      '启动 Bot 团队',
      '远程桌面 / 设备协同',
    ])
    expect(XWORKMATE_HOME_STARTER_CARDS.map((card) => card.pluginId)).toEqual([
      'dsh-chat-import',
      'dsh-deja',
      '@nanmicoder/dsh-agent-teams',
      'ds-harness-remote',
    ])
  })

  it('dispatches starter card actions to matching distro handlers', async () => {
    const openChatImport = vi.fn()
    const insertComposerCommand = vi.fn()
    const openBotTeamPanel = vi.fn()
    const openRemoteUrl = vi.fn().mockResolvedValue(true)

    const handlers = {
      openChatImport,
      insertComposerCommand,
      openBotTeamPanel,
      openRemoteUrl,
    }

    await dispatchStarterCardAction('chat-import', handlers)
    expect(openChatImport).toHaveBeenCalledTimes(1)

    await dispatchStarterCardAction('deja-recall', handlers)
    expect(insertComposerCommand).toHaveBeenCalledWith('/deja ')

    await dispatchStarterCardAction('agent-teams', handlers)
    expect(openBotTeamPanel).toHaveBeenCalledWith('bot-team')

    await dispatchStarterCardAction('remote-desktop', handlers)
    expect(openRemoteUrl).toHaveBeenCalledWith('https://ai-desktop.svc.plus')
  })

  it('prefers native-bridge-client pickDirectory when Flutter shell is available and falls back to DSH picker', async () => {
    const dshPicker = vi.fn().mockResolvedValue('/tmp/dsh-fallback')
    await expect(pickWorkspaceDirectory(dshPicker)).resolves.toBe('/tmp/dsh-fallback')
    expect(dshPicker).toHaveBeenCalledTimes(1)

    const nativePick = vi.fn().mockResolvedValue('/Users/dev/xworkmate-repo')
    ;(globalThis as Record<string, unknown>).window = {
      xworkmateNative: {
        pickDirectory: nativePick,
      },
    }
    await expect(pickWorkspaceDirectory(dshPicker)).resolves.toBe('/Users/dev/xworkmate-repo')
    expect(nativePick).toHaveBeenCalledTimes(1)
  })

  it('renders four starter cards without duplicating the native hero or workspace picker', () => {
    const html = renderToStaticMarkup(createElement(HomeHero))
    expect(html).not.toContain('XWorkmate × DeepSeek Harness')
    expect(html).not.toContain('xw-workspace-pill')
    expect(html.match(/data-xw-starter-card=/g)).toHaveLength(4)
    expect(html).toContain('导入历史会话')
    expect(html).toContain('跨会话记忆召回')
    expect(html).toContain('启动 Bot 团队')
    expect(html).toContain('远程桌面 / 设备协同')
    expect(html).toContain('ai-desktop.svc.plus')
  })
})
