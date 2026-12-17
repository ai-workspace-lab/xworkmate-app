/**
 * Scenario session attachment, cross-plugin sync primitives, JSON export helpers,
 * and history/memory-session -> scenario template synthesis for XWorkmate.
 * Zero DSH kernel modifications; communicates solely through browser storage/events
 * and Cordis workspace/conversation handlers.
 */
import {
  CURATED_SCENARIO_CONFIG_DIMENSIONS,
  formatScenarioConfigAttachmentLines,
} from './scenario-config-dimensions.js'
import type {
  AgentTeamPluginRef,
  AgentTeamRoleSpec,
  AgentTeamScenarioCategory,
  AgentTeamScenarioLaunchHandlers,
  AgentTeamScenarioLaunchOutcome,
  AgentTeamScenarioTemplate,
  AgentTeamSkillRef,
  AgentTeamWorkspaceRef,
} from './agent-teams-catalog.js'

export const ACTIVE_ATTACHED_SCENARIO_STORAGE_KEY = 'xworkmate.agent-teams.attached-scenario.v1'
export const HOME_SCENARIO_SLOTS_STORAGE_KEY = 'xworkmate.home.starter-cards.v1'
export const XWORKMATE_SCENARIO_SYNC_EVENT = 'xworkmate:scenario-sync'

export type ScenarioSyncScope = 'catalog' | 'home' | 'attached'

export interface AttachedScenarioRecord {
  readonly id: string
  readonly titleZh: string
  readonly titleEn: string
  readonly badgeZh: string
  readonly badgeEn: string
  readonly promptZh: string
  readonly promptEn: string
  readonly deliverableZh?: string
  readonly deliverableEn?: string
  readonly attachedAt: string
}

export interface AttachScenarioHandlers extends Omit<AgentTeamScenarioLaunchHandlers, 'startSessionWithPrompt'> {
  readonly startSessionWithPrompt?: (prompt: string, whenDraftExists?: 'append' | 'replace') => void
}

export interface AttachScenarioOutcome extends AgentTeamScenarioLaunchOutcome {
  readonly attached: AttachedScenarioRecord
}

export interface MemorySynthesisInput {
  readonly memoryText: string
  readonly title?: string
  readonly category?: AgentTeamScenarioCategory
  readonly locale?: 'zh' | 'en'
}

type BrowserStorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function resolveStorage(
  storage?: Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>> | null,
): (Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>) | null {
  if (storage !== undefined) return storage
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch (error) {
    console.warn('[xworkmate-ui] Unable to access localStorage for scenario sync:', error)
    return null
  }
}

export function notifyScenarioStateChanged(scope: ScenarioSyncScope = 'catalog'): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return
  try {
    const event =
      typeof CustomEvent === 'function'
        ? new CustomEvent(XWORKMATE_SCENARIO_SYNC_EVENT, { detail: { scope } })
        : ({ type: XWORKMATE_SCENARIO_SYNC_EVENT } as unknown as Event)
    window.dispatchEvent(event)
  } catch (error) {
    console.warn('[xworkmate-ui] Failed broadcasting scenario state sync:', error)
  }
}

export function subscribeScenarioStateChanges(listener: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => undefined
  }
  const onSync = (): void => {
    listener()
  }
  const onStorage = (event: StorageEvent): void => {
    if (
      event.key === null ||
      event.key === ACTIVE_ATTACHED_SCENARIO_STORAGE_KEY ||
      event.key === HOME_SCENARIO_SLOTS_STORAGE_KEY ||
      event.key === 'xworkmate.agent-teams.custom-catalog.v1' ||
      event.key === 'xworkmate.agent-teams.pinned-ids.v1'
    ) {
      listener()
    }
  }
  window.addEventListener(XWORKMATE_SCENARIO_SYNC_EVENT, onSync)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(XWORKMATE_SCENARIO_SYNC_EVENT, onSync)
    window.removeEventListener('storage', onStorage)
  }
}

