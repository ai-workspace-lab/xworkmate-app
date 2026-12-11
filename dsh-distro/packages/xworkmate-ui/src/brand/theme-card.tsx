import { useId, useState, type ReactElement } from 'react'
import type { ThemeStyleTemplate } from './theme-templates.js'

const DARK_COVERS = new Set(['codex-style', 'platform-auto'])

export function themeSwatches(template: ThemeStyleTemplate): readonly string[] {
  if (template.source === 'curated' && template.isAuto) return ['#152037', '#538FCD', '#83EDCA']
  const colors = template.source === 'curated' && DARK_COVERS.has(template.id) ? template.darkTokens : template.lightTokens
  const middle = template.id === 'codex-style' && template.source === 'curated' ? '--xw-surface-secondary' : '--xw-surface-tertiary'
  return [colors['--xw-canvas-bg'], colors[middle], colors['--xw-accent-primary']]
}

export function ThemeCard({
  template,
  isZh,
  selected,
  autoHint,
  onSelect,
  onRemove,
}: {
  readonly template: ThemeStyleTemplate
  readonly isZh: boolean
  readonly selected: boolean
  readonly autoHint: string | null
  readonly onSelect: () => void
  readonly onRemove: () => void
}): ReactElement {
  const panelId = useId()
  const [hovered, setHovered] = useState(false)
  const [pinned, setPinned] = useState(false)
  const open = hovered || pinned
  const fullTitle = isZh ? template.titleZh : template.titleEn
  const [title, ...descriptors] = fullTitle.split(' · ')
  const subtitle = descriptors.join(' · ')
  const summary = isZh ? template.summaryZh : template.summaryEn
  const highlights = isZh ? template.highlightsZh : template.highlightsEn

  return (
    <article
      className={`xw-theme-card${selected ? ' is-active' : ''}`}
      data-xw-theme-card={template.id}
      data-xw-theme-family={template.family}
      data-xw-theme-active={selected ? 'true' : 'false'}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse' && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
          setHovered(true)
        }
      }}
      onPointerLeave={() => setHovered(false)}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        event.stopPropagation()
        setHovered(false)
        setPinned(false)
      }}
    >
      <button
        type="button"
        className="xw-theme-card-select"
        data-xw-theme-apply={template.id}
        aria-pressed={selected}
        onClick={() => {
          setHovered(false)
          setPinned(false)
          onSelect()
        }}
      >
        <span className="xw-theme-preview">
          <img className="xw-theme-art-bg" alt="" src={template.coverImageUrl} />
          {selected && <span className="xw-theme-active-chip" aria-hidden="true">✓</span>}
        </span>
        <span className="xw-theme-resting-footer">
          <span className="xw-theme-card-title">{title}</span>
          {subtitle && <span className="xw-theme-subtitle" data-xw-theme-subtitle="true">{subtitle}</span>}
          {autoHint && <span className="xw-theme-auto-caption">{autoHint}</span>}
        </span>
      </button>

      <div className="xw-theme-card-actions">
        <span className="xw-theme-swatches" aria-hidden="true">
          {themeSwatches(template).map((color, index) => <span key={index} style={{ background: color }} />)}
        </span>
        {template.source === 'custom' && (
          <button
            type="button"
            className="xw-theme-remove-btn"
            aria-label={isZh ? `删除自定义主题 ${title}` : `Remove custom theme ${title}`}
            onClick={onRemove}
          >
            ×
          </button>
        )}
        <button
          type="button"
          className="xw-theme-details-btn"
          aria-label={isZh ? `查看 ${title} 详情` : `Details for ${title}`}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => {
            setPinned(!pinned)
            setHovered(false)
          }}
        >
          <span aria-hidden="true">i</span>
        </button>
      </div>

      <div id={panelId} className="xw-theme-hover-sheet" data-xw-theme-hover={template.id} data-open={open} data-pinned={pinned}>
        <p className="xw-theme-hover-summary">{summary}</p>
        {highlights.length > 0 && (
          <div className="xw-theme-highlights">
            {highlights.map((item) => <span key={item} className="xw-theme-highlight-chip">{item}</span>)}
          </div>
        )}
      </div>
    </article>
  )
}
