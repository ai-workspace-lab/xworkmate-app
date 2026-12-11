import { describe, expect, it, vi, afterEach } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  CURATED_AGENT_TEAM_SCENARIOS,
  attachScenarioToTaskSession,
  readAttachedScenario,
  synthesizeScenarioTemplateFromMemory,
} from '../src/layout/index.js'
import {
  apply as applyClient,
  inject as clientInject,
  createHomeStarterHandlers,
} from '../src/home/client.js'
import {
  HomeHero,
  HomeSlotManagerDrawer,
  XWORKMATE_HOME_STARTER_CARDS,
  buildInspirationSlides,
  dispatchStarterCardAction,
  getDefaultHomeSlots,
  parseHomeSlotsImport,
  pickWorkspaceDirectory,
  pinScenarioToHomeSlots,
  readHomeSlots,
  readInspirationCollapsed,
  replaceHomeSlotWithScenario,
  resetHomeSlots,
  serializeHomeSlotsForExport,
  stepSlideIndex,
  updateHomeSlot,
  writeHomeSlots,
  writeInspirationCollapsed,
} from '../src/index.js'

function createMemoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, val: string) => {
      map.set(key, val)
    },
    removeItem: (key: string) => {
      map.delete(key)
    },
  }
}

afterEach(() => {
  delete (globalThis as Record<string, unknown>).window
})