export function readAttachedScenario(storage?: Pick<Storage, 'getItem'> | null): AttachedScenarioRecord | null {
  const target = storage !== undefined ? storage : resolveStorage(undefined)
  if (!target) return null
  try {
    const raw = target.getItem(ACTIVE_ATTACHED_SCENARIO_STORAGE_KEY)
    if (!raw || !raw.trim()) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const rec = parsed as Record<string, unknown>
    if (typeof rec.id !== 'string' || !rec.id.trim()) return null
    const promptZh = typeof rec.promptZh === 'string' ? rec.promptZh : ''
    const promptEn = typeof rec.promptEn === 'string' ? rec.promptEn : promptZh
    if (!promptZh && !promptEn) return null
    return {
      id: rec.id,
      titleZh: typeof rec.titleZh === 'string' && rec.titleZh.trim() ? rec.titleZh : rec.id,
      titleEn: typeof rec.titleEn === 'string' && rec.titleEn.trim() ? rec.titleEn : rec.id,
      badgeZh: typeof rec.badgeZh === 'string' && rec.badgeZh.trim() ? rec.badgeZh : '已附加',
      badgeEn: typeof rec.badgeEn === 'string' && rec.badgeEn.trim() ? rec.badgeEn : 'Attached',
      promptZh: promptZh || promptEn,
      promptEn: promptEn || promptZh,
      ...(typeof rec.deliverableZh === 'string' && rec.deliverableZh ? { deliverableZh: rec.deliverableZh } : {}),
      ...(typeof rec.deliverableEn === 'string' && rec.deliverableEn ? { deliverableEn: rec.deliverableEn } : {}),
      attachedAt: typeof rec.attachedAt === 'string' ? rec.attachedAt : new Date().toISOString(),
    }
  } catch (error) {
    console.warn('[xworkmate-ui] Failed reading attached scenario:', error)
    return null
  }
}

export function writeAttachedScenario(
  record: AttachedScenarioRecord | null,
  storage?: BrowserStorageLike | null,
): boolean {
  const target = storage !== undefined ? storage : resolveStorage(undefined)
  if (!target) return false
  try {
    if (record === null) {
      if (typeof target.removeItem === 'function') {
        target.removeItem(ACTIVE_ATTACHED_SCENARIO_STORAGE_KEY)
      } else {
        target.setItem(ACTIVE_ATTACHED_SCENARIO_STORAGE_KEY, '')
      }
    } else {
      target.setItem(ACTIVE_ATTACHED_SCENARIO_STORAGE_KEY, JSON.stringify(record))
    }
    notifyScenarioStateChanged('attached')
    return true
  } catch (error) {
    console.warn('[xworkmate-ui] Failed writing attached scenario:', error)
    return false
  }
}

export function formatScenarioSessionAttachment(
  template: Pick<AgentTeamScenarioTemplate, 'id' | 'promptZh' | 'promptEn'> &
    Partial<
      Pick<
        AgentTeamScenarioTemplate,
        | 'titleZh'
        | 'titleEn'
        | 'deliverableZh'
        | 'deliverableEn'
        | 'roles'
        | 'recommendedPlugins'
        | 'requiredSkills'
        | 'workspaces'
        | 'knowledgeBases'
        | 'automations'
        | 'taskIngestions'
        | 'mcpServices'
        | 'messageChannels'
        | 'collaboration'
      >
    >,
  locale: 'zh' | 'en' = 'zh',
): string {
  const isZh = locale === 'zh'
  const title = (isZh ? template.titleZh : template.titleEn)?.trim() ?? ''
  const deliverable = (isZh ? template.deliverableZh : template.deliverableEn)?.trim() ?? ''
  const basePrompt = ((isZh ? template.promptZh : template.promptEn) ?? template.promptZh ?? template.promptEn ?? '').trim()
  const roleChain =
    Array.isArray(template.roles) && template.roles.length > 0
      ? template.roles.map((role) => (isZh ? role.labelZh : role.labelEn)).join(' -> ')
      : ''
  const pluginList =
    Array.isArray(template.recommendedPlugins) && template.recommendedPlugins.length > 0
      ? template.recommendedPlugins.map((p) => p.label || p.id).join(', ')
      : ''
  const skillList =
    Array.isArray(template.requiredSkills) && template.requiredSkills.length > 0
      ? template.requiredSkills.map((s) => s.label || s.id).join(', ')
      : ''
  const workspaceList =
    Array.isArray(template.workspaces) && template.workspaces.length > 0
      ? template.workspaces
          .map((w) => {
            const name = isZh ? w.labelZh : w.labelEn
            const modeTag = w.readOnly ? (isZh ? '只读' : 'ro') : w.role === 'worktree' ? 'worktree' : ''
            return `${name} (${w.pathHint}${modeTag ? ` · ${modeTag}` : ''})`
          })
          .join(', ')
      : ''
  const configLines = formatScenarioConfigAttachmentLines(template, locale)

  if (!title && !roleChain && !deliverable && !pluginList && !skillList && !workspaceList && configLines.length === 0) {
    return basePrompt
  }

  const headerLines = isZh
    ? [
        ...(title ? [`[已附加场景模板: ${title} (${template.id})]`] : []),
        ...(roleChain ? [`协作链路: ${roleChain}`] : []),
        ...(pluginList ? [`依赖插件: ${pluginList}`] : []),
        ...(skillList ? [`依赖 Skills: ${skillList}`] : []),
        ...(workspaceList ? [`工作空间: ${workspaceList}`] : []),
        ...configLines,
        ...(deliverable ? [`期望交付物: ${deliverable}`] : []),
      ]
    : [
        ...(title ? [`[Attached Scenario: ${title} (${template.id})]`] : []),
        ...(roleChain ? [`Workflow: ${roleChain}`] : []),
        ...(pluginList ? [`Plugins: ${pluginList}`] : []),
        ...(skillList ? [`Skills: ${skillList}`] : []),
        ...(workspaceList ? [`Workspaces: ${workspaceList}`] : []),
        ...configLines,
        ...(deliverable ? [`Expected Deliverable: ${deliverable}`] : []),
      ]

  return `${headerLines.join('\n')}\n\n${basePrompt}`
}

