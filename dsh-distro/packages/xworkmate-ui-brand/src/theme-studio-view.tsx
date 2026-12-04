/**
 * 3-Family Theme Style Templates UI mounted inside
 * DSH Settings -> General (`settings.general.item`, `id: 'xworkmate-appearance-themes', order: 10.5`)
 * directly below upstream Appearance (`浅色 / 深色 / 跟随系统`).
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
  readonly embedded?: boolean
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
  embedded = false,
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
  const RootTag = embedded ? 'section' : 'div'

  return (
    <RootTag
      className={embedded ? 'xw-appearance-themes' : 'xw-theme-studio'}
      {...(embedded ? { 'data-xw-appearance-themes': 'true' } : {})}
      data-xw-theme-catalog="true"
    >
      <div className="xw-theme-gallery-head">
        <div className="xw-theme-gallery-title-group">
          <span className="xw-theme-section-label">
            {isZh ? '主题风格模板' : 'Theme Style Templates'}
          </span>
          <span className="xw-theme-studio-pill">
            {isZh ? `${allTemplates.length} 套 · ${currentTitle}` : `${allTemplates.length} presets · ${currentTitle}`}
          </span>
        </div>
        <button
          type="button"
          className="xw-theme-ghost-btn"
          data-xw-theme-import-toggle="true"
          onClick={() => {
            setImportOpen((open) => !open)
            setImportError(null)
          }}
        >
          {isZh ? '+ 导入 JSON' : '+ Import JSON'}
        </button>
      </div>

      <div className="xw-theme-toolbar">
        <div className="xw-segmented-tabs" role="tablist" aria-label={isZh ? '主题风格分类' : 'Theme Families'}>
          {THEME_STYLE_FAMILIES.map((item) => {
            const active = family === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`xw-segmented-tab${active ? ' is-active' : ''}`}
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
          placeholder={isZh ? '筛选风格或平台…' : 'Filter styles…'}
          aria-label={isZh ? '搜索主题模板' : 'Search theme templates'}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      {importOpen && (
        <div className="xw-theme-import-drawer" data-xw-theme-import-panel="true">
          <div className="xw-theme-import-help">
            {isZh
              ? '粘贴 JSON 主题对象或数组（必需：id、titleZh/titleEn；可选 accentColor、lightTokens、darkTokens、coverImageUrl）。'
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
              className="xw-theme-ghost-btn"
              onClick={() => {
                setImportDraft(THEME_IMPORT_EXAMPLE)
                setImportError(null)
              }}
            >
              {isZh ? '填入示例' : 'Load Example'}
            </button>
            <button type="button" className="xw-theme-ghost-btn" onClick={() => setImportOpen(false)}>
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
                  <span className="xw-theme-meta-right">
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
                    {isSelected && (
                      <span className="xw-theme-active-chip" aria-label={isZh ? '当前使用' : 'Active'}>
                        ✓
                      </span>
                    )}
                  </span>
                </div>

                <div className="xw-theme-resting-footer">
                  <div className="xw-theme-resting-text">
                    <h4 className="xw-theme-card-title">{title}</h4>
                    {autoHint && <div className="xw-theme-auto-caption">{autoHint}</div>}
                  </div>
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
                    {highlights.slice(0, 2).map((item) => (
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
                    {isSelected ? (isZh ? '✓ 当前已用' : '✓ Active') : (isZh ? '立即应用' : 'Apply')}
                  </button>
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </RootTag>
  )
}
