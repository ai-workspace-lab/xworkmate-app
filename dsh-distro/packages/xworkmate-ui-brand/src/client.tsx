/**
 * Browser half of @ai-workspace-lab/xworkmate-ui-brand.
 * Registers XWorkmate brand mark & wordmark into DSH sidebar/hero slots,
 * applies reactive 3-family Theme Style Template tokens onto ctx.theme,
 * and shadows Settings -> General -> Appearance (`id: 'appearance', priority: -1`)
 * so Color Mode and Theme Style Templates live seamlessly together.
 */
import { createElement, useSyncExternalStore, type ReactElement } from 'react'
import { type BrandThemeTokenPair } from './brand-tokens.js'
import { XWorkmateBrandMark, XWorkmateBrandName } from './brand-mark.js'
import {
  CURATED_THEME_STYLE_TEMPLATES,
  buildThemeStyleCssText,
  buildThemeStyleOverrides,
  createXWorkmateThemeStyleRegistry,
  readActiveThemeStyleId,
  type ThemeStyleRegistry,
} from './theme-templates.js'
import {
  UnifiedAppearancePanel,
  type AppearanceColorPreference,
} from './theme-studio-view.js'

export * from './index.js'

interface SlotRegistryLike {
  inject(slotName: string, factory: () => () => void): () => void
  register(options: Record<string, unknown>, component: (props: any) => ReactElement): () => void
}

interface ThemeServiceLike {
  overrideTokens(source: string, tokens: Record<string, BrandThemeTokenPair>): () => void
  getTheme?(): { readonly preference: string }
  setTheme?(id: string): void
}

export interface BrandClientContext {
  slots: SlotRegistryLike
  theme?: ThemeServiceLike
  locale?: {
    subscribe(listener: () => void): () => void
    getSnapshot(): { active: string }
  }
  on?(event: string, listener: (...args: unknown[]) => void): () => void
  provide?(name: string, value: unknown): () => void
  effect(fn: () => (() => void) | void, label?: string): void
}

