/**
 * Browser half of @ai-workspace-lab/xworkmate-ui-brand.
 * Registers XWorkmate brand mark & wordmark into DSH sidebar/hero slots,
 * applies reactive 3-family Theme Style Template tokens onto ctx.theme,
 * and registers the visual Theme Style Studio into DSH Settings.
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
  ThemeStyleCatalogSection,
  ThemeStyleQuickRow,
} from './theme-studio-view.js'

export * from './index.js'

interface SlotRegistryLike {
  inject(slotName: string, factory: () => () => void): () => void
  register(options: Record<string, unknown>, component: (props: any) => ReactElement): () => void
}

interface ThemeServiceLike {
  overrideTokens(source: string, tokens: Record<string, BrandThemeTokenPair>): () => void
}

export interface BrandClientContext {
  slots: SlotRegistryLike
  theme?: ThemeServiceLike
  locale?: {
    subscribe(listener: () => void): () => void
    getSnapshot(): { active: string }
  }
  provide?(name: string, value: unknown): () => void
  effect(fn: () => (() => void) | void, label?: string): void
}

const STUDIO_CSS = `
[data-content-phase="hero"] [class$="_headline"]:has(.xw-hero-identity) > [class$="_titleGroup"],
[data-home-whale] { display: none; }
.xw-hero-identity { display: inline-flex; align-items: center; gap: 12px; }
.xw-hero-identity svg { flex: none; }
.xw-theme-studio {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  border-radius: 14px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-primary, #FFFFFF);
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-theme-studio-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}
.xw-theme-studio-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-theme-studio-pill {
  font-size: 11px;
  font-weight: 500;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--xw-accent-muted, #E8F0FB);
  color: var(--xw-accent-primary, #0B57D0);
}
.xw-theme-studio-subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--xw-text-secondary, #667085);
}
.xw-theme-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.xw-theme-filters,
.xw-theme-quick-pills {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.xw-theme-filter-pill {
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-secondary, #F4F6FA);
  color: var(--xw-text-secondary, #667085);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.xw-theme-filter-pill.is-active {
  background: var(--xw-accent-muted, #E8F0FB);
  border-color: var(--xw-accent-primary, #0B57D0);
  color: var(--xw-accent-primary, #0B57D0);
  font-weight: 600;
}
.xw-theme-search {
  min-width: 190px;
  flex: 1 1 190px;
  max-width: 280px;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-secondary, #F4F6FA);
  color: inherit;
  font: inherit;
  font-size: 12px;
}
.xw-theme-action-btn {
  padding: 7px 11px;
  border-radius: 8px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-secondary, #F4F6FA);
  color: inherit;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.xw-theme-import-drawer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: 10px;
  border: 1px dashed var(--xw-border-strong, #CBD5E1);
  background: var(--xw-surface-secondary, #F4F6FA);
}
.xw-theme-import-help {
  font-size: 12px;
  color: var(--xw-text-secondary, #667085);
}
.xw-theme-import-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--xw-border-strong, #CBD5E1);
  background: var(--xw-surface-primary, #FFFFFF);
  color: inherit;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
}
.xw-theme-import-error {
  font-size: 12px;
  color: #DC2626;
}
.xw-theme-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 12px;
}
.xw-theme-card {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 204px;
  border-radius: 14px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: #0F172A;
  color: #F8FAFC;
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.22s ease, border-color 0.22s ease, box-shadow 0.22s ease;
}
.xw-theme-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 26px rgba(15, 23, 42, 0.24);
}
.xw-theme-card.is-active {
  border-color: var(--xw-accent-primary, #0B57D0);
  box-shadow: 0 0 0 2px rgba(11, 87, 208, 0.26);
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
  background: linear-gradient(180deg, rgba(8, 13, 28, 0.28) 0%, rgba(8, 13, 28, 0.14) 42%, rgba(8, 13, 28, 0.88) 100%);
  pointer-events: none;
}
.xw-theme-card-face {
  position: relative;
  z-index: 1;
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 12px;
}
.xw-theme-card-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.xw-theme-badge,
.xw-theme-auto-chip,
.xw-theme-active-chip {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  backdrop-filter: blur(8px);
}
.xw-theme-badge {
  background: rgba(15, 23, 42, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.22);
  color: #E0F2FE;
}
.xw-theme-auto-chip {
  background: rgba(16, 185, 129, 0.26);
  border: 1px solid rgba(110, 231, 183, 0.42);
  color: #D1FAE5;
}
.xw-theme-active-chip {
  margin-left: auto;
  background: var(--xw-accent-primary, #0B57D0);
  color: #FFFFFF;
}
.xw-theme-remove-btn {
  border: none;
  background: rgba(15, 23, 42, 0.55);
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
  transition: opacity 0.18s ease;
}
.xw-theme-card-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #FFFFFF;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.45);
}
.xw-theme-swatches {
  display: inline-flex;
  gap: 4px;
}
.xw-theme-swatches > span {
  width: 11px;
  height: 11px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.72);
}
.xw-theme-hover-sheet {
  position: absolute;
  inset: 38px 0 0 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  background: rgba(9, 15, 32, 0.88);
  backdrop-filter: blur(14px);
  border-top: 1px solid rgba(255, 255, 255, 0.16);
  opacity: 0;
  transform: translateY(12px);
  pointer-events: none;
  transition: opacity 0.2s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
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
  font-size: 13px;
  font-weight: 600;
  color: #FFFFFF;
}
.xw-theme-hover-summary {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.5;
  color: #CBD5E1;
}
.xw-theme-highlights {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.xw-theme-highlight-chip {
  font-size: 10.5px;
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: #F1F5F9;
}
.xw-theme-card-actions {
  margin-top: auto;
  display: flex;
}
.xw-theme-apply-btn {
  padding: 6px 11px;
  border-radius: 8px;
  border: none;
  background: var(--xw-accent-primary, #0B57D0);
  color: #FFFFFF;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.xw-theme-quick-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 0;
}
.xw-theme-quick-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 13px;
}
.xw-theme-quick-head > span {
  font-size: 12px;
  color: var(--xw-text-secondary, #667085);
}
@media (hover: none) {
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

function ThemePaletteIcon({ size = 16 }: { readonly size?: number }): ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="6.25" />
      <circle cx="5.5" cy="6.25" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="8.25" cy="4.75" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="10.75" cy="6.75" r="0.8" fill="currentColor" stroke="none" />
      <path d="M9.75 10.25c0 1.1-.75 1.85-1.75 1.85" />
    </svg>
  )
}

function useActiveLocale(locale?: BrandClientContext['locale']): 'zh' | 'en' {
  const active = useSyncExternalStore(
    (listener) => locale?.subscribe(listener) ?? (() => {}),
    () => locale?.getSnapshot().active ?? 'zh',
    () => 'zh',
  )
  return active.startsWith('zh') ? 'zh' : 'en'
}

function ConnectedThemeStudio({
  locale,
  registry,
}: {
  readonly locale?: BrandClientContext['locale']
  readonly registry: ThemeStyleRegistry
}): ReactElement {
  const activeLocale = useActiveLocale(locale)
  return createElement(ThemeStyleCatalogSection, { locale: activeLocale, registry })
}

function ConnectedThemeQuickRow({
  locale,
  registry,
}: {
  readonly locale?: BrandClientContext['locale']
  readonly registry: ThemeStyleRegistry
}): ReactElement {
  const activeLocale = useActiveLocale(locale)
  return createElement(ThemeStyleQuickRow, { locale: activeLocale, registry })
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
 * Mount XWorkmate brand slots, 3-family theme templates, and Settings studio into DSH client.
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
        styleEl.textContent = `${buildThemeStyleCssText(effective)}\n${STUDIO_CSS}`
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

  const tLabel = (): string => {
    const active = ctx.locale?.getSnapshot().active ?? 'zh'
    return active.startsWith('zh') ? '主题风格' : 'Theme Styles'
  }

  ctx.slots.inject('settings.section.icon', () =>
    ctx.slots.register(
      { name: 'settings.section.icon', id: 'xworkmate-themes', inline: true },
      () => <ThemePaletteIcon size={16} />,
    ),
  )

  ctx.slots.inject('settings.section', () =>
    ctx.slots.register(
      {
        name: 'settings.section',
        id: 'xworkmate-themes',
        order: 18,
        label: tLabel,
      },
      () => createElement(ConnectedThemeStudio, { locale: ctx.locale, registry: themeStyleRegistry }),
    ),
  )

  ctx.slots.inject('settings.general.item', () =>
    ctx.slots.register(
      { name: 'settings.general.item', id: 'xworkmate-theme-style-quick', order: 15 },
      () => createElement(ConnectedThemeQuickRow, { locale: ctx.locale, registry: themeStyleRegistry }),
    ),
  )
}
