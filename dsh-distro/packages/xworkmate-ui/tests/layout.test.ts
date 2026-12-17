import { describe, expect, it, vi, afterEach } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { apply, BotTeamPanel, SessionTerminalButton } from '../src/layout/client.js'
import {
  PREFERRED_WORKBENCH_SIDEBAR,
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
  WEB_WORKSPACE_APPS,
  WebWorkspacePanel,
  XWORKMATE_NAV_ITEMS,
  XWORKMATE_SESSION_GROUPS,
  XWorkmateShell,
  clampSidebarWidth,
  controlEmbeddedWebPane,
  dispatchNavAction,
  filterAndGroupSessions,
  getPlatformInfo,
  hasEmbeddedWebPaneSupport,
  hideEmbeddedWebPane,
  isNativeShellAvailable,
  openExternalUrl,
  pickDirectory,
  readStoredWebWorkspaceUrls,
  requestWebWorkspaceNavigation,
  revealInFinder,
  showEmbeddedWebPane,
  toggleBetterSidebarDrawer,
  validateWebWorkspaceUrl,
} from '../src/index.js'

afterEach(() => {
  delete (globalThis as Record<string, unknown>).window
})

describe('../src/layout/index.js', () => {
  it('inherits the selected dark palette for Bot Team and leaves native composer controls to DSH', () => {
    const styleElement = { dataset: {}, textContent: '', remove: vi.fn() }
    vi.stubGlobal('document', {
      createElement: vi.fn().mockReturnValue(styleElement),
      head: { appendChild: vi.fn() },
    })
    try {
      apply({
        slots: { inject: () => () => undefined, register: () => () => undefined },
        layout: { selectPanel: vi.fn() },
        get: () => undefined,
        effect: (mount) => { mount() },
      })
      expect(styleElement.textContent).not.toMatch(/body\[data-ds-dark-theme\] \.xw-bot-team-panel/)
      expect(styleElement.textContent).toMatch(/\.xw-panel-card\s*\{[^}]*var\(--xw-radius-card/)
      expect(styleElement.textContent).toMatch(/\.xw-scenario-hover-sheet\s*\{[^}]*var\(--xw-surface-primary/)
      expect(styleElement.textContent).toMatch(/\.xw-scenario-btn-primary\s*\{[^}]*var\(--xw-button-fill[^}]*var\(--xw-accent-foreground/)
      expect(styleElement.textContent).not.toContain('[data-composer-card]')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('opens a bottom terminal using the composer slot’s session identity', () => {
    const openTab = vi.fn()
    const selectPanel = vi.fn()
    const startSession = vi.fn()
    const slots = new Set<string>()
    const registered: Record<string, unknown>[] = []
    const provided = new Map<string, unknown>()
    const registeredComponents = new Map<string, (props: Record<string, unknown>) => unknown>()
    const context: Parameters<typeof apply>[0] = {
      slots: {
        inject: (_name, mount) => mount(),
        register: (options, component) => {
          slots.add(String(options.name))
          registered.push(options)
          registeredComponents.set(`${String(options.name)}:${String(options.key ?? options.id ?? '')}`, component)
          return () => undefined
        },
      },
      layout: { selectPanel },
      provide: (name, value) => {
        provided.set(name, value)
        return () => provided.delete(name)
      },
      get: <T,>(name: string) => ({
        betterSidebar: { getTab: () => ({}), isTabEnabled: () => true, openTab },
        webTerminals: {},
        uiWorkspace: { startSession },
      } as Record<string, T>)[name],
      effect: () => undefined,
    }
    apply(context)
    expect(slots.has('conversation.session.header.utilities')).toBe(false)
    expect(slots.has('conversation.hero.frame')).toBe(false)
    expect(slots.has('conversation.input.left')).toBe(true)
    expect(registered.some((opts) => opts.name === 'main' && opts.key === 'workbench')).toBe(false)
    expect(registered.some((opts) => opts.name === 'sidebar.panellist' && opts.id === 'workbench')).toBe(false)
    const botTeamMain = registered.find((opts) => opts.name === 'main' && opts.key === 'bot-team')
    expect((botTeamMain?.children as Record<string, unknown>)?.['bot-team.catalog']).toEqual({
      kind: 'list',
      scope: 'root',
    })
    expect((botTeamMain?.children as Record<string, unknown>)?.['bot-team.scenario-detail']).toEqual({
      kind: 'list',
      scope: 'root',
    })
    expect((botTeamMain?.children as Record<string, unknown>)?.['bot-team.status-cards']).toEqual({
      kind: 'list',
      scope: 'root',
    })
    expect((botTeamMain?.children as Record<string, unknown>)?.['bot-team.sections']).toEqual({
      kind: 'list',
      scope: 'root',
    })
    const renderedBotTeam = renderToStaticMarkup(
      createElement(BotTeamPanel, {
        onOpenAgentTeams: () => undefined,
        onOpenMarket: () => undefined,
        renderSlot: (slotName) =>
          createElement('div', { 'data-slot': slotName }, `Slot:${slotName}`),
      }),
    )
    expect(renderedBotTeam).toContain('data-slot="bot-team.catalog"')
    expect(renderedBotTeam).not.toContain('data-slot="bot-team.status-cards"')
    expect(renderedBotTeam).not.toContain('data-slot="bot-team.sections"')
    expect(renderedBotTeam).toContain('data-xw-scenario-catalog="true"')
    expect(renderedBotTeam.match(/data-xw-scenario-card=/g)).toHaveLength(9)
    expect(renderedBotTeam.match(/data-xw-scenario-visual="true"/g)).toHaveLength(9)
    expect(renderedBotTeam).not.toContain('data-xw-dbot-section="reserved"')

    const renderedSreDetail = renderToStaticMarkup(
      createElement(BotTeamPanel, {
        onOpenAgentTeams: () => undefined,
        onOpenMarket: () => undefined,
        initialActiveScenarioId: 'sre-closed-loop',
        renderSlot: (slotName) =>
          createElement('div', { 'data-slot': slotName }, `Slot:${slotName}`),
      }),
    )
    expect(renderedSreDetail).toContain('data-xw-scenario-detail="sre-closed-loop"')
    expect(renderedSreDetail).toContain('data-xw-scenario-back="true"')
    expect(renderedSreDetail).toContain('data-slot="bot-team.status-cards"')
    expect(renderedSreDetail).toContain('data-slot="bot-team.sections"')
    expect(renderedSreDetail).toContain('data-slot="bot-team.scenario-detail"')

    const renderedCronDetail = renderToStaticMarkup(
      createElement(BotTeamPanel, {
        onOpenAgentTeams: () => undefined,
        onOpenMarket: () => undefined,
        initialActiveScenarioId: 'daily-briefing-cron',
        renderSlot: (slotName) =>
          createElement('div', { 'data-slot': slotName }, `Slot:${slotName}`),
      }),
    )
    expect(renderedCronDetail).toContain('data-xw-scenario-detail="daily-briefing-cron"')
    expect(renderedCronDetail).toContain('data-slot="bot-team.scenario-detail"')
    expect(renderedCronDetail).not.toContain('data-slot="bot-team.status-cards"')
    expect(renderedCronDetail).not.toContain('data-slot="bot-team.sections"')

    const botTeamFactory = registeredComponents.get('main:bot-team')
    expect(botTeamFactory).toBeDefined()
    const botTeamElement = botTeamFactory?.({
      renderSlot: () => null,
    }) as { props?: { onLaunchScenario?: (tpl: { id: string; promptZh: string; promptEn: string }) => void; onOpenMarket?: () => void } }
    botTeamElement?.props?.onLaunchScenario?.({
      id: 'sre-closed-loop',
      promptZh: 'Launch SRE Loop',
      promptEn: 'Launch SRE Loop',
    })
    expect(startSession).toHaveBeenCalledWith(undefined, {
      prompt: 'Launch SRE Loop',
      whenDraftExists: 'append',
    })
    expect(selectPanel).toHaveBeenCalledWith(null)

    botTeamElement?.props?.onOpenMarket?.()
    expect(selectPanel).toHaveBeenCalledWith('plugins')

    const catalogRegistry = provided.get('agentTeamsCatalog') as {
      register: (tpl: unknown, ownerPluginId?: string) => () => void
    }
    expect(catalogRegistry).toBeDefined()
    const disposePluginTemplate = catalogRegistry.register(
      {
        id: 'plugin-provided-template',
        category: 'engineering',
        badgeZh: '扩展',
        badgeEn: 'Plugin',
        titleZh: '插件注入的扩展场景',
        titleEn: 'Plugin Injected Scenario',
        summaryZh: '验证运行时扩展',
        summaryEn: 'Verify runtime extension',
        deliverableZh: '扩展产物',
        deliverableEn: 'Extension Artifact',
        hasHumanGate: false,
        roles: [{ id: 'worker', labelZh: 'Worker', labelEn: 'Worker' }],
        recommendedPlugins: [{ id: '@nanmicoder/dsh-agent-teams', label: 'AgentTeams', required: true }],
        promptZh: '运行插件注入的 AgentTeams 模板',
        promptEn: 'Run plugin-injected AgentTeams template',
      },
      '@community/dsh-ext',
    )
    const renderedWithProvidedPlugin = renderToStaticMarkup(
      createElement(BotTeamPanel, {
        onOpenAgentTeams: () => undefined,
        onOpenMarket: () => undefined,
        registry: catalogRegistry as Parameters<typeof BotTeamPanel>[0]['registry'],
      }),
    )
    expect(renderedWithProvidedPlugin.match(/data-xw-scenario-card=/g)).toHaveLength(10)
    expect(renderedWithProvidedPlugin).toContain('插件注入的扩展场景')
    expect(renderedWithProvidedPlugin).toContain('data-xw-scenario-plugin-source="@community/dsh-ext"')
    disposePluginTemplate()

    expect(registered.some((opts) => opts.name === 'main' && opts.key === 'beakro-web')).toBe(true)
    expect(registered.some((opts) => opts.name === 'main' && opts.key === 'slack-web')).toBe(true)
    expect(registered.some((opts) => opts.name === 'sidebar.panellist' && opts.id === 'beakro-web')).toBe(false)
    expect(registered.some((opts) => opts.name === 'sidebar.panellist' && opts.id === 'slack-web')).toBe(false)

    const beakroFactory = registeredComponents.get('main:beakro-web')
    const slackFactory = registeredComponents.get('main:slack-web')
    expect(beakroFactory).toBeDefined()
    expect(slackFactory).toBeDefined()
    const beakroEl = beakroFactory?.({}) as { props?: { appId?: string; onSwitchApp?: (id: string) => void; onBackToChat?: () => void } }
    expect(beakroEl?.props?.appId).toBe('beakro')
    beakroEl?.props?.onSwitchApp?.('slack')
    expect(selectPanel).toHaveBeenCalledWith('slack-web')
    beakroEl?.props?.onBackToChat?.()
    expect(selectPanel).toHaveBeenCalledWith(null)

    const button = SessionTerminalButton({ ctx: context, sessionId: 'current-session' })!
    expect(button.type).toBe('button')
    expect(button.props['data-xw-session-terminal']).toBe(true)
    expect(button.props.className).toBe('xw-session-terminal')
    expect(button.props['aria-label']).toBe('会话终端')
    button.props.onClick()
    expect(openTab).toHaveBeenCalledWith({ type: 'terminal-bottom', target: 'bottom' }, { sessionId: 'current-session' })

    expect(SessionTerminalButton({ ctx: context, sessionId: undefined })).toBeNull()

    const leftSlot = registeredComponents.get('conversation.input.left:xworkmate-session-terminal')
    expect(leftSlot).toBeDefined()
    const slotElement = leftSlot!({ sessionId: 'slot-session-id' }) as ReactElement<{ ctx: typeof context; sessionId?: string }>
    const slotRendered = renderToStaticMarkup(slotElement)
    expect(slotRendered).toContain('data-xw-session-terminal')
    expect(slotRendered).toContain('xw-session-terminal-label')
    const slotButton = SessionTerminalButton(slotElement.props)!
    slotButton.props.onClick()
    expect(openTab).toHaveBeenCalledWith({ type: 'terminal-bottom', target: 'bottom' }, { sessionId: 'slot-session-id' })
  })

  it('defines the 4 XWorkmate primary nav items mapped to real DSH panels', () => {
    expect(XWORKMATE_NAV_ITEMS.map((item) => item.labelZh)).toEqual([
      '工作台',
      '新对话',
      'Bot 团队',
      '定时任务',
    ])

    const selectPanel = vi.fn()
    const startSession = vi.fn()
    const openAgentTeams = vi.fn()
    const toggleTaskBoard = vi.fn()
    const handlers = { selectPanel, startSession, openAgentTeams, toggleTaskBoard }

    dispatchNavAction('workbench', handlers)
    expect(selectPanel).toHaveBeenCalledWith('workbench')
    expect(toggleTaskBoard).toHaveBeenCalledTimes(1)

    dispatchNavAction('new-conversation', handlers)
    expect(selectPanel).toHaveBeenCalledWith(null)
    expect(startSession).toHaveBeenCalledTimes(1)

    dispatchNavAction('bot-team', handlers)
    expect(selectPanel).toHaveBeenCalledWith('bot-team')
    expect(openAgentTeams).toHaveBeenCalledTimes(1)

    dispatchNavAction('schedules', handlers)
    expect(selectPanel).toHaveBeenCalledWith('schedules')
  })

  it('designates dsh-better-sidebar as sole workbench sidebar and routes drawer toggle directly', () => {
    expect(PREFERRED_WORKBENCH_SIDEBAR).toBe('dsh-better-sidebar')

    const toggle = vi.fn()
    expect(toggleBetterSidebarDrawer({ betterSidebar: { toggle } })).toBe('toggled')
    expect(toggle).toHaveBeenCalledTimes(1)

    const openTab = vi.fn()
    const openRightbar = vi.fn()
    const closeRightbar = vi.fn()
    expect(
      toggleBetterSidebarDrawer({
        betterSidebar: { openTab },
        layout: { openRightbar, closeRightbar },
      }),
    ).toBe('opened')
    expect(openTab).toHaveBeenCalledWith({ kind: 'files' })
    expect(openRightbar).toHaveBeenCalledWith(true, false)
  })

  it('clamps sidebar widths within [264, 420] with default 280', () => {
    expect(SIDEBAR_DEFAULT_WIDTH).toBe(280)
    expect(SIDEBAR_MIN_WIDTH).toBe(264)
    expect(SIDEBAR_MAX_WIDTH).toBe(420)
    expect(clampSidebarWidth(120)).toBe(264)
    expect(clampSidebarWidth(312.6)).toBe(313)
    expect(clampSidebarWidth(900)).toBe(420)
  })

  it('groups and filters sessions across Local DSH, bridge.svc.plus, and ds-harness-remote', () => {
    expect(XWORKMATE_SESSION_GROUPS.map((g) => g.id)).toEqual(['local', 'gateway', 'remote'])
    const grouped = filterAndGroupSessions(
      [
        { id: 's1', title: 'Local Build', group: 'local' },
        { id: 's2', title: 'Gateway Sync', group: 'gateway' },
        { id: 's3', title: 'Remote Desktop', group: 'remote' },
      ],
      'gateway',
    )
    expect(grouped[0].items).toHaveLength(0)
    expect(grouped[1].items).toHaveLength(1)
    expect(grouped[1].items[0].id).toBe('s2')
    expect(grouped[2].items).toHaveLength(0)
  })

  it('renders lightweight left/center shell without redundant custom right-drawer', () => {
    const html = renderToStaticMarkup(
      createElement(XWorkmateShell, {
        betterSidebarOpen: true,
      }),
    )
    expect(html).toContain('XWorkmate')
    expect(html).toContain('工作台')
    expect(html).toContain('新对话')
    expect(html).toContain('Bot 团队')
    expect(html).toContain('定时任务')
    expect(html).toContain('accounts.svc.plus')
    expect(html).toContain('本地操作员')
    expect(html).toContain('对话工作流')
    expect(html).toContain('渲染')
    expect(html).toContain('已连接 · 127.0.0.1')
    expect(html).toContain('data-xw-right-drawer-toggle="dsh-better-sidebar"')
    expect(html).not.toContain('class="xw-right-drawer"')
    expect(html).not.toContain('data-xw-custom-drawer')
  })

  it('falls back safely in native-bridge-client when window.xworkmateNative is undefined', async () => {
    expect(isNativeShellAvailable()).toBe(false)
    await expect(pickDirectory()).resolves.toBeNull()
    await expect(openExternalUrl('https://accounts.svc.plus')).resolves.toBe(false)
    await expect(openExternalUrl('javascript:alert(1)')).resolves.toBe(false)
    await expect(revealInFinder('/tmp/project')).resolves.toBe(false)
    const info = await getPlatformInfo()
    expect(info.isNativeShell).toBe(false)
  })

  it('delegates to window.xworkmateNative when Flutter shell bridge is mounted', async () => {
    const pickMock = vi.fn().mockResolvedValue('/Users/dev/workspace')
    const openMock = vi.fn().mockResolvedValue(true)
    const revealMock = vi.fn().mockResolvedValue(true)
    const infoMock = vi.fn().mockResolvedValue({
      platform: 'darwin',
      arch: 'arm64',
      isNativeShell: true,
      appVersion: '1.2.0',
    })

    ;(globalThis as Record<string, unknown>).window = {
      xworkmateNative: {
        pickDirectory: pickMock,
        openExternalUrl: openMock,
        revealInFinder: revealMock,
        getPlatformInfo: infoMock,
      },
    }

    expect(isNativeShellAvailable()).toBe(true)
    await expect(pickDirectory({ title: 'Select workspace' })).resolves.toBe('/Users/dev/workspace')
    await expect(openExternalUrl('https://bridge.svc.plus')).resolves.toBe(true)
    await expect(revealInFinder('/Users/dev/workspace')).resolves.toBe(true)
    await expect(getPlatformInfo()).resolves.toMatchObject({
      platform: 'darwin',
      arch: 'arm64',
      isNativeShell: true,
    })
  })

  it('enforces built-in non-removable policy and includes XConnect-One status', async () => {
    const mod = await import('../src/index.js')
    expect(mod.BUILT_IN_PLUGIN_POLICY).toEqual({
      defaultEnabled: true,
      userToggleable: true,
      removable: false,
    })
    expect(mod.isBuiltInPluginRemovable({ builtIn: true })).toBe(false)
    expect(mod.isBuiltInPluginRemovable({ removable: false })).toBe(false)
    expect(mod.isBuiltInPluginRemovable({ builtIn: false, removable: true })).toBe(true)

    expect(mod.DEFAULT_SERVICES.some((s) => s.id === 'xconnectOne' && s.label === 'XConnect-One Overlay')).toBe(true)
  })

  it('validates Beakro & Slack workspace URLs, renders browser iframe/fallback, and delegates native embedded panes', async () => {
    expect(WEB_WORKSPACE_APPS.map((a) => a.id)).toEqual(['beakro', 'slack'])
    expect(validateWebWorkspaceUrl('beakro', 'https://beakro.guance.com/')).toEqual({
      ok: true,
      url: 'https://beakro.guance.com/',
    })
    expect(validateWebWorkspaceUrl('slack', 'https://app.slack.com/client/T123/C456')).toEqual({
      ok: true,
      url: 'https://app.slack.com/client/T123/C456',
    })
    expect(validateWebWorkspaceUrl('beakro', 'http://beakro.guance.com/').ok).toBe(false)
    expect(validateWebWorkspaceUrl('beakro', 'https://app.slack.com/client').ok).toBe(false)
    expect(validateWebWorkspaceUrl('slack', 'https://evil.example.com/').ok).toBe(false)

    // Browser mode: Beakro uses iframe, Slack uses fallback card
    expect(hasEmbeddedWebPaneSupport()).toBe(false)
    const beakroBrowserHtml = renderToStaticMarkup(createElement(WebWorkspacePanel, { appId: 'beakro' }))
    expect(beakroBrowserHtml).toContain('data-xw-web-pane="beakro"')
    expect(beakroBrowserHtml).toContain('data-xw-web-switch="beakro"')
    expect(beakroBrowserHtml).toContain('data-xw-web-switch="slack"')
    expect(beakroBrowserHtml).toContain('data-xw-web-iframe="beakro"')
    expect(beakroBrowserHtml).toContain('https://beakro.guance.com/')

    const slackBrowserHtml = renderToStaticMarkup(createElement(WebWorkspacePanel, { appId: 'slack' }))
    expect(slackBrowserHtml).toContain('data-xw-web-pane="slack"')
    expect(slackBrowserHtml).toContain('data-xw-web-fallback="slack"')
    expect(slackBrowserHtml).toContain('data-xw-web-fallback-open="slack"')
    expect(slackBrowserHtml).toContain('https://app.slack.com/client/T0CS4JEK4TA/C0CS9HY21HQ')
    expect(slackBrowserHtml).toContain('data-xw-web-quicklink="slack-client"')
    expect(slackBrowserHtml).toContain('data-xw-web-quicklink="slack-apps"')
    expect(slackBrowserHtml).not.toContain('data-xw-web-iframe="slack"')

    const webStore = new Map<string, string>()
    const fakeWebStorage = {
      getItem: (key: string) => webStore.get(key) ?? null,
      setItem: (key: string, value: string) => {
        webStore.set(key, value)
      },
    }
    expect(requestWebWorkspaceNavigation('slack', 'https://api.slack.com/apps', fakeWebStorage)).toBe(true)
    expect(readStoredWebWorkspaceUrls(fakeWebStorage)).toEqual({ slack: 'https://api.slack.com/apps' })

    // Native Flutter shell mode: delegates show/hide/control to window.xworkmateNative
    const showMock = vi.fn().mockResolvedValue({ shown: true })
    const hideMock = vi.fn().mockResolvedValue({ hidden: true })
    const controlMock = vi.fn().mockResolvedValue({ handled: true })
    ;(globalThis as Record<string, unknown>).window = {
      xworkmateNative: {
        showEmbeddedWebPane: showMock,
        hideEmbeddedWebPane: hideMock,
        controlEmbeddedWebPane: controlMock,
      },
    }

    expect(hasEmbeddedWebPaneSupport()).toBe(true)
    const slackNativeHtml = renderToStaticMarkup(createElement(WebWorkspacePanel, { appId: 'slack' }))
    expect(slackNativeHtml).toContain('data-xw-web-native="true"')
    expect(slackNativeHtml).toContain('data-xw-web-native-host="slack"')

    await expect(
      showEmbeddedWebPane({ id: 'beakro', url: 'https://beakro.guance.com/', left: 64, top: 48, width: 900, height: 700 }),
    ).resolves.toBe(true)
    await expect(controlEmbeddedWebPane({ id: 'beakro', action: 'reload' })).resolves.toBe(true)
    await expect(hideEmbeddedWebPane()).resolves.toBe(true)
    expect(showMock).toHaveBeenCalledTimes(1)
    expect(controlMock).toHaveBeenCalledWith({ id: 'beakro', action: 'reload' })
    expect(hideMock).toHaveBeenCalledTimes(1)
  })
})
