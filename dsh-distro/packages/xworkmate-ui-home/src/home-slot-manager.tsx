/**
 * Attached Scenario Status Bar & Collapsible Home 4-Slot Manager Drawer:
 * Keeps Home resting view strictly as a 2x2 grid while offering on-demand
 * customize / replace / import / export / memory-synthesis controls.
 */
import { useState, type ReactElement } from 'react'
import {
  AGENT_TEAM_SCENARIO_CATEGORIES,
  buildMemorySynthesisPrompt,
  notifyScenarioStateChanged,
  readCustomScenarioTemplates,
  synthesizeScenarioTemplateFromMemory,
  writeCustomScenarioTemplates,
  type AgentTeamScenarioCategory,
  type AgentTeamScenarioTemplate,
  type AttachedScenarioRecord,
} from '@ai-workspace-lab/xworkmate-ui-layout'
import {
  getDefaultHomeSlots,
  parseHomeSlotsImport,
  replaceHomeSlotWithBuiltin,
  replaceHomeSlotWithScenario,
  resetHomeSlots,
  serializeHomeSlotsForExport,
  updateHomeSlot,
  writeHomeSlots,
  type HomeSlotCard,
} from './home-slots-store.js'
import type { StarterCardId } from './home-hero.js'

export type HomeManagerTab = 'slots' | 'import-export' | 'memory'

export interface AttachedScenarioBarProps {
  readonly attached: AttachedScenarioRecord
  readonly locale?: 'zh' | 'en'
  readonly onReinsert?: () => void
  readonly onDetach?: () => void
}

export function AttachedScenarioBar({
  attached,
  locale = 'zh',
  onReinsert,
  onDetach,
}: AttachedScenarioBarProps): ReactElement {
  const isZh = locale === 'zh'
  const title = isZh ? attached.titleZh : attached.titleEn
  const badge = isZh ? attached.badgeZh : attached.badgeEn

  return (
    <div className="xw-attached-scenario-bar" data-xw-attached-scenario={attached.id}>
      <div className="xw-attached-scenario-info">
        <span className="xw-attached-scenario-dot" aria-hidden="true" />
        <span className="xw-attached-scenario-label">
          {isZh ? `已附加场景：${title}` : `Attached Scenario: ${title}`}
        </span>
        <span className="xw-starter-card-badge">{badge}</span>
      </div>
      <div className="xw-attached-scenario-actions">
        {onReinsert && (
          <button
            type="button"
            className="xw-home-mini-btn"
            data-xw-attached-reinsert="true"
            onClick={onReinsert}
          >
            {isZh ? '重新填入' : 'Re-insert'}
          </button>
        )}
        {onDetach && (
          <button
            type="button"
            className="xw-home-mini-btn"
            data-xw-attached-detach="true"
            onClick={onDetach}
          >
            {isZh ? '解除' : 'Detach'}
          </button>
        )}
      </div>
    </div>
  )
}

export interface HomeSlotManagerDrawerProps {
  readonly activeTab: HomeManagerTab
  readonly locale?: 'zh' | 'en'
  readonly slots: readonly HomeSlotCard[]
  readonly catalogTemplates: readonly AgentTeamScenarioTemplate[]
  readonly onTabChange: (tab: HomeManagerTab) => void
  readonly onSlotsChange: (next: readonly HomeSlotCard[]) => void
  readonly onAttachScenarioTemplate?: (template: AgentTeamScenarioTemplate) => void
  readonly onSynthesizeViaAgent?: (prompt: string) => void
  readonly onClose: () => void
  readonly storage?: (Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>) | null
}