const UNIFIED_APPEARANCE_CSS = `
[data-content-phase="hero"] [class$="_headline"]:has(.xw-hero-identity) > [class$="_titleGroup"],
[data-home-whale] { display: none; }
.xw-hero-identity { display: inline-flex; align-items: center; gap: 12px; }
.xw-hero-identity svg { flex: none; }
.xw-unified-appearance,
.xw-theme-studio {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 2px 0 8px;
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-theme-studio {
  padding: 16px;
  border-radius: 14px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-primary, #FFFFFF);
}
.xw-app-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}
.xw-app-title-block {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.xw-app-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-app-subtitle {
  font-size: 12px;
  line-height: 1.45;
  color: var(--xw-text-secondary, #667085);
}
.xw-color-mode-section,
.xw-theme-gallery {
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.xw-theme-section-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--xw-text-secondary, #667085);
}
.xw-color-mode-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.xw-color-mode-btn {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 11px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-secondary, #F4F6FA);
  color: var(--xw-text-primary, #1C1B1F);
  text-align: left;
  font: inherit;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease;
}
.xw-color-mode-btn:hover {
  background: var(--xw-hover-bg, #EAEEF6);
}
.xw-color-mode-btn.is-active {
  border-color: var(--xw-accent-primary, #0B57D0);
  background: var(--xw-surface-primary, #FFFFFF);
  box-shadow: 0 0 0 2px var(--xw-accent-muted, #E8F0FB);
}
.xw-color-mode-btn:focus-visible,
.xw-theme-card:focus-visible,
.xw-segmented-tab:focus-visible {
  outline: 2px solid var(--xw-accent-primary, #0B57D0);
  outline-offset: 2px;
}
.xw-color-preview {
  position: relative;
  width: 30px;
  height: 22px;
  flex: none;
  border-radius: 6px;
  border: 1px solid var(--xw-border-strong, #CBD5E1);
  overflow: hidden;
}
.xw-color-preview.is-light {
  background: #FFFFFF;
}
.xw-color-preview.is-light .xw-color-preview-bar {
  position: absolute;
  inset: 0 auto 0 0;
  width: 10px;
  background: #E2E8F0;
}
.xw-color-preview.is-dark {
  background: #141722;
}
.xw-color-preview.is-dark .xw-color-preview-bar {
  position: absolute;
  inset: 0 auto 0 0;
  width: 10px;
  background: #283044;
}
.xw-color-preview.is-system {
  background: linear-gradient(135deg, #FFFFFF 0%, #FFFFFF 50%, #141722 50%, #141722 100%);
}
.xw-color-mode-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 1px;
}
.xw-color-mode-label-row {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
}
.xw-color-mode-hint {
  font-size: 10.5px;
  color: var(--xw-text-secondary, #667085);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.xw-app-divider {
  height: 1px;
  background: var(--xw-border-subtle, #E4E8F0);
  margin: 2px 0;
}
.xw-theme-gallery-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.xw-theme-gallery-title-group {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-theme-studio-pill {
  font-size: 11px;
  font-weight: 500;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--xw-accent-muted, #E8F0FB);
  color: var(--xw-accent-primary, #0B57D0);
}
.xw-theme-ghost-btn {
  padding: 4px 10px;
  border-radius: 7px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-secondary, #F4F6FA);
  color: var(--xw-text-primary, #1C1B1F);
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;
}
.xw-theme-ghost-btn:hover {
  background: var(--xw-hover-bg, #EAEEF6);
}
.xw-theme-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-segmented-tabs {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 9px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-secondary, #F4F6FA);
  flex-wrap: wrap;
}
.xw-segmented-tab {
  padding: 4px 9px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--xw-text-secondary, #667085);
  font: inherit;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
}
.xw-segmented-tab.is-active {
  background: var(--xw-surface-primary, #FFFFFF);
  color: var(--xw-accent-primary, #0B57D0);
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
}
.xw-theme-search {
  min-width: 140px;
  flex: 1 1 140px;
  max-width: 210px;
  padding: 5px 9px;
  border-radius: 8px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-secondary, #F4F6FA);
  color: var(--xw-text-primary, #1C1B1F);
  font: inherit;
  font-size: 11.5px;
}
.xw-theme-import-drawer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px dashed var(--xw-border-strong, #CBD5E1);
  background: var(--xw-surface-secondary, #F4F6FA);
}
.xw-theme-import-help {
  font-size: 11.5px;
  color: var(--xw-text-secondary, #667085);
}
.xw-theme-import-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 7px 9px;
  border-radius: 8px;
  border: 1px solid var(--xw-border-strong, #CBD5E1);
  background: var(--xw-surface-primary, #FFFFFF);
  color: var(--xw-text-primary, #1C1B1F);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
}
.xw-theme-import-error {
  font-size: 11.5px;
  color: #DC2626;
}
.xw-theme-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(188px, 1fr));
  gap: 10px;
}
.xw-theme-card {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 134px;
  border-radius: 12px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: #0F172A;
  color: #F8FAFC;
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}
.xw-theme-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 22px rgba(15, 23, 42, 0.2);
}
.xw-theme-card.is-active {
  border-color: var(--xw-accent-primary, #0B57D0);
  box-shadow: 0 0 0 2px var(--xw-accent-primary, #0B57D0);
}
.xw-theme-art-bg {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  transition: transform 0.34s cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}
.xw-theme-card:hover .xw-theme-art-bg,
.xw-theme-card:focus-within .xw-theme-art-bg {
  transform: scale(1.06);
}
.xw-theme-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(8, 13, 28, 0.24) 0%, rgba(8, 13, 28, 0.14) 40%, rgba(8, 13, 28, 0.88) 100%);
  pointer-events: none;
}
.xw-theme-card-face {
  position: relative;
  z-index: 1;
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 10px 11px;
}
.xw-theme-card-meta {
  display: flex;
  align-items: center;
  gap: 6px;
}
.xw-theme-meta-right {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.xw-theme-badge {
  font-size: 10.5px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.56);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(255, 255, 255, 0.22);
  color: #E0F2FE;
}
.xw-theme-active-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  background: var(--xw-accent-primary, #0B57D0);
  color: #FFFFFF;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
}
.xw-theme-remove-btn {
  border: none;
  background: rgba(15, 23, 42, 0.6);
  color: #FFFFFF;
  border-radius: 999px;
  width: 20px;
  height: 20px;
  cursor: pointer;
}
.xw-theme-resting-footer {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px;
  transition: opacity 0.16s ease;
}
.xw-theme-resting-text {
  min-width: 0;
}
.xw-theme-card-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: #FFFFFF;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.5);
}
.xw-theme-auto-caption {
  font-size: 10px;
  color: #A7F3D0;
  margin-top: 1px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.xw-theme-swatches {
  display: inline-flex;
  gap: 3px;
  flex: none;
}
.xw-theme-swatches > span {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.75);
}
.xw-theme-hover-sheet {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 11px;
  background: rgba(9, 15, 32, 0.9);
  backdrop-filter: blur(14px);
  opacity: 0;
  transform: translateY(10px);
  pointer-events: none;
  transition: opacity 0.18s ease, transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
}
.xw-theme-card:hover .xw-theme-hover-sheet,
.xw-theme-card:focus-within .xw-theme-hover-sheet {
  opacity: 1;
  transform: translateY(0);
  pointer-events: auto;
}
.xw-theme-card:hover .xw-theme-resting-footer,
.xw-theme-card:focus-within .xw-theme-resting-footer {
  opacity: 0;
}
.xw-theme-hover-title {
  font-size: 12.5px;
  font-weight: 600;
  color: #FFFFFF;
}
.xw-theme-hover-summary {
  margin: 0;
  font-size: 11px;
  line-height: 1.4;
  color: #CBD5E1;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.xw-theme-highlights {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.xw-theme-highlight-chip {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: #F1F5F9;
}
.xw-theme-card-actions {
  margin-top: auto;
  display: flex;
}
.xw-theme-apply-btn {
  padding: 4px 10px;
  border-radius: 7px;
  border: none;
  background: var(--xw-accent-primary, #0B57D0);
  color: #FFFFFF;
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
@media (max-width: 560px) {
  .xw-color-mode-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .xw-theme-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .xw-theme-search {
    max-width: none;
    width: 100%;
  }
}
@media (hover: none) {
  .xw-theme-card {
    min-height: 152px;
  }
  .xw-theme-hover-sheet {
    position: relative;
    inset: auto;
    opacity: 1;
    transform: none;
    pointer-events: auto;
  }
  .xw-theme-resting-footer {
    display: none;
  }
}
`

