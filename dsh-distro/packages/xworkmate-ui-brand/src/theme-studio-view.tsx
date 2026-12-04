/**
 * 3-Family Theme Style Templates UI mounted inside
 * DSH Settings -> General (`settings.general.item`, `id: 'xworkmate-appearance-themes', order: 10.5`)
 * directly below upstream Appearance (`浅色 / 深色 / 跟随系统`).
 */
import { useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type ReactElement } from 'react'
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
  serializeThemeStyleTemplates,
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
  readonly defaultExpanded?: boolean
}

function downloadJsonFile(filename: string, jsonText: string): boolean {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return false
  }
  try {
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.style.display = 'none'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
    return true
  } catch (error) {
    console.warn('[xworkmate-ui-brand] Failed downloading exported theme JSON:', error)
    return false
  }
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
  defaultExpanded,
}: ThemeStyleCatalogSectionProps): ReactElement {
  const isZh = locale === 'zh'
  const [expanded, setExpanded] = useState<boolean>(() => defaultExpanded ?? !embedded)
  const [family, setFamily] = useState<ThemeStyleFilterFamily>('all')
  const [query, setQuery] = useState('')
  const [customTemplates, setCustomTemplates] = useState<readonly ThemeStyleTemplate[]>(
    () => initialCustomTemplates ?? [],
  )
  const [localActiveId, setLocalActiveId] = useState<string>(() => initialActiveStyleId ?? 'minimal-work')
  const [ioOpen, setIoOpen] = useState(false)
  const [importDraft, setImportDraft] = useState('')
  const [importError, setImportError] = useState<string | null>(null)
  const [ioFeedback, setIoFeedback] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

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

  const applyImportedJson = (rawText: string, clearDraft: boolean): void => {
    const parsed = parseCustomThemeStyleTemplates(rawText)
    if (!parsed.ok) {
      setImportError(parsed.error)
      setIoFeedback(null)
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
    if (clearDraft) {
      setImportDraft('')
    }
    setIoFeedback(
      isZh
        ? `已导入 ${parsed.templates.length} 套主题`
        : `Imported ${parsed.templates.length} theme(s)`,
    )
  }

  const handleImportSubmit = (): void => {
    applyImportedJson(importDraft, true)
  }

  const handleImportFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    file
      .text()
      .then((text) => {
        setImportDraft(text)
        applyImportedJson(text, false)
      })
      .catch((error) => {
        console.warn('[xworkmate-ui-brand] Failed reading imported theme file:', error)
        setImportError(
          isZh
            ? `读取文件失败：${error instanceof Error ? error.message : String(error)}`
            : `Failed reading file: ${error instanceof Error ? error.message : String(error)}`,
        )
        setIoFeedback(null)
      })
  }

  const handleExportActive = (): void => {
    const target = resolvedActive.effective
    const filename = `xworkmate-theme-${target.id}.json`
    const json = serializeThemeStyleTemplates(target)
    setImportError(null)
    if (downloadJsonFile(filename, json)) {
      setIoFeedback(isZh ? `已导出 ${filename}` : `Exported ${filename}`)
      return
    }
    setImportDraft(json)
    setIoFeedback(
      isZh ? '当前环境不支持直接下载，JSON 已填入下方输入框' : 'Download unavailable; JSON placed below',
    )
  }

  const handleExportAll = (): void => {
    const filename = 'xworkmate-theme-styles.json'
    const json = serializeThemeStyleTemplates(allTemplates)
    setImportError(null)
    if (downloadJsonFile(filename, json)) {
      setIoFeedback(isZh ? `已导出全部 ${allTemplates.length} 套主题` : `Exported all ${allTemplates.length} themes`)
      return
    }
    setImportDraft(json)
    setIoFeedback(
      isZh ? '当前环境不支持直接下载，JSON 已填入下方输入框' : 'Download unavailable; JSON placed below',
    )
  }

  const handleCopyActiveJson = async (): Promise<void> => {
    const json = serializeThemeStyleTemplates(resolvedActive.effective)
    setImportError(null)
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(json)
        setIoFeedback(isZh ? '已复制当前主题 JSON' : 'Copied active theme JSON')
        return
      }
    } catch (error) {
      console.warn('[xworkmate-ui-brand] Clipboard write failed:', error)
    }
    setImportDraft(json)
    setIoFeedback(
      isZh ? '剪贴板不可用，已将当前主题 JSON 填入下方输入框' : 'Clipboard unavailable; JSON placed below',
    )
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
  const rootClassName = embedded
    ? `xw-appearance-themes${expanded ? '' : ' is-collapsed'}`
    : `xw-theme-studio${expanded ? '' : ' is-collapsed'}`

  return (
    <RootTag
      className={rootClassName}
      {...(embedded ? { 'data-xw-appearance-themes': 'true' } : {})}
      data-xw-theme-catalog="true"
    >
      <div className="xw-theme-collapse-header">
        <button
          type="button"
          className="xw-theme-collapse-trigger"
          data-xw-theme-collapse-toggle="true"
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
        >
          <span className="xw-theme-gallery-title-group">
            <span className="xw-theme-section-label">
              {isZh ? '主题风格模板' : 'Theme Style Templates'}
            </span>
            <span className="xw-theme-studio-pill">
              <span className="xw-theme-mini-swatches" aria-hidden="true">
                <span style={{ background: resolvedActive.effective.lightTokens['--xw-sidebar-bg'] }} />
                <span style={{ background: resolvedActive.effective.lightTokens['--xw-surface-primary'] }} />
                <span style={{ background: resolvedActive.effective.lightTokens['--xw-accent-primary'] }} />
              </span>
              <span>
                {isZh ? `${allTemplates.length} 套 · ${currentTitle}` : `${allTemplates.length} presets · ${currentTitle}`}
              </span>
            </span>
          </span>
          <span className="xw-theme-chevron" aria-hidden="true">
            {expanded ? (isZh ? '收起 ▴' : 'Collapse ▴') : (isZh ? '展开 ▾' : 'Expand ▾')}
          </span>
        </button>

        {expanded && (
          <button
            type="button"
            className="xw-theme-ghost-btn"
            data-xw-theme-io-toggle="true"
            aria-expanded={ioOpen}
            onClick={() => {
              setIoOpen((open) => !open)
              setImportError(null)
              setIoFeedback(null)
            }}
          >
            {isZh ? '导入 / 导出' : 'Import / Export'}
          </button>
        )}
      </div>

      {expanded && (
        <div className="xw-theme-body" data-xw-theme-body="true">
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

          {ioOpen && (
            <div className="xw-theme-io-drawer" data-xw-theme-io-panel="true">
              <div className="xw-theme-io-section">
                <div className="xw-theme-io-help">
                  {isZh
                    ? `导出当前主题（${currentTitle}）或全部 ${allTemplates.length} 套主题配置为 JSON： `
                    : `Export active theme (${currentTitle}) or all ${allTemplates.length} themes as JSON:`}
                </div>
                <div className="xw-theme-io-actions">
                  <button
                    type="button"
                    className="xw-theme-ghost-btn"
                    data-xw-theme-export-active="true"
                    onClick={handleExportActive}
                  >
                    {isZh ? '导出当前主题' : 'Export Active'}
                  </button>
                  <button
                    type="button"
                    className="xw-theme-ghost-btn"
                    data-xw-theme-export-all="true"
                    onClick={handleExportAll}
                  >
                    {isZh ? '导出全部主题' : 'Export All'}
                  </button>
                  <button
                    type="button"
                    className="xw-theme-ghost-btn"
                    data-xw-theme-copy-active="true"
                    onClick={() => {
                      void handleCopyActiveJson()
                    }}
                  >
                    {isZh ? '复制当前 JSON' : 'Copy Active JSON'}
                  </button>
                </div>
              </div>

              <div className="xw-theme-io-section">
                <div className="xw-theme-io-help">
                  {isZh
                    ? '从本地 .json 文件或粘贴 JSON 导入主题（必需：id、titleZh/titleEn；可选 accentColor、lightTokens、darkTokens、coverImageUrl）：'
                    : 'Import theme JSON from file or paste below (required: id, titleZh/titleEn; optional accentColor, tokens, coverImageUrl):'}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  data-xw-theme-import-file="true"
                  style={{ display: 'none' }}
                  onChange={handleImportFileChange}
                />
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
                {ioFeedback && (
                  <div className="xw-theme-io-feedback" data-xw-theme-io-feedback="true" role="status">
                    {ioFeedback}
                  </div>
                )}
                <div className="xw-theme-io-actions">
                  <button type="button" className="xw-theme-apply-btn" onClick={handleImportSubmit}>
                    {isZh ? '导入并保存' : 'Import & Save'}
                  </button>
                  <button
                    type="button"
                    className="xw-theme-ghost-btn"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {isZh ? '从文件导入 (.json)' : 'Import File (.json)'}
                  </button>
                  <button
                    type="button"
                    className="xw-theme-ghost-btn"
                    onClick={() => {
                      setImportDraft(THEME_IMPORT_EXAMPLE)
                      setImportError(null)
                      setIoFeedback(null)
                    }}
                  >
                    {isZh ? '填入示例' : 'Load Example'}
                  </button>
                  <button type="button" className="xw-theme-ghost-btn" onClick={() => setIoOpen(false)}>
                    {isZh ? '关闭' : 'Close'}
                  </button>
                </div>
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
      )}
    </RootTag>
  )
}