/**
 * Attach any scenario template directly to the active or new task session,
 * persisting the active attached badge for Home/Composer status and seeding the prompt.
 */
export function attachScenarioToTaskSession(
  template: Pick<AgentTeamScenarioTemplate, 'id' | 'promptZh' | 'promptEn'> &
    Partial<
      Pick<
        AgentTeamScenarioTemplate,
        | 'titleZh'
        | 'titleEn'
        | 'badgeZh'
        | 'badgeEn'
        | 'deliverableZh'
        | 'deliverableEn'
        | 'roles'
        | 'recommendedPlugins'
        | 'requiredSkills'
        | 'workspaces'
        | 'knowledgeBases'
        | 'automations'
        | 'taskIngestions'
        | 'mcpServices'
        | 'messageChannels'
        | 'collaboration'
      >
    >,
  handlers: AttachScenarioHandlers,
  locale: 'zh' | 'en' = 'zh',
  options: {
    readonly mode?: 'append' | 'replace'
    readonly storage?: BrowserStorageLike | null
  } = {},
): AttachScenarioOutcome {
  const mode = options.mode ?? 'append'
  const formattedPrompt = formatScenarioSessionAttachment(template, locale)
  const attached: AttachedScenarioRecord = {
    id: template.id,
    titleZh: template.titleZh?.trim() || template.id,
    titleEn: template.titleEn?.trim() || template.titleZh?.trim() || template.id,
    badgeZh: template.badgeZh?.trim() || '场景模板',
    badgeEn: template.badgeEn?.trim() || template.badgeZh?.trim() || 'Scenario',
    promptZh: template.promptZh,
    promptEn: template.promptEn,
    ...(template.deliverableZh ? { deliverableZh: template.deliverableZh } : {}),
    ...(template.deliverableEn ? { deliverableEn: template.deliverableEn } : {}),
    attachedAt: new Date().toISOString(),
  }

  writeAttachedScenario(attached, options.storage)

  let method: AgentTeamScenarioLaunchOutcome['method'] = 'noop'
  if (handlers.startSessionWithPrompt) {
    handlers.startSessionWithPrompt(formattedPrompt, mode)
    method = 'start-session'
  } else if (handlers.setComposerDraft) {
    handlers.setComposerDraft(formattedPrompt)
    method = 'draft'
  }

  handlers.selectConversationPanel?.()
  return {
    templateId: template.id,
    prompt: formattedPrompt,
    method,
    attached,
  }
}