function useActiveLocale(locale?: BrandClientContext['locale']): 'zh' | 'en' {
  const active = useSyncExternalStore(
    (listener) => locale?.subscribe(listener) ?? (() => {}),
    () => locale?.getSnapshot().active ?? 'zh',
    () => 'zh',
  )
  return active.startsWith('zh') ? 'zh' : 'en'
}

function normalizeColorPreference(value: string | undefined): AppearanceColorPreference {
  if (value === 'light' || value === 'dark' || value === 'system') return value
  return 'system'
}

function ConnectedUnifiedAppearance({
  ctx,
  registry,
}: {
  readonly ctx: BrandClientContext
  readonly registry: ThemeStyleRegistry
}): ReactElement {
  const activeLocale = useActiveLocale(ctx.locale)
  const colorPreference = useSyncExternalStore(
    (listener) => (ctx.on ? ctx.on('theme/change', listener) : () => undefined),
    () => normalizeColorPreference(ctx.theme?.getTheme?.()?.preference),
    () => 'system' as AppearanceColorPreference,
  )

  return createElement(UnifiedAppearancePanel, {
    locale: activeLocale,
    colorPreference,
    onChangeColorPreference: (mode) => ctx.theme?.setTheme?.(mode),
    registry,
  })
}

function HeroIdentity({
  locale,
  size,
  className,
}: {
  locale?: BrandClientContext['locale']
  size: number
  className?: string
}): ReactElement {
  const activeLocale = useActiveLocale(locale)
  return (
    <span className="xw-hero-identity">
      <XWorkmateBrandMark size={size} className={className} />
      <span>{activeLocale === 'zh' ? 'XWorkmate 智能协作空间' : 'What shall we build with XWorkmate?'}</span>
    </span>
  )
}