describe('../src/home/index.js', () => {
  it('uses the active palette for starter cards, the primary action, and keyboard focus', () => {
    const styleElement = { dataset: {}, textContent: '', remove: vi.fn() }
    vi.stubGlobal('document', {
      createElement: vi.fn().mockReturnValue(styleElement),
      head: { appendChild: vi.fn() },
    })
    try {
      applyClient({
        slots: { inject: () => () => undefined, register: () => () => undefined },
        locale: { subscribe: () => () => undefined, getSnapshot: () => ({ active: 'en' }) },
        get: () => undefined,
        effect: (mount) => { mount() },
      })
      expect(styleElement.textContent).toMatch(/\.xw-starter-card:hover\s*\{[^}]*var\(--xw-shadow-raised/)
      expect(styleElement.textContent).toMatch(/\.xw-home-primary-btn\s*\{[^}]*var\(--xw-accent-foreground/)
      expect(styleElement.textContent).toMatch(/\.xw-carousel-dot:focus-visible\s*\{[^}]*var\(--xw-focus-ring/)
      expect(styleElement.textContent).not.toMatch(/body\[data-ds-dark-theme\] \.xw-carousel-tab/)
    } finally {
      vi.unstubAllGlobals()
    }
  })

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

  it('supports updating, replacing, pinning, exporting, importing, and resetting the 4 dynamic Home slots', () => {
    const storage = createMemoryStorage()
    const defaults = getDefaultHomeSlots()
    expect(defaults).toHaveLength(4)

    const sreScenario = CURATED_AGENT_TEAM_SCENARIOS[0]
    const replaced = replaceHomeSlotWithScenario(defaults, 3, sreScenario, 'zh')
    expect(replaced[3].kind).toBe('scenario')
    expect(replaced[3].scenarioId).toBe(sreScenario.id)
    expect(replaced[3].titleZh).toBe(sreScenario.titleZh)

    const updated = updateHomeSlot(replaced, 1, {
      titleZh: '自定义排障记忆',
      badge: 'MyWorkflow',
      promptZh: '先用 /deja 召回再排障',
    })
    expect(updated[1].kind).toBe('custom')
    expect(updated[1].titleZh).toBe('自定义排障记忆')
    expect(updated[1].promptZh).toBe('先用 /deja 召回再排障')
    expect(writeHomeSlots(updated, storage)).toBe(true)
    expect(readHomeSlots(storage)[1].titleZh).toBe('自定义排障记忆')

    // Round-trip full 4-slot export/import
    const exportedJson = serializeHomeSlotsForExport(updated)
    const importedBundle = parseHomeSlotsImport(exportedJson, defaults)
    expect(importedBundle.ok).toBe(true)
    if (importedBundle.ok) {
      expect(importedBundle.mode).toBe('replace-all')
      expect(importedBundle.slots[3].scenarioId).toBe(sreScenario.id)
      expect(importedBundle.slots[1].titleZh).toBe('自定义排障记忆')
    }

    // Importing a standalone AgentTeams template JSON places it into the chosen Home slot
    const singleTemplateJson = JSON.stringify({
      id: 'imported-audit',
      category: 'engineering',
      titleZh: '导入的安全核验',
      promptZh: '运行安全核验脚本',
    })
    const importedSingle = parseHomeSlotsImport(singleTemplateJson, defaults, 2)
    expect(importedSingle.ok).toBe(true)
    if (importedSingle.ok) {
      expect(importedSingle.mode).toBe('append-slot')
      expect(importedSingle.slots[2].scenarioId).toBe('imported-audit')
      expect(importedSingle.slots[2].titleZh).toBe('导入的安全核验')
    }

    const reset = resetHomeSlots(storage)
    expect(reset.every((slot) => slot.kind === 'builtin')).toBe(true)
    expect(readHomeSlots(storage)[3].builtinCardId).toBe('remote-desktop')
  })

  it('links synthesized memory scenarios into Home slots and auto-attaches to task sessions with AttachedScenarioBar', () => {
    const storage = createMemoryStorage()
    const synthesized = synthesizeScenarioTemplateFromMemory({
      title: '历史故障快速复盘',
      memoryText: '1. 通过 /deja 检索最近一次同类报错\n2. 对比变更 commit 并输出修复清单',
    })
    const slots = pinScenarioToHomeSlots(synthesized, 3, storage, 'zh')
    expect(slots[3].scenarioId).toBe(synthesized.id)

    const startSessionWithPrompt = vi.fn()
    const selectConversationPanel = vi.fn()
    const outcome = attachScenarioToTaskSession(
      synthesized,
      { startSessionWithPrompt, selectConversationPanel },
      'zh',
      { mode: 'append', storage },
    )
    expect(outcome.method).toBe('start-session')
    expect(startSessionWithPrompt).toHaveBeenCalledTimes(1)

    const attached = readAttachedScenario(storage)
    expect(attached?.id).toBe(synthesized.id)

    const heroHtml = renderToStaticMarkup(
      createElement(HomeHero, {
        locale: 'zh',
        slots,
        attachedScenario: attached,
        onDetachScenario: vi.fn(),
        onReinsertScenario: vi.fn(),
      }),
    )
    expect(heroHtml.match(/data-xw-starter-card=/g)).toHaveLength(4)
    expect(heroHtml).toContain(`data-xw-attached-scenario="${synthesized.id}"`)
    expect(heroHtml).toContain(synthesized.titleZh)

    const drawerHtml = renderToStaticMarkup(
      createElement(HomeSlotManagerDrawer, {
        activeTab: 'memory',
        locale: 'zh',
        slots,
        catalogTemplates: CURATED_AGENT_TEAM_SCENARIOS,
        onTabChange: vi.fn(),
        onSlotsChange: vi.fn(),
        onSynthesizeViaAgent: vi.fn(),
        onClose: vi.fn(),
      }),
    )
    expect(drawerHtml).toContain('data-xw-home-memory-panel="true"')
    expect(drawerHtml).toContain('data-xw-home-mem-deja="true"')
  })

  it('wires Home client handlers to real DSH layout, sidebarRight, and uiWorkspace services', async () => {
    expect(clientInject).toEqual(['slots', 'locale', 'layout'])

    const selectPanel = vi.fn()
    const openTab = vi.fn()
    const betterOpenTab = vi.fn()
    const startSession = vi.fn()
    const setDraft = vi.fn()
    const winOpen = vi.fn()
    ;(globalThis as Record<string, unknown>).window = { open: winOpen }

    const handlers = createHomeStarterHandlers({
      layout: { selectPanel },
      get: (name: string) => {
        if (name === 'sidebarRight') return { openTab }
        if (name === 'betterSidebar') return { openTab: betterOpenTab }
        if (name === 'uiWorkspace') return { startSession }
        return undefined
      },
    })

    await dispatchStarterCardAction('agent-teams', handlers)
    expect(selectPanel).toHaveBeenCalledWith('bot-team')

    await dispatchStarterCardAction('chat-import', handlers)
    expect(selectPanel).toHaveBeenCalledWith(null)
    expect(openTab).toHaveBeenCalledWith('chat-import')
    expect(betterOpenTab).not.toHaveBeenCalled()

    await dispatchStarterCardAction('deja-recall', handlers)
    expect(startSession).toHaveBeenCalledWith(undefined, {
      prompt: '/deja ',
      whenDraftExists: 'append',
    })

    await dispatchStarterCardAction('remote-desktop', handlers)
    expect(winOpen).toHaveBeenCalledWith(
      'https://ai-desktop.svc.plus/',
      '_blank',
      'noopener,noreferrer',
    )

    // When inputActions is available on an active dock, prefer uiWorkspace.startSession
    // for append, and fall back cleanly to inputActions.setDraft when uiWorkspace is absent.
    const fallbackHandlers = createHomeStarterHandlers(
      {
        get: (name: string) => (name === 'layout' ? { selectPanel } : undefined),
      },
      { setDraft },
    )
    await dispatchStarterCardAction('deja-recall', fallbackHandlers)
    expect(setDraft).toHaveBeenCalledWith('/deja ')
  })

  it('builds paginated inspiration slides across Home slots and scenario catalog and wraps slide stepping', () => {
    const defaults = getDefaultHomeSlots()
    const slides = buildInspirationSlides(defaults, CURATED_AGENT_TEAM_SCENARIOS, 'zh', 4)

    expect(slides.length).toBeGreaterThanOrEqual(2)
    expect(slides[0].id).toBe('home-slots')
    expect(slides[0].items).toHaveLength(4)
    expect(slides[1].id).toBe('catalog-1')
    expect(slides[1].items).toHaveLength(4)
    expect(slides[1].items[0].kind).toBe('scenario')
    expect(slides[1].items[0].scenario?.id).toBe(CURATED_AGENT_TEAM_SCENARIOS[0].id)

    expect(stepSlideIndex(0, -1, slides.length)).toBe(slides.length - 1)
    expect(stepSlideIndex(slides.length - 1, 1, slides.length)).toBe(0)
    expect(stepSlideIndex(0, 1, 0)).toBe(0)
  })

  it('persists and restores Inspiration collapsed state cleanly', () => {
    const storage = createMemoryStorage()
    expect(readInspirationCollapsed(false, storage)).toBe(false)
    expect(readInspirationCollapsed(true, storage)).toBe(true)

    expect(writeInspirationCollapsed(true, storage)).toBe(true)
    expect(readInspirationCollapsed(false, storage)).toBe(true)

    expect(writeInspirationCollapsed(false, storage)).toBe(true)
    expect(readInspirationCollapsed(true, storage)).toBe(false)
  })

  it('renders carousel navigation, scenario slides, and collapsed state cleanly in HomeHero', () => {
    const expandedSlide0 = renderToStaticMarkup(
      createElement(HomeHero, {
        locale: 'zh',
        collapsed: false,
        activeSlide: 0,
        autoPlay: true,
        onOpenCatalogPanel: vi.fn(),
      }),
    )
    expect(expandedSlide0).toContain('data-xw-inspiration-collapsed="false"')
    expect(expandedSlide0).toContain('data-xw-carousel-prev="true"')
    expect(expandedSlide0).toContain('data-xw-carousel-next="true"')
    expect(expandedSlide0).toContain('data-xw-carousel-autoplay="true"')
    expect(expandedSlide0).toContain('data-xw-carousel-tab="home-slots"')
    expect(expandedSlide0).toContain('data-xw-carousel-tab="catalog-1"')
    expect(expandedSlide0).toContain('data-xw-inspiration-open-catalog="true"')
    expect(expandedSlide0).toContain('data-xw-inspiration-slide="home-slots"')

    const expandedSlide1 = renderToStaticMarkup(
      createElement(HomeHero, {
        locale: 'zh',
        collapsed: false,
        activeSlide: 1,
        autoPlay: false,
      }),
    )
    expect(expandedSlide1).toContain('data-xw-inspiration-slide="catalog-1"')
    expect(expandedSlide1).toContain(CURATED_AGENT_TEAM_SCENARIOS[0].titleZh)

    const collapsedHtml = renderToStaticMarkup(
      createElement(HomeHero, {
        locale: 'zh',
        collapsed: true,
      }),
    )
    expect(collapsedHtml).toContain('data-xw-inspiration-collapsed="true"')
    expect(collapsedHtml).toContain('data-xw-inspiration-toggle="true"')
    expect(collapsedHtml).not.toContain('data-xw-starter-grid="true"')
  })

  it('registers both conversation.hero.frame (bottom inspiration dock) and conversation.input.dock (attached scenario bar)', () => {
    const registered = new Map<string, { options: Record<string, unknown>; component: (props: Record<string, unknown>) => unknown }>()
    const ctx = {
      slots: {
        inject: (_slotName: string, factory: () => () => void) => factory(),
        register: (options: Record<string, unknown>, component: (props: Record<string, unknown>) => unknown) => {
          registered.set(`${String(options.name)}:${String(options.id ?? '')}`, { options, component })
          return () => undefined
        },
      },
      locale: {
        subscribe: () => () => undefined,
        getSnapshot: () => ({ active: 'zh' }),
      },
      layout: { selectPanel: vi.fn() },
      get: () => undefined,
      effect: () => undefined,
    }

    applyClient(ctx)

    expect(registered.has('conversation.hero.frame:xworkmate-home-frame')).toBe(true)
    expect(registered.has('conversation.input.dock:xworkmate-home-hero')).toBe(true)

    const attachedDock = registered.get('conversation.input.dock:xworkmate-home-hero')
    expect(renderToStaticMarkup(createElement(attachedDock!.component as never, {}))).toBe('')
  })
})
