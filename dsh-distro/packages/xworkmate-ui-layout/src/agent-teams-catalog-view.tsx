/**
 * AgentTeams Scenario Template Catalog view & Scenario Detail View rendered inside BotTeamPanel.
 * Uses visual artwork cards with concise resting titles and floating glass hover details,
 * while clicking a card navigates into its full Detail View.
 */
import { useEffect, useState, useSyncExternalStore, type ReactElement, type ReactNode } from 'react'
import {
  AGENT_TEAM_SCENARIO_CATEGORIES,
  CURATED_AGENT_TEAM_SCENARIOS,
  filterAgentTeamScenarios,
  mergeAgentTeamScenarios,
  parseCustomScenarioTemplates,
  readCustomScenarioTemplates,
  readPinnedScenarioIds,
  resolveScenarioCoverBackground,
  togglePinnedScenarioId,
  writeCustomScenarioTemplates,
  writePinnedScenarioIds,
  type AgentTeamScenarioCatalogRegistry,
  type AgentTeamScenarioFilterCategory,
  type AgentTeamScenarioTemplate,
} from './agent-teams-catalog.js'

const IMPORT_EXAMPLE_JSON = `{
  "id": "custom-release-audit",
  "category": "engineering",
  "titleZh": "自定义发布核验团队",
  "summaryZh": "3-Bot 检查构建产物、回滚方案与变更日志",
  "deliverableZh": "发布就绪核验单 (Markdown)",
  "hasHumanGate": true,
  "roles": ["Inspector", "Verifier", "Gatekeeper"],
  "recommendedPlugins": ["@nanmicoder/dsh-agent-teams"],
  "promptZh": "启动 3-Bot 发布核验流程：先只读核对变更与回滚策略，确认后等待人工放行。"
}`

export interface AgentTeamsCatalogSectionProps {
  readonly locale?: 'zh' | 'en'
  readonly curatedTemplates?: readonly AgentTeamScenarioTemplate[]
  readonly pluginTemplates?: readonly AgentTeamScenarioTemplate[]
  readonly registry?: AgentTeamScenarioCatalogRegistry
  readonly initialCustomTemplates?: readonly AgentTeamScenarioTemplate[]
  readonly initialPinnedIds?: readonly string[]
  readonly pinnedIds?: readonly string[]
  readonly onTogglePin?: (templateId: string) => void
  readonly onSelectTemplate?: (template: AgentTeamScenarioTemplate) => void
  readonly extraSlotCards?: ReactNode
  readonly onLaunchTemplate?: (template: AgentTeamScenarioTemplate) => void
  readonly onCopyPrompt?: (template: AgentTeamScenarioTemplate, prompt: string) => Promise<boolean> | boolean | void
  readonly onOpenMarket?: () => void
  readonly storage?: Pick<Storage, 'getItem' | 'setItem'> | null
}

export interface AgentTeamScenarioDetailViewProps {
  readonly template: AgentTeamScenarioTemplate
  readonly locale?: 'zh' | 'en'
  readonly isPinned?: boolean
  readonly onBack: () => void
  readonly onTogglePin?: (templateId: string) => void
  readonly onLaunchTemplate?: (template: AgentTeamScenarioTemplate) => void
  readonly onCopyPrompt?: (template: AgentTeamScenarioTemplate, prompt: string) => Promise<boolean> | boolean | void
  readonly statusCardsSlot?: ReactNode
  readonly liveSectionSlot?: ReactNode
  readonly detailSlot?: ReactNode
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    return false
  }
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch (error) {
    console.warn('[xworkmate-ui-layout] Failed copying AgentTeams prompt to clipboard:', error)
    return false
  }
}

const EMPTY_PLUGIN_TEMPLATES: readonly AgentTeamScenarioTemplate[] = []