export function serializeScenarioTemplatesForExport(
  templates: readonly AgentTeamScenarioTemplate[],
): string {
  const portable = templates.map((item) => {
    const out: Record<string, unknown> = {
      id: item.id,
      category: item.category,
      badgeZh: item.badgeZh,
      badgeEn: item.badgeEn,
      titleZh: item.titleZh,
      titleEn: item.titleEn,
      summaryZh: item.summaryZh,
      summaryEn: item.summaryEn,
      deliverableZh: item.deliverableZh,
      deliverableEn: item.deliverableEn,
      hasHumanGate: item.hasHumanGate,
      roles: item.roles,
      recommendedPlugins: item.recommendedPlugins,
      requiredSkills: item.requiredSkills ?? [],
      workspaces: item.workspaces ?? [],
      ...(item.knowledgeBases ? { knowledgeBases: item.knowledgeBases } : {}),
      ...(item.automations ? { automations: item.automations } : {}),
      ...(item.taskIngestions ? { taskIngestions: item.taskIngestions } : {}),
      ...(item.mcpServices ? { mcpServices: item.mcpServices } : {}),
      ...(item.messageChannels ? { messageChannels: item.messageChannels } : {}),
      ...(item.collaboration ? { collaboration: item.collaboration } : {}),
      promptZh: item.promptZh,
      promptEn: item.promptEn,
    }
    if (
      item.coverImageUrl &&
      (item.coverImageUrl.startsWith('https://') || item.coverImageUrl.startsWith('http://'))
    ) {
      out.coverImageUrl = item.coverImageUrl
    }
    return out
  })
  return JSON.stringify(portable, null, 2)
}

function inferScenarioCategory(text: string): AgentTeamScenarioCategory {
  const lower = text.toLowerCase()
  if (/(finops|opencost|cur2|athena|billing|cost|budget|成本|预算|费用)/i.test(lower)) {
    return 'finops'
  }
  if (/(sre|alert|latency|p99|incident|5xx|oom|prometheus|otel|owl|告警|故障|根因|排障)/i.test(lower)) {
    return 'sre'
  }
  if (/(cron|schedule|briefing|patrol|daily|巡检|晨报|定时|值守)/i.test(lower)) {
    return 'automation'
  }
  if (/(csv|sql|parquet|billing|reconcile|etl|data|账单|对账|清洗|数据)/i.test(lower)) {
    return 'data'
  }
  if (/(seo|geo|aeo|robots\.txt|sitemap|llms\.txt|google ads|chatgpt ads|reddit ads|x ads|utm|ga4|gtm|官网增长|投放|爬虫策略)/i.test(lower)) {
    return 'growth'
  }
  if (/(blog|post|markdown|xiaohongshu|content|docs|文章|文案|创作|发布内容)/i.test(lower)) {
    return 'content'
  }
  if (/(competitor|benchmark|research|architecture|adr|survey|调研|对比|竞品)/i.test(lower)) {
    return 'research'
  }
  return 'engineering'
}

function inferHasHumanGate(text: string): boolean {
  return /(prod|production|deploy|merge|delete|drop|release|approval|gate|生产|发布|合并|删除|审批|放行|闸门)/i.test(
    text,
  )
}

function stableShortHash(value: string): string {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36).slice(0, 6)
}

function slugifyAscii(text: string): string {
  const ascii = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28)
  return ascii || 'workflow'
}

function extractChecklistLines(memoryText: string): readonly string[] {
  return memoryText
    .split(/\r?\n|(?<=[。；.;])\s+/)
    .map((line) => line.replace(/^\s*(?:[-*•]+|\d+[.)、])\s*/, '').trim())
    .filter((line) => line.length >= 4)
    .slice(0, 6)
}

/**
 * Deterministic pure synthesizer turning history/memory session notes into an importable
 * `AgentTeamScenarioTemplate` wired with `/deja` recall & verification roles.
 */
