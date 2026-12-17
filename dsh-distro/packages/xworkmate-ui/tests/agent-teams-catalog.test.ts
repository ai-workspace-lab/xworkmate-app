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
  it('defines 9 curated AgentTeams scenario templates with unique ids, role flows, deliverables, plugins, skills, and workspaces', () => {
    expect(CURATED_AGENT_TEAM_SCENARIOS).toHaveLength(9)
    expect(CURATED_AGENT_TEAM_SCENARIOS.map((item) => item.id)).toEqual([
      'sre-closed-loop',
      'daily-briefing-cron',
      'multi-repo-pr-review',
      'indie-content-factory',
      'data-reconciliation-clean',
      'ecosystem-competitor-research',
      'multi-platform-release-loop',
      'finops-cost-governance',
      'web-growth-seo-ads-loop',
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
      expect((template.requiredSkills ?? []).length).toBeGreaterThan(0)
      expect((template.workspaces ?? []).length).toBeGreaterThan(0)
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
    const finopsTemplate = CURATED_AGENT_TEAM_SCENARIOS[7]
    expect(finopsTemplate.id).toBe('finops-cost-governance')
    expect(finopsTemplate.recommendedPlugins.some((p) => p.id === 'dsh-slack' && p.required !== true)).toBe(true)
    expect(
      finopsTemplate.recommendedPlugins.some(
        (p) => p.id === '@ai-workspace-lab/dsh-subagent-antigravity' && p.required === true,
      ),
    ).toBe(true)
    expect(finopsTemplate.promptZh).toContain('MCP + 本地 CLI + ACP')
    expect(finopsTemplate.requiredSkills?.map((s) => s.id)).toContain('aws-billing-and-cost-management')
    expect(finopsTemplate.workspaces?.map((w) => w.pathHint)).toContain('iac_modules')
    expect((finopsTemplate.knowledgeBases ?? []).length).toBeGreaterThan(0)
    expect((finopsTemplate.automations ?? []).length).toBeGreaterThan(0)
    expect((finopsTemplate.taskIngestions ?? []).length).toBeGreaterThan(0)
    expect(finopsTemplate.mcpServices?.map((m) => m.id)).toContain('opencost-homelab')
    expect(finopsTemplate.mcpServices?.map((m) => m.id)).toContain('obsy-agent-teams')
    expect(
      finopsTemplate.mcpServices?.find((m) => m.id === 'obsy-agent-teams')?.endpoint,
    ).toBe('https://agent-api.guance.com/mcp')
    expect(finopsTemplate.messageChannels?.length).toBe(4)
    expect(finopsTemplate.messageChannels?.every((c) => c.target === '#finops (C0CS9HY21HQ)')).toBe(true)
    expect(finopsTemplate.collaboration).toMatchObject({ threadIsolation: true, mentionOnly: true, maxBotRelays: 3 })

    const growthTemplate = CURATED_AGENT_TEAM_SCENARIOS[8]
    expect(growthTemplate.id).toBe('web-growth-seo-ads-loop')
    expect(growthTemplate.category).toBe('growth')
    expect(growthTemplate.hasHumanGate).toBe(true)
    expect(growthTemplate.coverImageUrl?.startsWith('data:image/svg+xml;base64,')).toBe(true)
    expect(growthTemplate.roles.map((r) => r.id)).toEqual([
      'visibility-ads-auditor',
      'web-product-architect',
      'frontend-seo-builder',
      'release-gatekeeper',
    ])
    expect(
      growthTemplate.recommendedPlugins.filter((p) => p.required === true).map((p) => p.id),
    ).toEqual([
      '@nanmicoder/dsh-agent-teams',
      '@ai-workspace-lab/dsh-connectors',
      '@ai-workspace-lab/dsh-browser-use-bundle',
      'chrome-devtools-mcp',
      'modern-web-guidance-plugin',
      'dsh-deja',
    ])
    expect(
      growthTemplate.recommendedPlugins.filter((p) => p.required !== true).map((p) => p.id),
    ).toEqual([
      'dsh-slack',
      '@ai-workspace-lab/dsh-subagent-antigravity',
      'whywontai',
      'adspirer-analytics',
      'semrush',
    ])
    expect(
      (growthTemplate.requiredSkills ?? []).filter((s) => s.required === true).map((s) => s.id),
    ).toEqual([
      'modern-web-guidance',
      'store-and-startup-homepage-spec',
      'gitops-canonical-resource-delivery',
      'network-dns-tls-edge-management',
      'multi-domain-seo-geo-ai-bot-governance',
      'paid-ads-platform-onboarding',
    ])
    expect(
      (growthTemplate.requiredSkills ?? []).some((s) => s.id === 'geo-seo-audit' && s.required !== true),
    ).toBe(true)
    expect(growthTemplate.workspaces?.map((w) => w.id)).toEqual(['portal', 'knowledge', 'gitops'])
    expect((growthTemplate.knowledgeBases ?? []).map((kb) => kb.id)).toEqual([
      'growth-seo-geo-specs',
      'growth-ads-compliance-guide',
      'deja-growth-history',
    ])
    expect((growthTemplate.automations ?? []).map((a) => a.id)).toEqual([
      'growth-weekly-visibility-patrol',
      'growth-weekly-ads-attribution-audit',
      'growth-gated-rollout',
    ])
    expect((growthTemplate.taskIngestions ?? []).map((t) => t.id)).toEqual([
      'gsc-sitemap-index-alert',
      'ads-policy-tracking-poll',
      'manual-growth-campaign-brief',
    ])
    expect(growthTemplate.mcpServices?.find((m) => m.id === 'chrome-devtools-mcp')?.required).toBe(true)
    expect(growthTemplate.mcpServices?.find((m) => m.id === 'whywontai')).toMatchObject({
      endpoint: 'https://mcp.whywontai.com/',
      required: false,
      readOnly: true,
    })
    expect(growthTemplate.mcpServices?.find((m) => m.id === 'adspirer-analytics')).toMatchObject({
      endpoint: 'https://mcp.adspirer.com/analytics',
      required: false,
      readOnly: true,
    })
    expect(growthTemplate.mcpServices?.find((m) => m.id === 'semrush')).toMatchObject({
      endpoint: 'https://mcp.semrush.com/antigravity/v2/mcp',
      required: false,
      readOnly: true,
    })
    expect(growthTemplate.messageChannels?.map((c) => c.id)).toEqual([
      'dsh-growth-thread',
      'slack-growth-gate',
    ])
    expect(growthTemplate.collaboration).toMatchObject({
      threadIsolation: true,
      mentionOnly: true,
      maxBotRelays: 4,
    })

    expect(AGENT_TEAM_SCENARIO_CATEGORIES.map((c) => c.id)).toEqual([
      'all',
      'pinned',
      'sre',
      'finops',
      'automation',
      'engineering',
      'content',
      'data',
      'research',
      'growth',
    ])
  })

  it('filters scenarios by category and query across Chinese, English, roles, plugins, skills, and workspaces', () => {
    expect(filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { category: 'all' })).toHaveLength(9)
    expect(filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { category: 'sre' }).map((s) => s.id)).toEqual([
      'sre-closed-loop',
    ])
    expect(filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { category: 'finops' }).map((s) => s.id)).toEqual([
      'finops-cost-governance',
    ])
    expect(filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { category: 'growth' }).map((s) => s.id)).toEqual([
      'web-growth-seo-ads-loop',
    ])
    for (const q of ['seo', 'whywontai', 'modern-web-guidance']) {
      expect(filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { query: q }).map((s) => s.id)).toContain(
        'web-growth-seo-ads-loop',
      )
    }
    expect(filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { query: 'dsh-release-agent-loop' }).map((s) => s.id)).toEqual([
      'multi-platform-release-loop',
    ])
    expect(filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { query: 'dsh-connector-owl' }).map((s) => s.id)).toEqual([
      'sre-closed-loop',
      'daily-briefing-cron',
      'finops-cost-governance',
    ])
    expect(filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { query: 'aws-billing-and-cost-management' }).map((s) => s.id)).toEqual([
      'finops-cost-governance',
    ])
    expect(filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { query: 'iac_modules' }).map((s) => s.id)).toEqual([
      'finops-cost-governance',
    ])
    expect(filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { query: 'observability.svc.plus' }).map((s) => s.id)).toEqual([
      'sre-closed-loop',
      'daily-briefing-cron',
      'finops-cost-governance',
    ])
    for (const q of ['opencost.svc.plus', 'agent-api.guance.com', '#finops', 'C0CS9HY21HQ', '@finops-guance', '0 9 * * *', 'opencost.cur2']) {
      expect(filterAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, { query: q }).map((s) => s.id)).toContain(
        'finops-cost-governance',
      )
    }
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
        requiredSkills: [{ id: 'ci-cd-workflow-spec', required: true }],
        workspaces: [{ id: 'main', labelZh: '主仓', pathHint: 'xworkmate-app', role: 'primary', readOnly: true }],
        knowledgeBases: [{ id: 'kb-1', labelZh: '成本基线', sourceHint: 'docs/finops.md', readOnly: true }],
        automations: [{ id: 'auto-1', labelZh: '日报巡检', schedule: '0 9 * * *', mode: 'read-only' }],
        taskIngestions: [{ id: 'ing-1', labelZh: 'Slack 提及', source: 'dsh-slack', triggerType: 'mention' }],
        mcpServices: [{ id: 'mcp-1', label: 'OpenCost', endpoint: 'https://opencost.svc.plus/mcp', readOnly: true }],
        messageChannels: [{ id: 'ch-1', labelZh: '#finops', provider: 'slack', target: '#finops (C0CS9HY21HQ)' }],
        collaboration: { topologyZh: '#finops 单 Thread 接力协同', threadIsolation: true, mentionOnly: true, maxBotRelays: 3 },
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
      expect(singleResult.templates[0].requiredSkills).toEqual([
        { id: 'ci-cd-workflow-spec', label: 'ci-cd-workflow-spec', required: true },
      ])
      expect(singleResult.templates[0].workspaces).toEqual([
        { id: 'main', labelZh: '主仓', labelEn: '主仓', pathHint: 'xworkmate-app', role: 'primary', readOnly: true },
      ])
      expect(singleResult.templates[0].knowledgeBases).toHaveLength(1)
      expect(singleResult.templates[0].automations).toHaveLength(1)
      expect(singleResult.templates[0].taskIngestions).toHaveLength(1)
      expect(singleResult.templates[0].mcpServices).toHaveLength(1)
      expect(singleResult.templates[0].messageChannels).toHaveLength(1)
      expect(singleResult.templates[0].collaboration).toMatchObject({ threadIsolation: true })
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
    expect(merged).toHaveLength(10)
    expect(merged[0].titleZh).toBe('定制 SRE 闭环')
    expect(merged[0].source).toBe('custom')
    expect(merged[9].id).toBe('custom-extra')
    expect(CURATED_AGENT_TEAM_SCENARIOS[0].titleZh).toBe('观测驱动 SRE 自动闭环')

    const restored = mergeAgentTeamScenarios(CURATED_AGENT_TEAM_SCENARIOS, [])
    expect(restored).toHaveLength(9)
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

  it('renders 9 curated cards, human-gate badges, role chains, plugins, skills, workspaces, and bot-team.catalog extra slot cards', () => {
    const html = renderToStaticMarkup(
      createElement(AgentTeamsCatalogSection, {
        locale: 'zh',
        extraSlotCards: createElement('div', { 'data-extra-catalog-card': 'third-party' }, 'Community Card'),
      }),
    )

    expect(html).toContain('data-xw-scenario-catalog="true"')
    expect(html.match(/data-xw-scenario-card=/g)).toHaveLength(9)
    expect(html.match(/data-xw-scenario-visual="true"/g)).toHaveLength(9)
    expect(html.match(/data-xw-scenario-cover=/g)).toHaveLength(9)
    expect(html.match(/data-xw-scenario-hover-detail=/g)).toHaveLength(9)
    expect(html).toContain('观测驱动 SRE 自动闭环')
    expect(html).toContain('每日值守巡检 &amp; 晨报生成')
    expect(html).toContain('多仓 PR 联合评审 &amp; 安全门禁')
    expect(html).toContain('技术内容多端创作工厂')
    expect(html).toContain('多格式文件清洗 &amp; 账单/日志对账')
    expect(html).toContain('竞品与开源生态深度调研')
    expect(html).toContain('五端协同构建 &amp; 合规发版闭环')
    expect(html).toContain('FinOps 多云成本归因与协作闭环')
    expect(html).toContain('官网增长、SEO/GEO 与投放交付闭环')
    expect(html).toContain('人工审批闸门')
    expect(html).toContain('Inspector (观测采集)')
    expect(html).toContain('data-xw-scenario-deliverable')
    expect(html).toContain('data-xw-scenario-plugins="finops-cost-governance"')
    expect(html).toContain('data-xw-scenario-skills="finops-cost-governance"')
    expect(html).toContain('data-xw-scenario-workspaces="finops-cost-governance"')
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
    expect(registry.getSnapshot()).toHaveLength(10)
    expect(registry.getSnapshot()[9]).toMatchObject({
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
    expect(htmlWithPlugin.match(/data-xw-scenario-card=/g)).toHaveLength(10)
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
    expect(precedenceMerged[9]).toMatchObject({ titleZh: '用户覆盖插件模板', source: 'custom' })

    disposePlugin()
    unsubscribe()
    expect(listener).toHaveBeenCalledTimes(2)
    expect(registry.getPluginTemplates()).toHaveLength(0)
    expect(registry.getSnapshot()).toHaveLength(9)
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
    expect(html).toContain('data-xw-scenario-plugins="sre-closed-loop"')
    expect(html).toContain('data-xw-scenario-skills="sre-closed-loop"')
    expect(html).toContain('data-xw-scenario-workspaces="sre-closed-loop"')
    expect(html).toContain('data-xw-scenario-prompt-preview="true"')
    expect(html).not.toContain('data-xw-open-sidebar=')
    expect(html).not.toContain('data-xw-open-sidebar-slack-apps=')

    const finopsHtml = renderToStaticMarkup(
      createElement(AgentTeamScenarioDetailView, {
        template: CURATED_AGENT_TEAM_SCENARIOS[7],
        locale: 'zh',
        isPinned: false,
        onBack: () => undefined,
        onTogglePin: () => undefined,
        onOpenSidebarWebApp: () => undefined,
      }),
    )
    expect(finopsHtml).toContain('data-xw-scenario-config-dims="finops-cost-governance"')
    expect(finopsHtml).toContain('data-xw-scenario-knowledge="finops-cost-governance"')
    expect(finopsHtml).toContain('data-xw-scenario-automations="finops-cost-governance"')
    expect(finopsHtml).toContain('data-xw-scenario-ingestions="finops-cost-governance"')
    expect(finopsHtml).toContain('data-xw-scenario-mcps="finops-cost-governance"')
    expect(finopsHtml).toContain('data-xw-scenario-channels="finops-cost-governance"')
    expect(finopsHtml).toContain('data-xw-scenario-collaboration="finops-cost-governance"')
    expect(finopsHtml).toContain('data-xw-open-sidebar="beakro"')
    expect(finopsHtml).toContain('data-xw-open-sidebar="slack"')
    expect(finopsHtml).toContain('data-xw-open-sidebar-slack-apps="true"')

    const growthHtml = renderToStaticMarkup(
      createElement(AgentTeamScenarioDetailView, {
        template: CURATED_AGENT_TEAM_SCENARIOS[8],
        locale: 'zh',
        isPinned: false,
        onBack: () => undefined,
        onTogglePin: () => undefined,
      }),
    )
    expect(growthHtml).toContain('data-xw-scenario-detail="web-growth-seo-ads-loop"')
    expect(growthHtml).toContain('data-xw-scenario-config-dims="web-growth-seo-ads-loop"')
    expect(growthHtml).toContain('data-xw-scenario-knowledge="web-growth-seo-ads-loop"')
    expect(growthHtml).toContain('data-xw-scenario-automations="web-growth-seo-ads-loop"')
    expect(growthHtml).toContain('data-xw-scenario-ingestions="web-growth-seo-ads-loop"')
    expect(growthHtml).toContain('data-xw-scenario-mcps="web-growth-seo-ads-loop"')
    expect(growthHtml).toContain('data-xw-scenario-channels="web-growth-seo-ads-loop"')
    expect(growthHtml).toContain('data-xw-scenario-collaboration="web-growth-seo-ads-loop"')
  })
})
