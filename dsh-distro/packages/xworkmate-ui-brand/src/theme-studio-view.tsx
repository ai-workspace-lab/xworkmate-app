/**
 * Visual-first 3-family Theme Style Catalog & General Settings Quick Row
 * rendered inside DSH Settings via `settings.section` and `settings.general.item`.
 */
import { useEffect, useState, useSyncExternalStore, type ReactElement } from 'react'
import {
  CURATED_THEME_STYLE_TEMPLATES,
  THEME_STYLE_FAMILIES,
  detectHostPlatform,
  filterThemeStyleTemplates,
  mergeThemeStyleTemplates,
  parseCustomThemeStyleTemplates,
  readCustomThemeStyleTemplates,
  resolveAutoThemeTemplateId,
  resolveEffectiveThemeTemplate,
  writeActiveThemeStyleId,
  writeCustomThemeStyleTemplates,
  type HostPlatformKind,
  type ThemeStyleFilterFamily,
  type ThemeStyleRegistry,
  type ThemeStyleTemplate,
} from './theme-templates.js'

const THEME_IMPORT_EXAMPLE = `{
  "id": "nordic-slate",
  "family": "minimal",
  "titleZh": "北欧石板蓝 · Nordic Slate",
  "summaryZh": "低饱和石板蓝工作台配色",
  "accentColor": "#2563EB",
  "highlightsZh": ["低蓝光舒适", "自定义扩展"]
}`

const PLATFORM_LABELS: Readonly<Record<HostPlatformKind, { readonly zh: string; readonly en: string }>> = {
  macos: { zh: 'macOS', en: 'macOS' },
  windows: { zh: 'Windows', en: 'Windows' },
  ios: { zh: 'iOS', en: 'iOS' },
  android: { zh: 'Android', en: 'Android' },
  linux: { zh: 'Google Web', en: 'Google Web' },
}

export interface ThemeStyleCatalogSectionProps {
  readonly locale?: 'zh' | 'en'
  readonly registry?: ThemeStyleRegistry
  readonly curatedTemplates?: readonly ThemeStyleTemplate[]
  readonly initialCustomTemplates?: readonly ThemeStyleTemplate[]
  readonly initialActiveStyleId?: string
  readonly hostPlatform?: HostPlatformKind
  readonly onSelectStyle?: (styleId: string) => void
  readonly storage?: Pick<Storage, 'getItem' | 'setItem'> | null
}