async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    return false
  }
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function HomeSlotManagerDrawer({
  activeTab,
  locale = 'zh',
  slots,
  catalogTemplates,
  onTabChange,
  onSlotsChange,
  onAttachScenarioTemplate,
  onSynthesizeViaAgent,
  onClose,
  storage,
}: HomeSlotManagerDrawerProps): ReactElement {
  const isZh = locale === 'zh'
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editBadge, setEditBadge] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [editPrompt, setEditPrompt] = useState('')

  const [importDraft, setImportDraft] = useState('')
  const [importSlotIndex, setImportSlotIndex] = useState(3)
  const [importError, setImportError] = useState<string | null>(null)
  const [exportStatus, setExportStatus] = useState(false)

  const [memTitle, setMemTitle] = useState('')
  const [memCategory, setMemCategory] = useState<'auto' | AgentTeamScenarioCategory>('auto')
  const [memText, setMemText] = useState('')
  const [memSlotTarget, setMemSlotTarget] = useState<number>(3)
  const [memAutoAttach, setMemAutoAttach] = useState(true)
  const [memError, setMemError] = useState<string | null>(null)

  const builtinOptions = getDefaultHomeSlots()

  const startEdit = (idx: number): void => {
    const card = slots[idx]
    if (!card) return
    setEditingIndex(idx)
    setEditTitle(isZh ? card.titleZh : card.titleEn)
    setEditBadge(card.badge)
    setEditDesc(isZh ? card.descriptionZh : card.descriptionEn)
    setEditPrompt(
      (isZh ? card.promptZh : card.promptEn) ||
        `${isZh ? card.titleZh : card.titleEn}：${isZh ? card.descriptionZh : card.descriptionEn}`,
    )
  }

  const saveEdit = (): void => {
    if (editingIndex === null) return
    const next = updateHomeSlot(slots, editingIndex, {
      ...(isZh ? { titleZh: editTitle, descriptionZh: editDesc } : { titleEn: editTitle, descriptionEn: editDesc }),
      badge: editBadge,
      ...(isZh ? { promptZh: editPrompt } : { promptEn: editPrompt }),
    })
    writeHomeSlots(next, storage)
    onSlotsChange(next)
    setEditingIndex(null)
  }

  const handleSelectReplacement = (slotIdx: number, value: string): void => {
    if (value.startsWith('builtin:')) {
      const builtinId = value.slice('builtin:'.length) as StarterCardId
      const next = replaceHomeSlotWithBuiltin(slots, slotIdx, builtinId)
      writeHomeSlots(next, storage)
      onSlotsChange(next)
      return
    }
    if (value.startsWith('scenario:')) {
      const scenarioId = value.slice('scenario:'.length)
      const tpl = catalogTemplates.find((item) => item.id === scenarioId)
      if (!tpl) return
      const next = replaceHomeSlotWithScenario(slots, slotIdx, tpl, locale)
      writeHomeSlots(next, storage)
      onSlotsChange(next)
    }
  }

  const handleReset = (): void => {
    const next = resetHomeSlots(storage)
    onSlotsChange(next)
    setEditingIndex(null)
  }

  const handleExport = async (): Promise<void> => {
    const jsonText = serializeHomeSlotsForExport(slots)
    await copyTextSafe(jsonText)
    if (typeof document !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
      try {
        const blob = new Blob([jsonText], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = 'xworkmate-home-scenarios.json'
        a.click()
        URL.revokeObjectURL(url)
      } catch {
        // Ignore download failures in minimal hosts/tests.
      }
    }
    setExportStatus(true)
    if (typeof window !== 'undefined') {
      window.setTimeout(() => setExportStatus(false), 1800)
    }
  }

  const handleImport = (): void => {
    const parsed = parseHomeSlotsImport(importDraft, slots, importSlotIndex)
    if (!parsed.ok) {
      setImportError(parsed.error)
      return
    }
    writeHomeSlots(parsed.slots, storage)
    onSlotsChange(parsed.slots)
    setImportError(null)
    setImportDraft('')
    onTabChange('slots')
  }

  const handleSynthesizeLocal = (): void => {
    try {
      const tpl = synthesizeScenarioTemplateFromMemory({
        memoryText: memText,
        ...(memTitle.trim() ? { title: memTitle.trim() } : {}),
        ...(memCategory !== 'auto' ? { category: memCategory } : {}),
        locale,
      })
      const existingCustom = readCustomScenarioTemplates(storage)
      const nextMap = new Map<string, AgentTeamScenarioTemplate>()
      for (const item of existingCustom) nextMap.set(item.id, item)
      nextMap.set(tpl.id, tpl)
      writeCustomScenarioTemplates(Array.from(nextMap.values()), storage)
      notifyScenarioStateChanged('catalog')

      if (memSlotTarget >= 0 && memSlotTarget < 4) {
        const nextSlots = replaceHomeSlotWithScenario(slots, memSlotTarget, tpl, locale)
        writeHomeSlots(nextSlots, storage)
        onSlotsChange(nextSlots)
      }

      if (memAutoAttach) {
        onAttachScenarioTemplate?.(tpl)
      }

      setMemError(null)
      setMemTitle('')
      setMemText('')
      onClose()
    } catch (error) {
      setMemError(error instanceof Error ? error.message : String(error))
    }
  }

  return (
    <div className="xw-home-manager" data-xw-home-manager="true">
      <div className="xw-home-manager-header">
        <div className="xw-home-manager-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'slots'}
            className={`xw-home-tab-btn${activeTab === 'slots' ? ' is-active' : ''}`}
            data-xw-home-tab="slots"
            onClick={() => onTabChange('slots')}
          >
            {isZh ? '替换 / 自定义 4 个槽位' : 'Customize 4 Slots'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'memory'}
            className={`xw-home-tab-btn${activeTab === 'memory' ? ' is-active' : ''}`}
            data-xw-home-tab="memory"
            onClick={() => onTabChange('memory')}
          >
            {isZh ? '从历史记忆总结模板' : 'From Memory'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'import-export'}
            className={`xw-home-tab-btn${activeTab === 'import-export' ? ' is-active' : ''}`}
            data-xw-home-tab="import-export"
            onClick={() => onTabChange('import-export')}
          >
            {isZh ? '导入 / 导出' : 'Import / Export'}
          </button>
        </div>
        <button type="button" className="xw-home-mini-btn" data-xw-home-manager-close="true" onClick={onClose}>
          {isZh ? '收起' : 'Close'}
        </button>
      </div>

      {activeTab === 'slots' && (
        <div className="xw-home-slots-body">
          {slots.map((slot, index) => {
            const currentValue =
              slot.kind === 'builtin' && slot.builtinCardId
                ? `builtin:${slot.builtinCardId}`
                : slot.scenarioId
                  ? `scenario:${slot.scenarioId}`
                  : '__custom__'

            return (
              <div key={`${slot.id}-${index}`} className="xw-home-slot-row" data-xw-home-slot-row={index}>
                <div className="xw-home-slot-meta">
                  <span className="xw-home-slot-index">{`#${index + 1}`}</span>
                  <span className="xw-home-slot-name">{isZh ? slot.titleZh : slot.titleEn}</span>
                  <span className="xw-starter-card-badge">{slot.badge}</span>
                </div>
                <div className="xw-home-slot-controls">
                  <select
                    className="xw-home-select"
                    data-xw-home-slot-select={index}
                    value={currentValue}
                    aria-label={isZh ? `替换第 ${index + 1} 个首页卡片` : `Replace slot ${index + 1}`}
                    onChange={(event) => handleSelectReplacement(index, event.target.value)}
                  >
                    {currentValue === '__custom__' && (
                      <option value="__custom__">{isZh ? '当前自定义项' : 'Current custom card'}</option>
                    )}
                    <optgroup label={isZh ? '内置快捷入口' : 'Built-in Starters'}>
                      {builtinOptions.map((opt) => (
                        <option key={opt.id} value={`builtin:${opt.builtinCardId}`}>
                          {isZh ? opt.titleZh : opt.titleEn}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label={isZh ? 'AgentTeams 场景目录' : 'AgentTeams Catalog'}>
                      {catalogTemplates.map((tpl) => (
                        <option key={tpl.id} value={`scenario:${tpl.id}`}>
                          {`${isZh ? tpl.titleZh : tpl.titleEn} (${tpl.source === 'custom' ? (isZh ? '自定义' : 'Custom') : (isZh ? tpl.badgeZh : tpl.badgeEn)})`}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                  <button
                    type="button"
                    className="xw-home-mini-btn"
                    data-xw-home-slot-edit={index}
                    onClick={() => startEdit(index)}
                  >
                    {isZh ? '编辑' : 'Edit'}
                  </button>
                </div>

                {editingIndex === index && (
                  <div className="xw-home-edit-box" data-xw-home-edit-box={index}>
                    <div className="xw-home-edit-row">
                      <input
                        type="text"
                        className="xw-home-input"
                        data-xw-home-edit-title="true"
                        value={editTitle}
                        placeholder={isZh ? '卡片标题' : 'Card title'}
                        onChange={(e) => setEditTitle(e.target.value)}
                      />
                      <input
                        type="text"
                        className="xw-home-input"
                        data-xw-home-edit-badge="true"
                        value={editBadge}
                        placeholder={isZh ? '右上角徽章' : 'Badge'}
                        onChange={(e) => setEditBadge(e.target.value)}
                      />
                    </div>
                    <input
                      type="text"
                      className="xw-home-input"
                      data-xw-home-edit-desc="true"
                      value={editDesc}
                      placeholder={isZh ? '卡片简介' : 'Description'}
                      onChange={(e) => setEditDesc(e.target.value)}
                    />
                    <textarea
                      rows={3}
                      className="xw-home-textarea"
                      data-xw-home-edit-prompt="true"
                      value={editPrompt}
                      placeholder={isZh ? '点击后自动附加到任务会话的提示词' : 'Prompt attached to task session on click'}
                      onChange={(e) => setEditPrompt(e.target.value)}
                    />
                    <div className="xw-home-actions-row">
                      <button
                        type="button"
                        className="xw-home-primary-btn"
                        data-xw-home-edit-save="true"
                        onClick={saveEdit}
                      >
                        {isZh ? '保存自定义' : 'Save'}
                      </button>
                      <button type="button" className="xw-home-mini-btn" onClick={() => setEditingIndex(null)}>
                        {isZh ? '取消' : 'Cancel'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}

          <div className="xw-home-actions-row">
            <button type="button" className="xw-home-mini-btn" data-xw-home-reset="true" onClick={handleReset}>
              {isZh ? '恢复默认 4 项' : 'Reset Defaults'}
            </button>
          </div>
        </div>
      )}

      {activeTab === 'memory' && (
        <div className="xw-home-section-col" data-xw-home-memory-panel="true">
          <div className="xw-home-help">
            {isZh
              ? '结合过往会话或 /deja 记忆摘录，直接总结生成可复用的新场景模板，并可同步替换首页槽位与附加到当前任务会话。'
              : 'Synthesize a reusable scenario template from historical session notes or /deja memory and place it onto Home or attach to the session.'}
          </div>
          <div className="xw-home-edit-row">
            <input
              type="text"
              className="xw-home-input"
              data-xw-home-mem-title="true"
              value={memTitle}
              placeholder={isZh ? '新场景名称（可选）' : 'Scenario title (optional)'}
              onChange={(e) => setMemTitle(e.target.value)}
            />
            <select
              className="xw-home-select"
              value={memCategory}
              onChange={(e) => setMemCategory(e.target.value as 'auto' | AgentTeamScenarioCategory)}
            >
              <option value="auto">{isZh ? '自动识别分类' : 'Auto category'}</option>
              {AGENT_TEAM_SCENARIO_CATEGORIES.filter(
                (c): c is { id: AgentTeamScenarioCategory; labelZh: string; labelEn: string } =>
                  c.id !== 'all' && c.id !== 'pinned',
              ).map((c) => (
                <option key={c.id} value={c.id}>
                  {isZh ? c.labelZh : c.labelEn}
                </option>
              ))}
            </select>
            <select
              className="xw-home-select"
              data-xw-home-mem-slot="true"
              value={memSlotTarget}
              onChange={(e) => setMemSlotTarget(Number(e.target.value))}
            >
              <option value={0}>{isZh ? '替换首页第 1 格' : 'Replace Home Slot #1'}</option>
              <option value={1}>{isZh ? '替换首页第 2 格' : 'Replace Home Slot #2'}</option>
              <option value={2}>{isZh ? '替换首页第 3 格' : 'Replace Home Slot #3'}</option>
              <option value={3}>{isZh ? '替换首页第 4 格' : 'Replace Home Slot #4'}</option>
              <option value={-1}>{isZh ? '仅存入目录库' : 'Save to Catalog Only'}</option>
            </select>
          </div>
          <textarea
            rows={4}
            className="xw-home-textarea"
            data-xw-home-mem-input="true"
            value={memText}
            placeholder={
              isZh
                ? '粘贴历史会话关键步骤/排障记录…\n例如：1. 先通过 /deja 回查上次网关超时原因 2. 校验配置并跑通回归 3. 人工确认后再发布'
                : 'Paste historical session steps or /deja memory notes...'
            }
            onChange={(e) => setMemText(e.target.value)}
          />
          <label className="xw-home-checkbox-label">
            <input
              type="checkbox"
              checked={memAutoAttach}
              onChange={(e) => setMemAutoAttach(e.target.checked)}
            />
            <span>{isZh ? '生成后立即附加到任务会话' : 'Attach to task session immediately'}</span>
          </label>
          {memError && (
            <div className="xw-home-error" role="alert">
              {memError}
            </div>
          )}
          <div className="xw-home-actions-row">
            <button
              type="button"
              className="xw-home-primary-btn"
              data-xw-home-mem-submit="true"
              onClick={handleSynthesizeLocal}
            >
              {isZh ? '生成新模板并应用' : 'Synthesize & Apply'}
            </button>
            {onSynthesizeViaAgent && (
              <button
                type="button"
                className="xw-home-mini-btn"
                data-xw-home-mem-deja="true"
                onClick={() => {
                  onSynthesizeViaAgent(
                    buildMemorySynthesisPrompt({
                      topic: memTitle,
                      memorySnippet: memText,
                      locale,
                    }),
                  )
                  onClose()
                }}
              >
                {isZh ? '发起 /deja 会话总结' : 'Summarize via /deja'}
              </button>
            )}
          </div>
        </div>
      )}

      {activeTab === 'import-export' && (
        <div className="xw-home-section-col" data-xw-home-import-export-panel="true">
          <div className="xw-home-actions-row">
            <button
              type="button"
              className="xw-home-mini-btn"
              data-xw-home-export="true"
              onClick={() => {
                void handleExport()
              }}
            >
              {exportStatus
                ? (isZh ? '已导出并复制到剪贴板' : 'Exported & Copied')
                : (isZh ? '导出当前首页 4 场景 JSON' : 'Export 4 Home Scenarios JSON')}
            </button>
            <select
              className="xw-home-select"
              value={importSlotIndex}
              onChange={(e) => setImportSlotIndex(Number(e.target.value))}
            >
              <option value={0}>{isZh ? '单条模板导入到第 1 格' : 'Single template -> Slot #1'}</option>
              <option value={1}>{isZh ? '单条模板导入到第 2 格' : 'Single template -> Slot #2'}</option>
              <option value={2}>{isZh ? '单条模板导入到第 3 格' : 'Single template -> Slot #3'}</option>
              <option value={3}>{isZh ? '单条模板导入到第 4 格' : 'Single template -> Slot #4'}</option>
            </select>
          </div>
          <textarea
            rows={5}
            className="xw-home-textarea"
            data-xw-home-import-input="true"
            value={importDraft}
            placeholder={
              isZh
                ? '粘贴 { "version": 1, "slots": [...] } 或单个/多个 AgentTeams 场景模板 JSON…'
                : 'Paste { "version": 1, "slots": [...] } or AgentTeams scenario template JSON...'
            }
            onChange={(e) => setImportDraft(e.target.value)}
          />
          {importError && (
            <div className="xw-home-error" role="alert" data-xw-home-import-error="true">
              {importError}
            </div>
          )}
          <div className="xw-home-actions-row">
            <button
              type="button"
              className="xw-home-primary-btn"
              data-xw-home-import-submit="true"
              onClick={handleImport}
            >
              {isZh ? '导入并覆盖生效' : 'Import & Apply'}
            </button>
            <button
              type="button"
              className="xw-home-mini-btn"
              onClick={() => {
                setImportDraft(serializeHomeSlotsForExport(slots))
                setImportError(null)
              }}
            >
              {isZh ? '填入当前配置 JSON' : 'Load Current JSON'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
