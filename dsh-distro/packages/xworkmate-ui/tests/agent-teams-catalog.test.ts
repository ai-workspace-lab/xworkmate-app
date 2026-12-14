import { describe, expect, it, vi, afterEach } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  AGENT_TEAM_SCENARIO_CATEGORIES,
  AgentTeamScenarioDetailView,
  AgentTeamsCatalogSection,
  CURATED_AGENT_TEAM_SCENARIOS,
  CUSTOM_AGENT_TEAM_SCENARIOS_STORAGE_KEY,
  PINNED_AGENT_TEAM_SCENARIOS_STORAGE_KEY,
  createAgentTeamScenarioCatalogRegistry,
  dispatchAgentTeamScenarioLaunch,
  filterAgentTeamScenarios,
  mergeAgentTeamScenarios,
  parseCustomScenarioTemplates,
  readCustomScenarioTemplates,
  readPinnedScenarioIds,
  resolveScenarioCoverBackground,
  sortAgentTeamScenariosByPinned,
  togglePinnedScenarioId,
  writeCustomScenarioTemplates,
  writePinnedScenarioIds,
  type AgentTeamScenarioTemplate,
} from '../src/index.js'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('AgentTeams Scenario Catalog domain & view', () => {
  it('defines 7 curated AgentTeams scenario templates with unique ids, role flows, deliverables, and plugins', () => {
    expect(CURATED_AGENT_TEAM_SCENARIOS).toHaveLength(7)
    expect(CURATED_AGENT_TEAM_SCENARIOS.map((item) => item.id)).toEqual([
      'sre-closed-loop',
      'daily-briefing-cron',
      'multi-repo-pr-review',
      'indie-content-factory',
      'data-reconciliation-clean',
      'ecosystem-competitor-research',
      'multi-platform-release-loop',
    ])

    for (const template of CURATED_AGENT_TEAM_SCENARIOS) {
      expect(template.titleZh.trim().length).toBeGreaterThan(0)
      expect(template.titleEn.trim().length).toBeGreaterThan(0)
      expect(template.summaryZh.trim().length).toBeGreaterThan(0)
      expect(template.summaryEn.trim().length).toBeGreaterThan(0)
      expect(template.deliverableZh.trim().length).toBeGreaterThan(0)
      expect(template.deliverableEn.trim().length).toBeGreaterThan(0)
      expect(template.promptZh.trim().length).toBeGreaterThan(20)
      expect(template.promptEn.trim().length).toBeGreaterThan(20)
      expect(template.coverImageUrl?.startsWith('data:image/')).toBe(true)
      expect(resolveScenarioCoverBackground(template)).toContain('url("data:image/')
      expect(template.roles.length).toBeGreaterThanOrEqual(3)
      expect(template.recommendedPlugins.some((p) => p.id === '@nanmicoder/dsh-agent-teams' && p.required === true)).toBe(true)
    }

    const sreTemplate = CURATED_AGENT_TEAM_SCENARIOS[0]
    expect(sreTemplate.hasHumanGate).toBe(true)
    expect(sreTemplate.recommendedPlugins.map((p) => p.id)).toEqual([
      '@nanmicoder/dsh-agent-teams',
      '@ai-workspace-lab/dsh-sre-agent-loop',
      '@ai-workspace-lab/dsh-workbench-analytics',
      '@ai-workspace-lab/dsh-connector-owl',
      '@ai-workspace-lab/dsh-connector-otel-prom',
    ])
    expect(AGENT_TEAM_SCENARIO_CATEGORIES.map((c) => c.id)).toEqual([
      'all',
      'pinned',
      'sre',
      'automation',
      'engineering',
      'content',
      'data',
      'research',
    ])
  })

  it('filters scenarios by category and query across Chinese, English, roles, and plugin IDs', () => {
    expect(filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { category: 'all' })).toHaveLength(7)
    expect(filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { category: 'sre' }).map((s) => s.id)).toEqual([
      'sre-closed-loop',
    ])
    expect(filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { query: 'dsh-release-agent-loop' }).map((s) => s.id)).toEqual([
      'multi-platform-release-loop',
    ])
    expect(filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { query: 'dsh-connector-owl' }).map((s) => s.id)).toEqual([
      'sre-closed-loop',
      'daily-briefing-cron',
    ])
    expect(filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { query: '小红书' }).map((s) => s.id)).toEqual([
      'indie-content-factory',
    ])
    expect(filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { query: 'Reconciler' }).map((s) => s.id)).toEqual([
      'data-reconciliation-clean',
    ])
    expect(
      filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { category: 'content', query: 'dsh-connector-owl' }),
    ).toHaveLength(0)
  })

  it('parses single or array custom JSON templates and validates required fields cleanly', () => {
    const singleResult = parseCustomScenarioTemplates(
      JSON.stringify({
        id: 'custom-release-audit',
        titleZh: '发布前检查模板',
        promptZh: '使用 AgentTeams 启动 3-Bot 发布前核验流程，先只读检查再输出结论。',
        category: 'engineering',
        hasHumanGate: true,
        roles: [{ id: 'checker', labelZh: '发布核验' }],
        recommendedPlugins: ['@nanmicoder/dsh-agent-teams'],
      }),
    )
    expect(singleResult.ok).toBe(true)
    if (singleResult.ok) {
      expect(singleResult.templates).toHaveLength(1)
      expect(singleResult.templates[0]).toMatchObject({
        id: 'custom-release-audit',
        titleZh: '发布前检查模板',
        titleEn: '发布前检查模板',
        category: 'engineering',
        hasHumanGate: true,
        source: 'custom',
      })
      expect(singleResult.templates[0].recommendedPlugins).toEqual([
        { id: '@nanmicoder/dsh-agent-teams', label: '@nanmicoder/dsh-agent-teams' },
      ])
    }

    const arrayResult = parseCustomScenarioTemplates(
      JSON.stringify([
        {
          id: 'custom-a',
          titleEn: 'Custom Flow A',
          promptEn: 'Run a custom multi-agent research pass.',
        },
        {
          id: 'custom-b',
          titleZh: '自定义流程 B',
          promptZh: '运行自定义多智能体整理任务。',
        },
      ]),
    )
    expect(arrayResult.ok).toBe(true)
    if (arrayResult.ok) {
      expect(arrayResult.templates.map((t) => t.id)).toEqual(['custom-a', 'custom-b'])
      expect(arrayResult.templates.every((t) => t.source === 'custom')).toBe(true)
    }

    expect(parseCustomScenarioTemplates('{invalid')).toMatchObject({ ok: false })
    expect(parseCustomScenarioTemplates(JSON.stringify({ id: 'missing-fields' }))).toMatchObject({ ok: false })
    expect(
      parseCustomScenarioTemplates(
        JSON.stringify({
          id: 'unsafe-cover',
          titleZh: '非法封面',
          promptZh: '测试非法封面拦截规则',
          coverImageUrl: 'javascript:alert(1)',
        }),
      ),
    ).toMatchObject({ ok: false })
    expect(parseCustomScenarioTemplates('[]')).toMatchObject({ ok: false })
  })

  it('merges custom templates without mutating curated defaults and supports override & restore', () => {
    const customList: AgentTeamScenarioTemplate[] = [
      {
        ...CURATED_AGENT_TEAM_SCENARIOS[0],
        titleZh: '定制 SRE 闭环',
        source: 'custom',
      },
      {
        id: 'custom-extra',
        category: 'research',
        badgeZh: '自定义',
        badgeEn: 'Custom',
        titleZh: '扩展调研模板',
        titleEn: 'Extended Research',
        summaryZh: '用户导入模板',
        summaryEn: 'User imported template',
        deliverableZh: '调研报告',
        deliverableEn: 'Research Report',
        hasHumanGate: false,
        roles: [{ id: 'lead', labelZh: 'Lead', labelEn: 'Lead' }],
        recommendedPlugins: [{ id: '@nanmicoder/dsh-agent-teams', label: 'AgentTeams', required: true }],
        promptZh: '执行扩展调研任务',
        promptEn: 'Run extended research task',
        source: 'custom',
      },
    ]

    const merged = mergeAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, customList)
    expect(merged).toHaveLength(8)
    expect(merged[0].titleZh).toBe('定制 SRE 闭环')
    expect(merged[0].source).toBe('custom')
    expect(merged[7].id).toBe('custom-extra')
    expect(CURATED_AGENT_TEAM_SCENARIOS[0].titleZh).toBe('观测驱动 SRE 自动闭环')

    const restored = mergeAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, [])
    expect(restored).toHaveLength(7)
    expect(restored[0].titleZh).toBe('观测驱动 SRE 自动闭环')
  })

  it('reads and writes custom templates safely via storage and logs malformed storage without throwing', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const store = new Map<string, string>()
    const fakeStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
    }

    const sample = parseCustomScenarioTemplates(
      JSON.stringify({ id: 'persisted-one', titleZh: '持久化模板', promptZh: '使用持久化模板运行' }),
    )
    expect(sample.ok).toBe(true)
    if (sample.ok) {
      writeCustomScenarioTemplates(sample.templates, fakeStorage)
      expect(readCustomScenarioTemplates(fakeStorage).map((t) => t.id)).toEqual(['persisted-one'])
    }

    store.set(CUSTOM_AGENT_TEAM_SCENARIOS_STORAGE_KEY, '{broken-json')
    expect(readCustomScenarioTemplates(fakeStorage)).toEqual([])
    expect(warnSpy).toHaveBeenCalledTimes(1)
  })

  it('dispatches scenario launch via uiWorkspace.startSession first, falling back cleanly to composer draft', () => {
    const startSessionWithPrompt = vi.fn()
    const setComposerDraft = vi.fn()
    const selectConversationPanel = vi.fn()

    const primaryOutcome = dispatchAgentTeamScenarioLaunch(
      CURATED_AGENT_TEAM_SCENARIOS[0],
      { startSessionWithPrompt, setComposerDraft, selectConversationPanel },
      'zh',
    )
    expect(primaryOutcome.method).toBe('start-session')
    expect(startSessionWithPrompt).toHaveBeenCalledWith(CURATED_AGENT_TEAM_SCENARIOS[0].promptZh)
    expect(setComposerDraft).not.toHaveBeenCalled()
    expect(selectConversationPanel).toHaveBeenCalledTimes(1)

    const draftOutcome = dispatchAgentTeamScenarioLaunch(
      CURATED_AGENT_TEAM_SCENARIOS[1],
      { setComposerDraft, selectConversationPanel },
      'en',
    )
    expect(draftOutcome.method).toBe('draft')
    expect(setComposerDraft).toHaveBeenCalledWith(CURATED_AGENT_TEAM_SCENARIOS[1].promptEn)
    expect(selectConversationPanel).toHaveBeenCalledTimes(2)
  })

  it('renders 7 curated cards, human-gate badges, role chains, deliverables, and bot-team.catalog extra slot cards', () => {
    const html = renderToStaticMarkup(
      createElement(AgentTeamsCatalogSection, {
        locale: 'zh',
        extraSlotCards: createElement('div', { 'data-extra-catalog-card': 'third-party' }, 'Community Card'),
      }),
    )

    expect(html).toContain('data-xw-scenario-catalog="true"')
    expect(html.match(/data-xw-scenario-card=/g)).toHaveLength(7)
    expect(html.match(/data-xw-scenario-visual="true"/g)).toHaveLength(7)
    expect(html.match(/data-xw-scenario-cover=/g)).toHaveLength(7)
    expect(html.match(/data-xw-scenario-hover-detail=/g)).toHaveLength(7)
    expect(html).toContain('观测驱动 SRE 自动闭环')
    expect(html).toContain('每日值守巡检 &amp; 晨报生成')
    expect(html).toContain('多仓 PR 联合评审 &amp; 安全门禁')
    expect(html).toContain('技术内容多端创作工厂')
    expect(html).toContain('多格式文件清洗 &amp; 账单/日志对账')
    expect(html).toContain('竞品与开源生态深度调研')
    expect(html).toContain('五端协同构建 &amp; 合规发版闭环')
    expect(html).toContain('人工审批闸门')
    expect(html).toContain('Inspector (观测采集)')
    expect(html).toContain('data-xw-scenario-deliverable')
    expect(html).toContain('data-extra-catalog-card="third-party"')
  })

  it('supports reactive plugin registration via createAgentTeamScenarioCatalogRegistry and merges custom > plugin > curated', () => {
    const registry = createAgentTeamScenarioCatalogRegistry()
    const listener = vi.fn()
    const unsubscribe = registry.subscribe(listener)

    const disposePlugin = registry.register(
      {
        id: 'plugin-k8s-audit',
        category: 'sre',
        badgeZh: 'K8s 巡检',
        badgeEn: 'K8s Audit',
        titleZh: 'K3s 节点与网关健康审计',
        titleEn: 'K3s Node & Gateway Audit',
        summaryZh: '插件注册的可扩展模板示例',
        summaryEn: 'Plugin-contributed template example',
        deliverableZh: '集群诊断单',
        deliverableEn: 'Cluster Diagnostic Report',
        hasHumanGate: true,
        roles: [{ id: 'auditor', labelZh: '集群审计', labelEn: 'Cluster Auditor' }],
        recommendedPlugins: [{ id: '@nanmicoder/dsh-agent-teams', label: 'AgentTeams', required: true }],
        promptZh: '使用 AgentTeams 审计 K3s 节点与 Traefik 网关状态。',
        promptEn: 'Audit K3s nodes and Traefik gateway status with AgentTeams.',
      },
      '@community/dsh-k3s-ops',
    )

    expect(listener).toHaveBeenCalledTimes(1)
    expect(registry.getPluginTemplates()).toHaveLength(1)
    expect(registry.getSnapshot()).toHaveLength(8)
    expect(registry.getSnapshot()[7]).toMatchObject({
      id: 'plugin-k8s-audit',
      source: 'plugin',
      ownerPluginId: '@community/dsh-k3s-ops',
    })

    const htmlWithPlugin = renderToStaticMarkup(
      createElement(AgentTeamsCatalogSection, {
        locale: 'zh',
        registry,
      }),
    )
    expect(htmlWithPlugin.match(/data-xw-scenario-card=/g)).toHaveLength(8)
    expect(htmlWithPlugin).toContain('data-xw-scenario-plugin-source="@community/dsh-k3s-ops"')

    const precedenceMerged = mergeAgentTeamScenarios(
      CURATED_AGENT_TEAM_SCENARIOS,
      [
        {
          ...registry.getPluginTemplates()[0],
          titleZh: '用户覆盖插件模板',
          source: 'custom',
        },
      ],
      [
        {
          ...CURATED_AGENT_TEAM_SCENARIOS[0],
          titleZh: '插件增强 SRE 闭环',
          source: 'plugin',
        },
        registry.getPluginTemplates()[0],
      ],
    )
    expect(precedenceMerged[0]).toMatchObject({ titleZh: '插件增强 SRE 闭环', source: 'plugin' })
    expect(precedenceMerged[7]).toMatchObject({ titleZh: '用户覆盖插件模板', source: 'custom' })

    disposePlugin()
    unsubscribe()
    expect(listener).toHaveBeenCalledTimes(2)
    expect(registry.getPluginTemplates()).toHaveLength(0)
    expect(registry.getSnapshot()).toHaveLength(7)
  })

  it('supports user-customizable pin selection, persistent pin order, pinned-first sorting, and SSR markers', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    let pins: readonly string[] = []
    pins = togglePinnedScenarioId(pins, 'indie-content-factory')
    pins = togglePinnedScenarioId(pins, 'sre-closed-loop')
    expect(pins).toEqual(['indie-content-factory', 'sre-closed-loop'])

    const sorted = sortAgentTeamScenariosByPinned(CURATED_AGENT_TEAM_SCENARIOS, pins)
    expect(sorted.map((item) => item.id).slice(0, 3)).toEqual([
      'indie-content-factory',
      'sre-closed-loop',
      'daily-briefing-cron',
    ])

    expect(
      filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, {
        category: 'pinned',
        pinnedIds: pins,
      }).map((item) => item.id),
    ).toEqual(['indie-content-factory', 'sre-closed-loop'])

    pins = togglePinnedScenarioId(pins, 'indie-content-factory')
    expect(pins).toEqual(['sre-closed-loop'])

    const store = new Map<string, string>()
    const fakeStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
    }
    expect(writePinnedScenarioIds(['indie-content-factory', 'sre-closed-loop', 'sre-closed-loop'], fakeStorage)).toBe(true)
    expect(readPinnedScenarioIds(fakeStorage)).toEqual(['indie-content-factory', 'sre-closed-loop'])

    store.set(PINNED_AGENT_TEAM_SCENARIOS_STORAGE_KEY, '{not-json')
    expect(readPinnedScenarioIds(fakeStorage)).toEqual([])
    expect(warnSpy).toHaveBeenCalledTimes(1)

    const htmlPinned = renderToStaticMarkup(
      createElement(AgentTeamsCatalogSection, {
        locale: 'zh',
        initialPinnedIds: ['indie-content-factory', 'sre-closed-loop'],
      }),
    )
    expect(htmlPinned).toContain('已置顶 (2)')
    expect(htmlPinned).toContain('data-xw-scenario-pinned="true"')
    expect(htmlPinned).toContain('data-xw-scenario-pin="indie-content-factory"')
    const firstCardIdx = htmlPinned.indexOf('data-xw-scenario-card="indie-content-factory"')
    const secondCardIdx = htmlPinned.indexOf('data-xw-scenario-card="sre-closed-loop"')
    const thirdCardIdx = htmlPinned.indexOf('data-xw-scenario-card="daily-briefing-cron"')
    expect(firstCardIdx).toBeGreaterThan(-1)
    expect(firstCardIdx).toBeLessThan(secondCardIdx)
    expect(secondCardIdx).toBeLessThan(thirdCardIdx)
  })

  it('renders AgentTeamScenarioDetailView with back button, live SRE slots, detailSlot, and prompt preview', () => {
    const html = renderToStaticMarkup(
      createElement(AgentTeamScenarioDetailView, {
        template: CURATED_AGENT_TEAM_SCENARIOS[0],
        locale: 'zh',
        isPinned: true,
        onBack: () => undefined,
        onTogglePin: () => undefined,
        statusCardsSlot: createElement('div', { 'data-slot': 'bot-team.status-cards' }, 'ACP/Owl/OTel'),
        liveSectionSlot: createElement('div', { 'data-slot': 'bot-team.sections' }, 'VirtualOpsTeam'),
        detailSlot: createElement('div', { 'data-slot': 'bot-team.scenario-detail' }, 'Extension'),
      }),
    )

    expect(html).toContain('data-xw-scenario-detail="sre-closed-loop"')
    expect(html).toContain('data-xw-scenario-back="true"')
    expect(html).toContain('返回场景模板目录')
    expect(html).toContain('data-xw-scenario-status-cards="true"')
    expect(html).toContain('data-slot="bot-team.status-cards"')
    expect(html).toContain('data-slot="bot-team.sections"')
    expect(html).toContain('data-slot="bot-team.scenario-detail"')
    expect(html).toContain('data-xw-scenario-prompt-preview="true"')
  })
})