/** Required Cordis services for browser brand registration. */
export const inject = ['slots', 'locale']

/**
 * Mount XWorkmate brand slots, 3-family theme templates, and Unified Appearance UI into DSH client.
 */
export function apply(ctx: BrandClientContext): void {
  const initialStyleId = readActiveThemeStyleId()
  const themeStyleRegistry = createXWorkmateThemeStyleRegistry(CURATED_THEME_STYLE_TEMPLATES, initialStyleId)
  if (typeof ctx.provide === 'function') {
    ctx.provide('xworkmateThemes', themeStyleRegistry)
  }

  ctx.effect(() => {
    let styleEl: HTMLStyleElement | null = null
    let disposeThemeTokens: (() => void) | undefined

    const syncThemePresentation = (): void => {
      const { selected, effective } = themeStyleRegistry.getEffectiveStyle()
      if (typeof document !== 'undefined') {
        if (!styleEl) {
          styleEl = document.createElement('style')
          styleEl.dataset.plugin = '@ai-workspace-lab/xworkmate-ui-brand'
          document.head.appendChild(styleEl)
        }
        styleEl.textContent = `${buildThemeStyleCssText(effective)}\n${UNIFIED_APPEARANCE_CSS}`
        document.documentElement.dataset.xwThemeStyle = effective.id
        document.documentElement.dataset.xwThemePreference = selected.id
      }

      if (disposeThemeTokens) {
        disposeThemeTokens()
        disposeThemeTokens = undefined
      }
      try {
        disposeThemeTokens = ctx.theme?.overrideTokens(
          '@ai-workspace-lab/xworkmate-ui-brand',
          buildThemeStyleOverrides(effective),
        )
      } catch {
        console.debug('XWorkmate theme overrides were rejected')
      }
    }

    syncThemePresentation()
    const unsubscribe = themeStyleRegistry.subscribe(syncThemePresentation)
    return () => {
      unsubscribe()
      disposeThemeTokens?.()
      styleEl?.remove()
    }
  }, 'xworkmate-ui-brand: theme template presentation')

  ctx.slots.inject('sidebar.brand.mark', () =>
    ctx.slots.register({ name: 'sidebar.brand.mark' }, ({ size }: { size?: number }) => (
      <XWorkmateBrandMark size={size ?? 20} />
    )),
  )

  ctx.slots.inject('sidebar.brand.name', () =>
    ctx.slots.register({ name: 'sidebar.brand.name' }, () => <XWorkmateBrandName />),
  )

  ctx.slots.inject('conversation.hero.brand.mark', () =>
    ctx.slots.register({ name: 'conversation.hero.brand.mark' }, ({ size, className }: { size?: number; className?: string }) => (
      <HeroIdentity locale={ctx.locale} size={size ?? 34} className={className} />
    )),
  )

  // Shadow upstream dsh-client-ui-theme's `appearance` item (priority 0) with lower priority (-1)
  // so Light/Dark/System color mode and XWorkmate Theme Style Templates render together cleanly.
  ctx.slots.inject('settings.general.item', () =>
    ctx.slots.register(
      { name: 'settings.general.item', id: 'appearance', order: 10, priority: -1 },
      () => createElement(ConnectedUnifiedAppearance, { ctx, registry: themeStyleRegistry }),
    ),
  )
}