export function synthesizeScenarioTemplateFromMemory(
  input: MemorySynthesisInput,
): AgentTeamScenarioTemplate {
  const rawMemory = input.memoryText.trim()
  if (!rawMemory) {
    throw new Error('请先输入或粘贴历史会话/记忆片段（memoryText 不能为空）。')
  }

  const lines = extractChecklistLines(rawMemory)
  const effectiveLines = lines.length > 0 ? lines : [rawMemory.slice(0, 120)]
  const category = input.category ?? inferScenarioCategory(`${input.title ?? ''} ${rawMemory}`)
  const hasHumanGate = inferHasHumanGate(`${input.title ?? ''} ${rawMemory}`)

  const derivedTitle =
    input.title?.trim() ||
    effectiveLines[0].replace(/[。；.;:!！?？]+$/, '').slice(0, 28) ||
    '历史记忆提炼工作流'
  const id = `memory-${slugifyAscii(derivedTitle)}-${stableShortHash(`${category}:${rawMemory}`)}`

  const stepsBlockZh = effectiveLines.map((step, i) => `${i + 1}. ${step}`).join('\n')
  const stepsBlockEn = effectiveLines.map((step, i) => `${i + 1}. ${step}`).join('\n')

  const roles: readonly AgentTeamRoleSpec[] = hasHumanGate
    ? [
        { id: 'memory-recall', labelZh: 'Recall (/deja 记忆召回)', labelEn: 'Recall (/deja Context)' },
        { id: 'executor', labelZh: 'Executor (增量执行)', labelEn: 'Executor (Runbook)' },
        { id: 'gatekeeper', labelZh: 'Gatekeeper (人工放行)', labelEn: 'Gatekeeper (Human Gate)' },
      ]
    : [
        { id: 'memory-recall', labelZh: 'Recall (/deja 记忆召回)', labelEn: 'Recall (/deja Context)' },
        { id: 'executor', labelZh: 'Executor (任务执行)', labelEn: 'Executor (Task)' },
        { id: 'verifier', labelZh: 'Verifier (结果校验)', labelEn: 'Verifier (Check)' },
      ]

  const recommendedPlugins: readonly AgentTeamPluginRef[] = [
    { id: '@nanmicoder/dsh-agent-teams', label: 'AgentTeams', required: true },
    { id: 'dsh-deja', label: 'dsh-deja', required: true },
    ...(category === 'finops'
      ? [
          { id: 'dsh-slack', label: 'dsh-slack', required: true },
          { id: '@ai-workspace-lab/dsh-connector-owl', label: 'dsh-connector-owl' },
          { id: '@ai-workspace-lab/dsh-connectors', label: 'dsh-connectors' },
        ]
      : []),
    ...(category === 'sre' || category === 'automation'
      ? [{ id: '@ai-workspace-lab/dsh-connector-owl', label: 'dsh-connector-owl' }]
      : []),
    ...(category === 'growth'
      ? [
          { id: '@ai-workspace-lab/dsh-connectors', label: 'dsh-connectors (MCP 核心)', required: true },
          { id: '@ai-workspace-lab/dsh-browser-use-bundle', label: 'Browser-Use Bundle', required: true },
          { id: 'chrome-devtools-mcp', label: 'Chrome DevTools MCP', required: true },
          { id: 'modern-web-guidance-plugin', label: 'Modern Web Guidance', required: true },
        ]
      : []),
    ...(category === 'engineering'
      ? [{ id: '@ai-workspace-lab/dsh-connectors', label: 'dsh-connectors' }]
      : []),
  ]

  const requiredSkills: readonly AgentTeamSkillRef[] =
    category === 'finops'
      ? [
          { id: 'aws-billing-and-cost-management', label: 'aws-billing-and-cost-management', required: true },
          { id: 'capacity-cost-and-resource-lifecycle', label: 'capacity-cost-and-resource-lifecycle' },
        ]
      : category === 'sre' || category === 'automation'
        ? [{ id: 'owl-diagnostics', label: 'owl-diagnostics', required: true }]
        : category === 'growth'
          ? [
              { id: 'modern-web-guidance', label: 'modern-web-guidance', required: true },
              { id: 'multi-domain-seo-geo-ai-bot-governance', label: 'multi-domain-seo-geo-ai-bot-governance', required: true },
              { id: 'paid-ads-platform-onboarding', label: 'paid-ads-platform-onboarding' },
            ]
          : [{ id: 'harness-workflow', label: 'harness-workflow', required: true }]

  const workspaces: readonly AgentTeamWorkspaceRef[] =
    category === 'finops'
      ? [{ id: 'gitops', labelZh: 'GitOps 声明仓', labelEn: 'GitOps Declarations', pathHint: 'gitops', role: 'primary', readOnly: false }]
      : category === 'sre' || category === 'automation'
        ? [{ id: 'observability', labelZh: '可观测规则仓', labelEn: 'Observability Repo', pathHint: 'observability.svc.plus', role: 'primary', readOnly: true }]
        : category === 'growth'
          ? [
              { id: 'portal', labelZh: '官网与前端工程仓', labelEn: 'Web Portal Repo', pathHint: 'portal', role: 'worktree', readOnly: false },
              { id: 'knowledge', labelZh: '品牌文案与合规知识库', labelEn: 'Docs & Brand Repo', pathHint: 'knowledge', role: 'reference', readOnly: true },
              { id: 'gitops', labelZh: '边缘路由与灰度发布仓', labelEn: 'Edge & GitOps Repo', pathHint: 'gitops', role: 'worktree', readOnly: false },
            ]
          : [{ id: 'xworkmate-app', labelZh: '当前工作区', labelEn: 'Active Workspace', pathHint: 'xworkmate-app', role: 'primary', readOnly: false }]

  const summarySource = effectiveLines.slice(0, 2).join('；')
  const summaryZh = `基于历史会话与 /deja 记忆沉淀的工作流：${summarySource.slice(0, 88)}`
  const summaryEn = `Workflow synthesized from prior session memory (/deja): ${summarySource.slice(0, 88)}`

  const promptZh =
    `请基于历史记忆与 /deja 过往决策上下文启动「${derivedTitle}」：\n` +
    `0. 先通过 /deja 召回与本任务相关的历史修复经验、约束与避坑记录；\n` +
    `${stepsBlockZh}\n` +
    (hasHumanGate
      ? '收尾：汇总校验结果与变更清单，涉及生产或不可逆操作前停在人工确认闸门。'
      : '收尾：输出可验证的完成摘要，并将关键决策沉淀回 /deja 记忆索引。')

  const promptEn =
    `Launch "${derivedTitle}" grounded in historical session memory (/deja):\n` +
    `0. First run /deja recall for prior decisions, pitfalls, and constraints;\n` +
    `${stepsBlockEn}\n` +
    (hasHumanGate
      ? 'Close: summarize verification evidence and pause at the human gate before destructive/prod actions.'
      : 'Close: summarize verified outputs and persist key decisions back to /deja memory.')

  const inferredDims =
    category === 'finops'
      ? CURATED_SCENARIO_CONFIG_DIMENSIONS['finops-cost-governance']
      : category === 'growth'
        ? CURATED_SCENARIO_CONFIG_DIMENSIONS['web-growth-seo-ads-loop']
        : undefined

  return {
    id,
    category,
    badgeZh: '记忆沉淀',
    badgeEn: 'From Memory',
    titleZh: derivedTitle,
    titleEn: input.title?.trim() ? input.title.trim() : `Memory: ${derivedTitle}`,
    summaryZh,
    summaryEn,
    deliverableZh: hasHumanGate
      ? '执行结果 + /deja 上下文引用 + 人工确认清单'
      : '执行结果 + /deja 决策摘要',
    deliverableEn: hasHumanGate
      ? 'Verified Output + /deja Context + Human Gate Sign-off'
      : 'Verified Output + /deja Decision Summary',
    hasHumanGate,
    roles,
    recommendedPlugins,
    requiredSkills,
    workspaces,
    ...(inferredDims ?? {}),
    promptZh,
    promptEn,
    source: 'custom',
  }
}

