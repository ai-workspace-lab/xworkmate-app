/**
 * Unified Appearance & 3-Family Theme Style Templates UI mounted inside
 * DSH Settings -> General (`settings.general.item`, `id: 'appearance', priority: -1`).
 * Combines Light/Dark/System color mode selection with visual artwork cards
 * and floating hover detail previews.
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

export type AppearanceColorPreference = 'light' | 'dark' | 'system'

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

const COLOR_MODES: ReadonlyArray<{
  readonly id: AppearanceColorPreference
  readonly labelZh: string
  readonly labelEn: string
  readonly hintZh: string
  readonly hintEn: string
}> = Object.freeze([
  { id: 'light', labelZh: '浅色', labelEn: 'Light', hintZh: '明亮柔和日光', hintEn: 'Crisp Daylight' },
  { id: 'dark', labelZh: '深色', labelEn: 'Dark', hintZh: '低眩光夜间护眼', hintEn: 'Low-Glare Night' },
  { id: 'system', labelZh: '跟随系统', labelEn: 'System', hintZh: '随系统日夜切换', hintEn: 'Match OS Mode' },
])

function ColorModeIcon({ mode }: { readonly mode: AppearanceColorPreference }): ReactElement {
  if (mode === 'light') {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
        <circle cx="8" cy="8" r="3" />
        <path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.6 3.6l1.05 1.05M11.35 11.35l1.05 1.05M12.4 3.6l-1.05 1.05M4.65 11.35L3.6 12.4" />
      </svg>
    )
  }
  if (mode === 'dark') {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M13.25 9.85A5.5 5.5 0 0 1 6.15 2.75a5.75 5.75 0 1 0 7.1 7.1Z" />
      </svg>
    )
  }
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="2.75" width="12" height="8.5" rx="1.75" />
      <path d="M8 2.75v8.5M5.5 13.5h5" />
    </svg>
  )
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

export interface UnifiedAppearancePanelProps extends Omit<ThemeStyleCatalogSectionProps, 'embedded'> {
  readonly colorPreference?: AppearanceColorPreference
  readonly onChangeColorPreference?: (mode: AppearanceColorPreference) => void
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

  return (
    <div
      className={embedded ? 'xw-theme-gallery' : 'xw-theme-studio'}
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
    </div>
  )
}

export function UnifiedAppearancePanel({
  locale = 'zh',
  colorPreference = 'system',
  onChangeColorPreference,
  registry,
  curatedTemplates = CURATED_THEME_STYLE_TEMPLATES,
  initialCustomTemplates,
  initialActiveStyleId,
  hostPlatform = detectHostPlatform(),
  onSelectStyle,
  storage,
}: UnifiedAppearancePanelProps): ReactElement {
  const isZh = locale === 'zh'
  const [localColorMode, setLocalColorMode] = useState<AppearanceColorPreference>(colorPreference)

  useEffect(() => {
    setLocalColorMode(colorPreference)
  }, [colorPreference])

  const activeColorMode = onChangeColorPreference ? colorPreference : localColorMode

  const handleSelectColorMode = (mode: AppearanceColorPreference): void => {
    setLocalColorMode(mode)
    onChangeColorPreference?.(mode)
  }

  return (
    <section className="xw-unified-appearance" data-xw-appearance-panel="true">
      <div className="xw-app-header">
        <div className="xw-app-title-block">
          <div className="xw-app-title">{isZh ? '外观与主题风格' : 'Appearance & Theme Style'}</div>
          <div className="xw-app-subtitle">
            {isZh
              ? '统一配置浅深色彩模式与 XWorkmate 三大视觉体系，所选风格会实时生效并支持插件扩展。'
              : 'Configure color scheme and XWorkmate’s three extensible visual style families in one place.'}
          </div>
        </div>
      </div>

      <div className="xw-color-mode-section">
        <div className="xw-theme-section-label">{isZh ? '色彩模式' : 'Color Mode'}</div>
        <div className="xw-color-mode-grid" data-xw-color-mode-group="true" role="group" aria-label={isZh ? '色彩模式' : 'Color Mode'}>
          {COLOR_MODES.map((mode) => {
            const active = activeColorMode === mode.id
            return (
              <button
                key={mode.id}
                type="button"
                className={`xw-color-mode-btn${active ? ' is-active' : ''}`}
                data-xw-color-mode={mode.id}
                aria-pressed={active}
                onClick={() => handleSelectColorMode(mode.id)}
              >
                <span className={`xw-color-preview is-${mode.id}`} aria-hidden="true">
                  <span className="xw-color-preview-bar" />
                </span>
                <span className="xw-color-mode-meta">
                  <span className="xw-color-mode-label-row">
                    <ColorModeIcon mode={mode.id} />
                    <strong>{isZh ? mode.labelZh : mode.labelEn}</strong>
                  </span>
                  <span className="xw-color-mode-hint">{isZh ? mode.hintZh : mode.hintEn}</span>
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="xw-app-divider" aria-hidden="true" />

      <ThemeStyleCatalogSection
        embedded
        locale={locale}
        registry={registry}
        curatedTemplates={curatedTemplates}
        initialCustomTemplates={initialCustomTemplates}
        initialActiveStyleId={initialActiveStyleId}
        hostPlatform={hostPlatform}
        onSelectStyle={onSelectStyle}
        storage={storage}
      />
    </section>
  )
}