export function ThemeStyleCatalogSection({
  locale = 'zh',
  registry,
  curatedTemplates = CURATED_THEME_STYLE_TEMPLATES,
  initialCustomTemplates,
  initialActiveStyleId,
  hostPlatform = detectHostPlatform(),
  onSelectStyle,
  storage,
}: ThemeStyleCatalogSectionProps): ReactElement {
  const isZh = locale === 'zh'
  const [family, setFamily] = useState<ThemeStyleFilterFamily>('all')
  const [query, setQuery] = useState('')
  const [customTemplates, setCustomTemplates] = useState<readonly ThemeStyleTemplate[]>(
    () => initialCustomTemplates ?? [],
  )
  const [localActiveId, setLocalActiveId] = useState<string>(() => initialActiveStyleId ?? 'minimal-work')
  const [importOpen, setImportOpen] = useState(false)
  const [importDraft, setImportDraft] = useState('')
  const [importError, setImportError] = useState<string | null>(null)

  const registrySnapshot = useSyncExternalStore(
    (listener) => (registry ? registry.subscribe(listener) : () => undefined),
    () => (registry ? registry.getSnapshot() : null),
    () => (registry ? registry.getSnapshot() : null),
  )

  useEffect(() => {
    if (initialCustomTemplates !== undefined) return
    const loaded = readCustomThemeStyleTemplates(storage)
    if (loaded.length > 0) {
      setCustomTemplates(loaded)
    }
  }, [initialCustomTemplates, storage])

  const baseTemplates = registrySnapshot ? registrySnapshot.templates : curatedTemplates
  const allTemplates = mergeThemeStyleTemplates(baseTemplates, customTemplates)
  const activeStyleId = registrySnapshot?.activeId ?? localActiveId
  const resolvedHost = registrySnapshot?.hostPlatform ?? hostPlatform
  const resolvedActive = resolveEffectiveThemeTemplate(activeStyleId, allTemplates, resolvedHost)
  const filteredTemplates = filterThemeStyleTemplates(allTemplates, { family, query })

  const handleSelectStyle = (styleId: string): void => {
    registry?.setActiveStyleId(styleId)
    setLocalActiveId(styleId)
    writeActiveThemeStyleId(styleId, storage)
    onSelectStyle?.(styleId)
  }

  const handleImportSubmit = (): void => {
    const parsed = parseCustomThemeStyleTemplates(importDraft)
    if (!parsed.ok) {
      setImportError(parsed.error)
      return
    }
    const nextMap = new Map<string, ThemeStyleTemplate>()
    for (const item of customTemplates) {
      nextMap.set(item.id, item)
    }
    for (const item of parsed.templates) {
      nextMap.set(item.id, item)
    }
    const nextCustom = Array.from(nextMap.values())
    setCustomTemplates(nextCustom)
    writeCustomThemeStyleTemplates(nextCustom, storage)
    setImportError(null)
    setImportDraft('')
    setImportOpen(false)
  }

  const handleRemoveCustom = (templateId: string): void => {
    const nextCustom = customTemplates.filter((item) => item.id !== templateId)
    setCustomTemplates(nextCustom)
    writeCustomThemeStyleTemplates(nextCustom, storage)
    if (activeStyleId === templateId) {
      handleSelectStyle('minimal-work')
    }
  }

  const autoTargetId = resolveAutoThemeTemplateId(resolvedHost)
  const autoTargetTemplate = allTemplates.find((item) => item.id === autoTargetId)
  const currentTitle = isZh ? resolvedActive.selected.titleZh : resolvedActive.selected.titleEn

  return (
    <section className="xw-theme-studio" data-xw-theme-catalog="true">
      <div className="xw-theme-studio-header">
        <div>
          <div className="xw-theme-studio-title-row">
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>
              {isZh ? '主题风格模板 · Theme Styles' : 'Theme Style Templates'}
            </h3>
            <span className="xw-theme-studio-pill">
              {isZh
                ? `${allTemplates.length} 套模板 · 当前：${currentTitle}`
                : `${allTemplates.length} themes · Active: ${currentTitle}`}
            </span>
          </div>
          <p className="xw-theme-studio-subtitle">
            {isZh
              ? '覆盖简约/工作、CodeX 风格与全平台系统视觉（Google / Windows / macOS / iOS 玻璃 / Android / Auto 自适应），悬浮卡片预览细节，点击即刻应用。'
              : 'Curated Minimal/Work, CodeX, and platform-native styles (Google, Windows, macOS, iOS Glass, Android, Auto). Hover to inspect, click to apply.'}
          </p>
        </div>
        <button
          type="button"
          className="xw-theme-action-btn"
          data-xw-theme-import-toggle="true"
          onClick={() => {
            setImportOpen((open) => !open)
            setImportError(null)
          }}
        >
          {isZh ? '+ 导入 JSON 主题' : '+ Import JSON Theme'}
        </button>
      </div>

      <div className="xw-theme-toolbar">
        <div className="xw-theme-filters" role="tablist" aria-label={isZh ? '主题风格分类' : 'Theme Families'}>
          {THEME_STYLE_FAMILIES.map((item) => {
            const active = family === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`xw-theme-filter-pill${active ? ' is-active' : ''}`}
                data-xw-theme-family-filter={item.id}
                onClick={() => setFamily(item.id)}
              >
                {isZh ? item.labelZh : item.labelEn}
              </button>
            )
          })}
        </div>
        <input
          type="search"
          className="xw-theme-search"
          data-xw-theme-search="true"
          value={query}
          placeholder={isZh ? '搜索主题名称或系统平台…' : 'Search theme or platform…'}
          aria-label={isZh ? '搜索主题模板' : 'Search theme templates'}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      {importOpen && (
        <div className="xw-theme-import-drawer" data-xw-theme-import-panel="true">
          <div className="xw-theme-import-help">
            {isZh
              ? '粘贴 JSON 主题定义（必需：id、titleZh/titleEn；可选 accentColor、lightTokens、darkTokens、coverImageUrl）。'
              : 'Paste JSON theme object/array (required: id, titleZh/titleEn; optional accentColor, tokens, coverImageUrl).'}
          </div>
          <textarea
            className="xw-theme-import-textarea"
            rows={5}
            value={importDraft}
            placeholder={THEME_IMPORT_EXAMPLE}
            onChange={(event) => setImportDraft(event.target.value)}
          />
          {importError && (
            <div className="xw-theme-import-error" role="alert">
              {importError}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="xw-theme-apply-btn" onClick={handleImportSubmit}>
              {isZh ? '导入并保存' : 'Import & Save'}
            </button>
            <button
              type="button"
              className="xw-theme-action-btn"
              onClick={() => {
                setImportDraft(THEME_IMPORT_EXAMPLE)
                setImportError(null)
              }}
            >
              {isZh ? '填入示例' : 'Load Example'}
            </button>
            <button type="button" className="xw-theme-action-btn" onClick={() => setImportOpen(false)}>
              {isZh ? '取消' : 'Cancel'}
            </button>
          </div>
        </div>
      )}

      <div className="xw-theme-grid" data-xw-theme-grid="true">
        {filteredTemplates.map((template) => {
          const isSelected = activeStyleId === template.id
          const title = isZh ? template.titleZh : template.titleEn
          const summary = isZh ? template.summaryZh : template.summaryEn
          const badge = isZh ? template.badgeZh : template.badgeEn
          const highlights = isZh ? template.highlightsZh : template.highlightsEn
          const autoHint =
            template.isAuto && autoTargetTemplate
              ? isZh
                ? `自动匹配 ${PLATFORM_LABELS[resolvedHost].zh} → ${autoTargetTemplate.badgeZh}`
                : `Auto ${PLATFORM_LABELS[resolvedHost].en} → ${autoTargetTemplate.badgeEn}`
              : null

          return (
            <article
              key={template.id}
              className={`xw-theme-card${isSelected ? ' is-active' : ''}`}
              data-xw-theme-card={template.id}
              data-xw-theme-family={template.family}
              data-xw-theme-active={isSelected ? 'true' : 'false'}
              tabIndex={0}
              onClick={() => handleSelectStyle(template.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  handleSelectStyle(template.id)
                }
              }}
            >
              <div
                className="xw-theme-art-bg"
                style={{ backgroundImage: `url("${template.coverImageUrl}")` }}
                aria-hidden="true"
              />
              <div className="xw-theme-scrim" aria-hidden="true" />

              <div className="xw-theme-card-face">
                <div className="xw-theme-card-meta">
                  <span className="xw-theme-badge">{badge}</span>
                  {autoHint && <span className="xw-theme-auto-chip">{autoHint}</span>}
                  {isSelected && (
                    <span className="xw-theme-active-chip">
                      {isZh ? '✓ 当前使用' : '✓ Active'}
                    </span>
                  )}
                  {template.source === 'custom' && (
                    <button
                      type="button"
                      className="xw-theme-remove-btn"
                      aria-label={isZh ? `删除自定义主题 ${title}` : `Remove custom theme ${title}`}
                      onClick={(event) => {
                        event.stopPropagation()
                        handleRemoveCustom(template.id)
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>

                <div className="xw-theme-resting-footer">
                  <h4 className="xw-theme-card-title">{title}</h4>
                  <div className="xw-theme-swatches" aria-hidden="true">
                    <span style={{ background: template.lightTokens['--xw-sidebar-bg'] }} />
                    <span style={{ background: template.lightTokens['--xw-surface-primary'] }} />
                    <span style={{ background: template.lightTokens['--xw-accent-primary'] }} />
                  </div>
                </div>
              </div>

              <div className="xw-theme-hover-sheet" data-xw-theme-hover={template.id}>
                <div className="xw-theme-hover-title">{title}</div>
                <p className="xw-theme-hover-summary">{summary}</p>
                {highlights.length > 0 && (
                  <div className="xw-theme-highlights">
                    {highlights.map((item) => (
                      <span key={item} className="xw-theme-highlight-chip">
                        {item}
                      </span>
                    ))}
                  </div>
                )}
                <div className="xw-theme-card-actions">
                  <button
                    type="button"
                    className="xw-theme-apply-btn"
                    data-xw-theme-apply={template.id}
                    onClick={(event) => {
                      event.stopPropagation()
                      handleSelectStyle(template.id)
                    }}
                  >
                    {isSelected ? (isZh ? '✓ 已应用' : '✓ Applied') : (isZh ? '立即应用' : 'Apply Theme')}
                  </button>
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}

export interface ThemeStyleQuickRowProps {
  readonly locale?: 'zh' | 'en'
  readonly registry?: ThemeStyleRegistry
  readonly templates?: readonly ThemeStyleTemplate[]
  readonly activeStyleId?: string
  readonly onSelectStyle?: (styleId: string) => void
  readonly storage?: Pick<Storage, 'getItem' | 'setItem'> | null
}

export function ThemeStyleQuickRow({
  locale = 'zh',
  registry,
  templates = CURATED_THEME_STYLE_TEMPLATES,
  activeStyleId: controlledActiveId,
  onSelectStyle,
  storage,
}: ThemeStyleQuickRowProps): ReactElement {
  const isZh = locale === 'zh'
  const [localActiveId, setLocalActiveId] = useState(controlledActiveId ?? 'minimal-work')

  const registrySnapshot = useSyncExternalStore(
    (listener) => (registry ? registry.subscribe(listener) : () => undefined),
    () => (registry ? registry.getSnapshot() : null),
    () => (registry ? registry.getSnapshot() : null),
  )

  const list = registrySnapshot?.templates ?? templates
  const activeId = registrySnapshot?.activeId ?? controlledActiveId ?? localActiveId

  const handleSelect = (styleId: string): void => {
    registry?.setActiveStyleId(styleId)
    setLocalActiveId(styleId)
    writeActiveThemeStyleId(styleId, storage)
    onSelectStyle?.(styleId)
  }

  return (
    <div className="xw-theme-quick-row" data-xw-theme-quick-row="true">
      <div className="xw-theme-quick-head">
        <strong>{isZh ? '界面主题风格模板' : 'Interface Theme Style'}</strong>
        <span>
          {isZh
            ? '支持简约工作、CodeX 与各操作系统原生风格'
            : 'Minimal Work, CodeX, OS-native & Auto Adaptive'}
        </span>
      </div>
      <div className="xw-theme-quick-pills">
        {list.map((tpl) => {
          const active = activeId === tpl.id
          return (
            <button
              key={tpl.id}
              type="button"
              className={`xw-theme-filter-pill${active ? ' is-active' : ''}`}
              data-xw-theme-quick={tpl.id}
              aria-pressed={active}
              onClick={() => handleSelect(tpl.id)}
            >
              {isZh ? tpl.badgeZh : tpl.badgeEn}
            </button>
          )
        })}
      </div>
    </div>
  )
}