/**
 * Generate an interactive `/deja` prompt so the Agent inspects live session memory
 * and outputs an importable `AgentTeamScenarioTemplate` JSON payload.
 */
export function buildMemorySynthesisPrompt(
  options: {
    readonly topic?: string
    readonly memorySnippet?: string
    readonly locale?: 'zh' | 'en'
  } = {},
): string {
  const isZh = (options.locale ?? 'zh') === 'zh'
  const topic = options.topic?.trim()
  const snippet = options.memorySnippet?.trim()

  if (isZh) {
    return [
      `/deja 请检索并结合我最近的工程/排障历史记忆会话${topic ? `（主题：${topic}）` : ''}，总结并提炼成一份可直接导入 XWorkmate 的标准 JSON 场景模板：`,
      ...(snippet ? [`补充上下文片段：\n${snippet}`] : []),
      '输出要求：仅返回一个合法的 JSON 对象（可直接粘贴进“导入 JSON 模板”或“首页自定义导入”），包含字段：id, category (sre|finops|automation|engineering|content|data|research|growth), titleZh, titleEn, summaryZh, summaryEn, deliverableZh, deliverableEn, hasHumanGate, roles, recommendedPlugins, requiredSkills, workspaces, promptZh, promptEn。',
    ].join('\n\n')
  }

  return [
    `/deja Recall recent session memories${topic ? ` related to "${topic}"` : ''} and synthesize a reusable XWorkmate scenario template JSON object:`,
    ...(snippet ? [`Additional context snippet:\n${snippet}`] : []),
    'Output a valid JSON object (importable into XWorkmate Scenario Catalog or Home cards) containing: id, category (sre|finops|automation|engineering|content|data|research|growth), titleZh, titleEn, summaryZh, summaryEn, deliverableZh, deliverableEn, hasHumanGate, roles, recommendedPlugins, requiredSkills, workspaces, promptZh, promptEn.',
  ].join('\n\n')
}