export function AgentTeamScenarioDetailView({
  template,
  locale = 'zh',
  isPinned = false,
  onBack,
  onTogglePin,
  onLaunchTemplate,
  onCopyPrompt,
  statusCardsSlot,
  liveSectionSlot,
  detailSlot,
}: AgentTeamScenarioDetailViewProps): ReactElement {
  const isZh = locale === 'zh'
  const [copied, setCopied] = useState(false)
  const title = isZh ? template.titleZh : template.titleEn
  const summary = isZh ? template.summaryZh : template.summaryEn
  const deliverable = isZh ? template.deliverableZh : template.deliverableEn
  const badge = isZh ? template.badgeZh : template.badgeEn
  const prompt = isZh ? template.promptZh : template.promptEn
  const coverBg = resolveScenarioCoverBackground(template)

  const handleCopy = async (): Promise<void> => {
    const handled = onCopyPrompt ? await onCopyPrompt(template, prompt) : await copyTextToClipboard(prompt)
    if (handled !== false) {
      setCopied(true)
      if (typeof window !== 'undefined') {
        window.setTimeout(() => setCopied(false), 1800)
      }
    }
  }

  return (
    <div className="xw-detail-view" data-xw-scenario-detail={template.id}>
      <div className="xw-detail-hero">
        <div
          className="xw-detail-hero-bg"
          style={{ backgroundImage: coverBg }}
          aria-hidden="true"
        />
        <div className="xw-detail-hero-scrim" aria-hidden="true" />
        <div className="xw-detail-hero-content">
          <div className="xw-detail-topbar">
            <button
              type="button"
              className="xw-frosted-btn"
              data-xw-scenario-back="true"
              onClick={onBack}
            >
              ← {isZh ? '返回场景模板目录' : 'Back to Catalog'}
            </button>
            <div className="xw-detail-topbar-meta">
              <span className="xw-scenario-badge">{badge}</span>
              {template.hasHumanGate && (
                <span className="xw-scenario-gate-chip" data-xw-scenario-gate="true">
                  {isZh ? '人工审批闸门' : 'Human Gate'}
                </span>
              )}
              {onTogglePin && (
                <button
                  type="button"
                  className={`xw-scenario-pin-btn${isPinned ? ' is-pinned' : ''}`}
                  data-xw-scenario-pin={template.id}
                  aria-pressed={isPinned}
                  onClick={() => onTogglePin(template.id)}
                >
                  {isPinned ? (isZh ? '★ 已置顶' : '★ Pinned') : (isZh ? '☆ 置顶' : '☆ Pin')}
                </button>
              )}
            </div>
          </div>

          <h2 className="xw-detail-title">{title}</h2>
          <p className="xw-detail-summary">{summary}</p>

          <div className="xw-detail-hero-actions">
            <button
              type="button"
              className="xw-scenario-btn-primary"
              data-xw-scenario-launch={template.id}
              onClick={() => onLaunchTemplate?.(template)}
            >
              {isZh ? '一键启动团队' : 'Launch Team'}
            </button>
            <button
              type="button"
              className="xw-frosted-btn"
              data-xw-scenario-copy={template.id}
              onClick={() => {
                void handleCopy()
              }}
            >
              {copied ? (isZh ? '已复制提示词' : 'Prompt Copied') : (isZh ? '复制提示词' : 'Copy Prompt')}
            </button>
          </div>
        </div>
      </div>

      {statusCardsSlot && (
        <div className="xw-bot-team-cards-grid" data-xw-scenario-status-cards="true">
          {statusCardsSlot}
        </div>
      )}

      {liveSectionSlot}

      {detailSlot}

      <div className="xw-panel-card xw-detail-spec-card">
        {template.roles.length > 0 && (
          <div className="xw-detail-block">
            <div className="xw-detail-label">{isZh ? '多智能体协作链路' : 'Agent Collaboration Flow'}</div>
            <div className="xw-scenario-roles" data-xw-scenario-roles={template.id}>
              {template.roles.map((role, index) => (
                <span key={role.id} className="xw-scenario-role-item">
                  {index > 0 && <span className="xw-scenario-role-arrow" aria-hidden="true">→</span>}
                  <span className="xw-scenario-role-chip">{isZh ? role.labelZh : role.labelEn}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="xw-detail-block">
          <div className="xw-detail-label">{isZh ? '标准交付物' : 'Expected Deliverable'}</div>
          <div className="xw-scenario-deliverable" data-xw-scenario-deliverable={template.id}>
            <span>{deliverable}</span>
          </div>
        </div>

        {template.recommendedPlugins.length > 0 && (
          <div className="xw-detail-block">
            <div className="xw-detail-label">{isZh ? '联动能力与推荐插件' : 'Recommended Plugins'}</div>
            <div className="xw-scenario-plugins" data-xw-scenario-plugins={template.id}>
              {template.recommendedPlugins.map((plugin) => (
                <span
                  key={plugin.id}
                  className={`xw-scenario-plugin-chip${plugin.required ? ' is-required' : ''}`}
                >
                  {plugin.label}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="xw-detail-block">
          <div className="xw-detail-label">{isZh ? '可执行提示词（C+V）' : 'Executable Prompt'}</div>
          <pre className="xw-scenario-prompt-preview" data-xw-scenario-prompt-preview="true">
            {prompt}
          </pre>
        </div>
      </div>
    </div>
  )
}

export function AgentTeamsCatalogSection({
  locale = 'zh',
  curatedTemplates = CURATED_AGENT_TEAM_SCENARIOS,
  pluginTemplates = EMPTY_PLUGIN_TEMPLATES,
  registry,
  initialCustomTemplates,
  initialPinnedIds,
  pinnedIds: controlledPinnedIds,
  onTogglePin: controlledOnTogglePin,
  onSelectTemplate,
  extraSlotCards,
  onLaunchTemplate,
  onCopyPrompt,
  onOpenMarket,
  storage,
}: AgentTeamsCatalogSectionProps): ReactElement {
  const isZh = locale === 'zh'
  const [category, setCategory] = useState<AgentTeamScenarioFilterCategory>('all')
  const [query, setQuery] = useState('')
  const [customTemplates, setCustomTemplates] = useState<readonly AgentTeamScenarioTemplate[]>(
    () => initialCustomTemplates ?? [],
  )
  const [internalPinnedIds, setInternalPinnedIds] = useState<readonly string[]>(() => initialPinnedIds ?? [])
  const [importOpen, setImportOpen] = useState(false)
  const [importDraft, setImportDraft] = useState('')
  const [importError, setImportError] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const pinnedIds = controlledPinnedIds ?? internalPinnedIds

  const subscribedPluginTemplates = useSyncExternalStore(
    (listener) => (registry ? registry.subscribe(listener) : () => undefined),
    () => (registry ? registry.getPluginTemplates() : pluginTemplates),
    () => (registry ? registry.getPluginTemplates() : pluginTemplates),
  )

  useEffect(() => {
    if (initialCustomTemplates === undefined) {
      const loaded = readCustomScenarioTemplates(storage)
      if (loaded.length > 0) {
        setCustomTemplates(loaded)
      }
    }
    if (controlledPinnedIds === undefined && initialPinnedIds === undefined) {
      const loadedPins = readPinnedScenarioIds(storage)
      if (loadedPins.length > 0) {
        setInternalPinnedIds(loadedPins)
      }
    }
  }, [controlledPinnedIds, initialCustomTemplates, initialPinnedIds, storage])

  const allTemplates = mergeAgentTeamScenarios(curatedTemplates, customTemplates, subscribedPluginTemplates)
  const filteredTemplates = filterAgentTeamScenarios(allTemplates, { category, query, pinnedIds })
  const pinnedSet = new Set(pinnedIds)

  const handleTogglePin = (templateId: string): void => {
    if (controlledOnTogglePin) {
      controlledOnTogglePin(templateId)
      return
    }
    const nextPinned = togglePinnedScenarioId(pinnedIds, templateId)
    setInternalPinnedIds(nextPinned)
    writePinnedScenarioIds(nextPinned, storage)
  }

  const handleImportSubmit = (): void => {
    const result = parseCustomScenarioTemplates(importDraft)
    if (!result.ok) {
      setImportError(result.error)
      return
    }
    const nextById = new Map<string, AgentTeamScenarioTemplate>()
    for (const existing of customTemplates) {
      nextById.set(existing.id, existing)
    }
    for (const imported of result.templates) {
      nextById.set(imported.id, imported)
    }
    const nextCustom = Array.from(nextById.values())
    setCustomTemplates(nextCustom)
    writeCustomScenarioTemplates(nextCustom, storage)
    setImportError(null)
    setImportDraft('')
    setImportOpen(false)
  }

  const handleRemoveCustom = (templateId: string): void => {
    const nextCustom = customTemplates.filter((item) => item.id !== templateId)
    setCustomTemplates(nextCustom)
    writeCustomScenarioTemplates(nextCustom, storage)
  }

  const handleCopy = async (template: AgentTeamScenarioTemplate): Promise<void> => {
    const prompt = isZh ? template.promptZh : template.promptEn
    const handled = onCopyPrompt ? await onCopyPrompt(template, prompt) : await copyTextToClipboard(prompt)
    if (handled !== false) {
      setCopiedId(template.id)
      if (typeof window !== 'undefined') {
        window.setTimeout(() => {
          setCopiedId((current) => (current === template.id ? null : current))
        }, 1800)
      }
    }
  }

  const pluginExtraCount = subscribedPluginTemplates.length
  const countParts = isZh
    ? [
        `${curatedTemplates.length} 个精选模板`,
        ...(pluginExtraCount > 0 ? [`+${pluginExtraCount} 插件扩展`] : []),
        ...(customTemplates.length > 0 ? [`+${customTemplates.length} 自定义`] : []),
      ]
    : [
        `${curatedTemplates.length} curated`,
        ...(pluginExtraCount > 0 ? [`+${pluginExtraCount} plugin`] : []),
        ...(customTemplates.length > 0 ? [`+${customTemplates.length} custom`] : []),
      ]
  const countText = countParts.join(' · ')

  return (
    <section className="xw-panel-card xw-catalog-section" data-xw-scenario-catalog="true">
      <div className="xw-catalog-header">
        <div>
          <div className="xw-catalog-title-row">
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>
              {isZh ? 'AgentTeams 场景模板目录' : 'AgentTeams Scenario Catalog'}
            </h3>
            <span className="xw-catalog-count">{countText}</span>
          </div>
          <p className="xw-catalog-subtitle">
            {isZh
              ? '悬停卡片浮动查看详情，点击卡片进入完整工作台与运行状态（支持插件向 bot-team.catalog 扩展或导入 JSON 模板）。'
              : 'Hover cards to preview workflow details or click any card to open its full detail view (extensible via bot-team.catalog & JSON import).'}
          </p>
        </div>
        <div className="xw-catalog-header-actions">
          <button
            type="button"
            className="xw-chip-btn"
            data-xw-scenario-import-toggle="true"
            onClick={() => {
              setImportOpen((open) => !open)
              setImportError(null)
            }}
          >
            {isZh ? '+ 导入 JSON 模板' : '+ Import JSON'}
          </button>
          {onOpenMarket && (
            <button
              type="button"
              className="xw-chip-btn"
              data-xw-open-market="true"
              onClick={onOpenMarket}
            >
              {isZh ? '插件市场' : 'Plugin Market'}
            </button>
          )}
        </div>
      </div>

      <div className="xw-catalog-toolbar">
        <div className="xw-catalog-filters" role="tablist" aria-label={isZh ? '场景分类' : 'Scenario Categories'}>
          {AGENT_TEAM_SCENARIO_CATEGORIES.map((cat) => {
            const active = category === cat.id
            const baseLabel = isZh ? cat.labelZh : cat.labelEn
            const label =
              cat.id === 'pinned' && pinnedIds.length > 0 ? `${baseLabel} (${pinnedIds.length})` : baseLabel
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`xw-filter-pill${active ? ' is-active' : ''}`}
                data-xw-scenario-filter={cat.id}
                onClick={() => setCategory(cat.id)}
              >
                {label}
              </button>
            )
          })}
        </div>
        <input
          type="search"
          className="xw-catalog-search"
          data-xw-scenario-search="true"
          value={query}
          placeholder={isZh ? '搜索场景、交付物或推荐插件…' : 'Search templates, deliverables, plugins…'}
          aria-label={isZh ? '搜索场景模板' : 'Search scenario templates'}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      {importOpen && (
        <div className="xw-catalog-import-drawer" data-xw-scenario-import-panel="true">
          <div className="xw-catalog-import-help">
            {isZh
              ? '粘贴单个模板对象或模板数组（必需字段：id、titleZh/titleEn、promptZh/promptEn；可选 coverImageUrl；相同 id 可覆盖内置模板）。'
              : 'Paste a JSON template object or array (required: id, titleZh/titleEn, promptZh/promptEn; optional coverImageUrl).'}
          </div>
          <textarea
            className="xw-catalog-import-textarea"
            data-xw-scenario-import-input="true"
            rows={6}
            value={importDraft}
            placeholder={IMPORT_EXAMPLE_JSON}
            onChange={(event) => setImportDraft(event.target.value)}
          />
          {importError && (
            <div className="xw-catalog-import-error" role="alert" data-xw-scenario-import-error="true">
              {importError}
            </div>
          )}
          <div className="xw-catalog-import-actions">
            <button
              type="button"
              className="xw-scenario-btn-primary"
              data-xw-scenario-import-submit="true"
              onClick={handleImportSubmit}
            >
              {isZh ? '导入并保存' : 'Import & Save'}
            </button>
            <button
              type="button"
              className="xw-chip-btn"
              onClick={() => {
                setImportDraft(IMPORT_EXAMPLE_JSON)
                setImportError(null)
              }}
            >
              {isZh ? '填入示例' : 'Load Example'}
            </button>
            <button
              type="button"
              className="xw-chip-btn"
              onClick={() => {
                setImportOpen(false)
                setImportError(null)
              }}
            >
              {isZh ? '取消' : 'Cancel'}
            </button>
          </div>
        </div>
      )}

      {filteredTemplates.length === 0 ? (
        <div className="xw-catalog-empty" data-xw-scenario-empty="true">
          <span>
            {category === 'pinned'
              ? isZh
                ? '尚未置顶任何场景模板，点击卡片右上角「置顶」即可固定常用模板。'
                : 'No pinned templates yet. Click "Pin" on any card to keep it at the top.'
              : isZh
                ? '没有匹配的场景模板。'
                : 'No matching scenario templates.'}
          </span>
          <button
            type="button"
            className="xw-chip-btn"
            onClick={() => {
              setCategory('all')
              setQuery('')
            }}
          >
            {category === 'pinned' ? (isZh ? '查看全部场景' : 'View All') : (isZh ? '重置筛选' : 'Reset Filters')}
          </button>
        </div>
      ) : (
        <div className="xw-catalog-grid" data-xw-scenario-grid="true">
          {filteredTemplates.map((template) => {
            const title = isZh ? template.titleZh : template.titleEn
            const summary = isZh ? template.summaryZh : template.summaryEn
            const deliverable = isZh ? template.deliverableZh : template.deliverableEn
            const badge = isZh ? template.badgeZh : template.badgeEn
            const isCopied = copiedId === template.id
            const isPinned = pinnedSet.has(template.id)
            const coverBg = resolveScenarioCoverBackground(template)

            return (
              <article
                key={template.id}
                className={`xw-scenario-card xw-scenario-visual-card${isPinned ? ' is-pinned' : ''}${onSelectTemplate ? ' is-interactive' : ''}`}
                data-xw-scenario-card={template.id}
                data-xw-scenario-category={template.category}
                data-xw-scenario-pinned={isPinned ? 'true' : 'false'}
                data-xw-scenario-visual="true"
                tabIndex={onSelectTemplate ? 0 : undefined}
                onClick={() => onSelectTemplate?.(template)}
                onKeyDown={(event) => {
                  if (!onSelectTemplate) return
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onSelectTemplate(template)
                  }
                }}
              >
                <div
                  className="xw-scenario-art-bg"
                  data-xw-scenario-cover={template.id}
                  style={{ backgroundImage: coverBg }}
                  aria-hidden="true"
                />
                <div className="xw-scenario-scrim" aria-hidden="true" />

                <div className="xw-scenario-face">
                  <div className="xw-scenario-card-meta">
                    <span className="xw-scenario-badge">{badge}</span>
                    {template.hasHumanGate && (
                      <span className="xw-scenario-gate-chip" data-xw-scenario-gate="true">
                        {isZh ? '人工审批闸门' : 'Human Gate'}
                      </span>
                    )}
                    <span className="xw-scenario-meta-right">
                      {template.source === 'plugin' && (
                        <span
                          className="xw-scenario-plugin-source-chip"
                          data-xw-scenario-plugin-source={template.ownerPluginId ?? 'plugin'}
                        >
                          {template.ownerPluginId ?? (isZh ? '插件扩展' : 'Plugin')}
                        </span>
                      )}
                      {template.source === 'custom' && (
                        <span className="xw-scenario-custom-wrap">
                          <span className="xw-scenario-custom-chip">{isZh ? '自定义' : 'Custom'}</span>
                          <button
                            type="button"
                            className="xw-scenario-remove-btn"
                            data-xw-scenario-remove={template.id}
                            aria-label={isZh ? `删除自定义模板 ${title}` : `Remove custom template ${title}`}
                            onClick={(event) => {
                              event.stopPropagation()
                              handleRemoveCustom(template.id)
                            }}
                          >
                            ×
                          </button>
                        </span>
                      )}
                      <button
                        type="button"
                        className={`xw-scenario-pin-btn${isPinned ? ' is-pinned' : ''}`}
                        data-xw-scenario-pin={template.id}
                        aria-pressed={isPinned}
                        title={isPinned ? (isZh ? '取消置顶' : 'Unpin') : (isZh ? '置顶到前列' : 'Pin to top')}
                        onClick={(event) => {
                          event.stopPropagation()
                          handleTogglePin(template.id)
                        }}
                      >
                        {isPinned ? (isZh ? '★ 已置顶' : '★ Pinned') : (isZh ? '☆ 置顶' : '☆ Pin')}
                      </button>
                    </span>
                  </div>

                  <div className="xw-scenario-resting-footer">
                    <h4 className="xw-scenario-title">{title}</h4>
                    <div className="xw-scenario-resting-caption">
                      {isZh
                        ? `${template.roles.length} 角色协同 · 悬停预览 / 点击进入详情`
                        : `${template.roles.length} roles · Hover preview / Click for details`}
                    </div>
                  </div>
                </div>

                <div className="xw-scenario-hover-sheet" data-xw-scenario-hover-detail={template.id}>
                  <div className="xw-scenario-hover-title">{title}</div>
                  <p className="xw-scenario-summary">{summary}</p>

                  {template.roles.length > 0 && (
                    <div className="xw-scenario-roles" data-xw-scenario-roles={template.id}>
                      {template.roles.map((role, index) => (
                        <span key={role.id} className="xw-scenario-role-item">
                          {index > 0 && <span className="xw-scenario-role-arrow" aria-hidden="true">→</span>}
                          <span className="xw-scenario-role-chip">{isZh ? role.labelZh : role.labelEn}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="xw-scenario-deliverable" data-xw-scenario-deliverable={template.id}>
                    <strong>{isZh ? '交付物：' : 'Deliverable: '}</strong>
                    <span>{deliverable}</span>
                  </div>

                  {template.recommendedPlugins.length > 0 && (
                    <div className="xw-scenario-plugins" data-xw-scenario-plugins={template.id}>
                      {template.recommendedPlugins.map((plugin) => (
                        <span
                          key={plugin.id}
                          className={`xw-scenario-plugin-chip${plugin.required ? ' is-required' : ''}`}
                        >
                          {plugin.label}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="xw-scenario-actions">
                    {onSelectTemplate && (
                      <button
                        type="button"
                        className="xw-frosted-btn"
                        data-xw-scenario-open={template.id}
                        onClick={(event) => {
                          event.stopPropagation()
                          onSelectTemplate(template)
                        }}
                      >
                        {isZh ? '查看详情' : 'Details'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="xw-scenario-btn-primary"
                      data-xw-scenario-launch={template.id}
                      onClick={(event) => {
                        event.stopPropagation()
                        onLaunchTemplate?.(template)
                      }}
                    >
                      {isZh ? '一键启动团队' : 'Launch Team'}
                    </button>
                    <button
                      type="button"
                      className="xw-frosted-btn"
                      data-xw-scenario-copy={template.id}
                      onClick={(event) => {
                        event.stopPropagation()
                        void handleCopy(template)
                      }}
                    >
                      {isCopied ? (isZh ? '已复制' : 'Copied') : (isZh ? '复制提示词' : 'Copy Prompt')}
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {extraSlotCards && (
        <div className="xw-catalog-slot-grid" data-xw-scenario-slot-cards="true">
          {extraSlotCards}
        </div>
      )}
    </section>
  )
}
