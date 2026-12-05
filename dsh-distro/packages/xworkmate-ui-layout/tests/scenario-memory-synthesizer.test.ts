import { describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  AgentTeamsCatalogSection,
  CURATED_AGENT_TEAM_SCENARIOS,
  attachScenarioToTaskSession,
  buildMemorySynthesisPrompt,
  parseCustomScenarioTemplates,
  readAttachedScenario,
  serializeScenarioTemplatesForExport,
  synthesizeScenarioTemplateFromMemory,
  writeAttachedScenario,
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

describe('Scenario session attachment & memory synthesizer', () => {
  it('attaches selected scenario to task session, persists record, and switches back to conversation', () => {
    const storage = createMemoryStorage()
    const startSessionWithPrompt = vi.fn()
    const selectConversationPanel = vi.fn()
    const tpl = CURATED_AGENT_TEAM_SCENARIOS[0]

    const outcome = attachScenarioToTaskSession(
      tpl,
      { startSessionWithPrompt, selectConversationPanel },
      'zh',
      { mode: 'append', storage },
    )

    expect(outcome.method).toBe('start-session')
    expect(outcome.prompt).toContain(tpl.titleZh)
    expect(outcome.prompt).toContain(tpl.promptZh)
    expect(startSessionWithPrompt).toHaveBeenCalledWith(outcome.prompt, 'append')
    expect(selectConversationPanel).toHaveBeenCalledTimes(1)

    const saved = readAttachedScenario(storage)
    expect(saved?.id).toBe(tpl.id)
    expect(saved?.titleZh).toBe(tpl.titleZh)

    writeAttachedScenario(null, storage)
    expect(readAttachedScenario(storage)).toBeNull()
  })

  it('falls back to setComposerDraft when workspace session starter is unavailable', () => {
    const storage = createMemoryStorage()
    const setComposerDraft = vi.fn()
    const tpl = CURATED_AGENT_TEAM_SCENARIOS[1]

    const outcome = attachScenarioToTaskSession(tpl, { setComposerDraft }, 'en', { storage })
    expect(outcome.method).toBe('draft')
    expect(setComposerDraft).toHaveBeenCalledWith(outcome.prompt)
    expect(outcome.prompt).toContain(tpl.titleEn)
  })

  it('synthesizes an executable custom scenario template from history/memory notes', () => {
    const tpl = synthesizeScenarioTemplateFromMemory({
      title: 'K8s 网关延迟回溯与发布',
      memoryText:
        '1. 用 Owl 和 Prometheus 查询最近 P99 延迟异常\n2. 在独立 worktree 中修复超时配置\n3. 发布生产前必须人工审批放行',
    })

    expect(tpl.id).toMatch(/^memory-/)
    expect(tpl.category).toBe('sre')
    expect(tpl.hasHumanGate).toBe(true)
    expect(tpl.source).toBe('custom')
    expect(tpl.recommendedPlugins.some((p) => p.id === 'dsh-deja')).toBe(true)
    expect(tpl.promptZh).toContain('/deja')
    expect(tpl.promptZh).toContain('P99')
  })

  it('builds /deja memory synthesis prompt and exports portable scenario JSON', () => {
    const prompt = buildMemorySynthesisPrompt({
      topic: '网关发布',
      memorySnippet: '上次因为缺少回滚验证被卡住',
      locale: 'zh',
    })
    expect(prompt).toContain('/deja')
    expect(prompt).toContain('网关发布')
    expect(prompt).toContain('promptZh')

    const exported = serializeScenarioTemplatesForExport(CURATED_AGENT_TEAM_SCENARIOS.slice(0, 2))
    const reParsed = parseCustomScenarioTemplates(exported)
    expect(reParsed.ok).toBe(true)
    if (reParsed.ok) {
      expect(reParsed.templates).toHaveLength(2)
      expect(reParsed.templates[0].id).toBe(CURATED_AGENT_TEAM_SCENARIOS[0].id)
    }
  })

  it('renders memory synthesis, JSON export, and pin-to-home actions in AgentTeamsCatalogSection', () => {
    const html = renderToStaticMarkup(
      createElement(AgentTeamsCatalogSection, {
        onPinToHome: vi.fn(),
        onSynthesizeViaAgent: vi.fn(),
      }),
    )
    expect(html).toContain('data-xw-scenario-synthesize-toggle="true"')
    expect(html).toContain('data-xw-scenario-export="true"')
    expect(html).toContain(`data-xw-scenario-pin-home="${CURATED_AGENT_TEAM_SCENARIOS[0].id}"`)
  })
})
