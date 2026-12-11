/**
 * Browser half of @ai-workspace-lab/xworkmate-ui.
 * Registers XWorkmate brand mark & wordmark into DSH sidebar/hero slots,
 * applies reactive 3-family Theme Style Template tokens onto ctx.theme,
 * mounts XWorkmate's 8 visual Theme Style Templates right below
 * Settings -> General -> Appearance (`order: 10.5`), and registers the About page.
 */
import { createElement, useSyncExternalStore, type ReactElement } from 'react'
import { type BrandThemeTokenPair } from './brand-tokens.js'
import { XWorkmateBrandMark, XWorkmateBrandName } from './brand-mark.js'
import { ABOUT_PAGE_CSS, AboutSectionIcon, AboutSettingsPage } from './about-page.js'
import {
  CURATED_THEME_STYLE_TEMPLATES,
  buildThemeStyleCssText,
  buildThemeStyleOverrides,
  createXWorkmateThemeStyleRegistry,
  readActiveThemeStyleId,
  type ThemeStyleRegistry,
} from './theme-templates.js'
import { ThemeStyleCatalogSection } from './theme-studio-view.js'

export * from './index.js'

interface SlotRegistryLike {
  inject(slotName: string, factory: () => () => void): () => void
  register(options: { name: string } & Record<string, unknown>, component: (props: any) => ReactElement): () => void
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

const APPEARANCE_THEMES_CSS = `
[data-content-phase="hero"] [class$="_headline"]:has(.xw-hero-identity) > [class$="_titleGroup"],
[data-home-whale] { display: none; }
.xw-hero-identity { display: inline-flex; align-items: center; gap: 12px; }
.xw-hero-identity svg { flex: none; }
[data-slot="settings.general.item"] > :has(+ .xw-appearance-themes),
[data-slot="settings.general.item"] > :has(+ [data-slot-item] .xw-appearance-themes) {
  border-bottom: none !important;
  padding-bottom: 10px !important;
}
.xw-appearance-themes {
  display: flex;
  flex-direction: column;
  gap: 11px;
  padding: 4px 0 20px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2, var(--xw-border-subtle, #E4E8F0));
  color: var(--xw-text-primary, var(--dsw-alias-label-primary, #1C1B1F));
}
.xw-appearance-themes.is-collapsed {
  gap: 0;
  padding: 2px 0 12px;
}
.xw-theme-studio {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  border-radius: 14px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-primary, #FFFFFF);
  color: var(--xw-text-primary, var(--dsw-alias-label-primary, #1C1B1F));
}
.xw-theme-studio.is-collapsed {
  gap: 0;
  padding: 10px 14px;
}
.xw-theme-section-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--xw-text-secondary, #667085);
}
.xw-theme-collapse-trigger:focus-visible,
.xw-theme-card:focus-visible,
.xw-segmented-tab:focus-visible {
  outline: 2px solid var(--xw-accent-primary, #0B57D0);
  outline-offset: 2px;
}
.xw-theme-collapse-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.xw-theme-collapse-trigger {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 8px;
  margin: 0 -8px;
  border-radius: 9px;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.15s ease;
}
.xw-theme-collapse-trigger:hover {
  background: var(--xw-hover-bg, rgba(15, 23, 42, 0.04));
}
.xw-theme-gallery-title-group {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex-wrap: wrap;
}
.xw-theme-studio-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 500;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--xw-accent-muted, #E8F0FB);
  color: var(--xw-accent-primary, #0B57D0);
}
.xw-theme-mini-swatches {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.xw-theme-mini-swatches > span {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.18);
}
.xw-theme-chevron {
  flex: none;
  font-size: 11px;
  font-weight: 500;
  color: var(--xw-text-secondary, #667085);
}
.xw-theme-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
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
.xw-theme-io-drawer {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 11px 12px;
  border-radius: 10px;
  border: 1px dashed var(--xw-border-strong, #CBD5E1);
  background: var(--xw-surface-secondary, #F4F6FA);
}
.xw-theme-io-section {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.xw-theme-io-help {
  font-size: 11.5px;
  color: var(--xw-text-secondary, #667085);
}
.xw-theme-io-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}
.xw-theme-io-feedback {
  font-size: 11.5px;
  color: var(--xw-accent-primary, #0B57D0);
  font-weight: 500;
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
  grid-template-columns: repeat(auto-fill, minmax(148px, 1fr));
  gap: 10px;
}
.xw-theme-card {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 112px;
  border-radius: 12px;
  border: 1px solid rgba(15, 23, 42, 0.10);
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
  box-shadow: 0 0 0 2px var(--xw-accent-muted, #E8F0FB), 0 6px 16px rgba(15, 23, 42, 0.14);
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
  gap: 4px;
  padding: 9px 10px;
  background: rgba(9, 15, 32, 0.92);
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
    height: auto;
    min-height: 144px;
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

function ConnectedAppearanceThemes({
  locale,
  registry,
}: {
  readonly locale?: BrandClientContext['locale']
  readonly registry: ThemeStyleRegistry
}): ReactElement {
  const activeLocale = useActiveLocale(locale)
  return createElement(ThemeStyleCatalogSection, {
    embedded: true,
    locale: activeLocale,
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
 * Mount XWorkmate brand slots, 3-family theme templates, and Appearance theme catalog into DSH client.
 */
export function apply(ctx: BrandClientContext): void {
  const initialStyleId = readActiveThemeStyleId()
  const themeStyleRegistry = createXWorkmateThemeStyleRegistry(CURATED_THEME_STYLE_TEMPLATES, initialStyleId)
  if (typeof ctx.provide === 'function') {
    ctx.provide('xworkmateThemes', themeStyleRegistry)
  }

  if (typeof document !== 'undefined') {
    ctx.effect(() => {
      const styleEl = document.createElement('style')
      styleEl.dataset.plugin = '@ai-workspace-lab/xworkmate-ui-about'
      styleEl.textContent = ABOUT_PAGE_CSS
      document.head.appendChild(styleEl)
      return () => {
        styleEl.remove()
      }
    }, 'xworkmate-ui: about stylesheet')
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
        styleEl.textContent = `${buildThemeStyleCssText(effective)}\n${APPEARANCE_THEMES_CSS}`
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

  ctx.slots.inject('settings.section', () =>
    ctx.slots.register(
      {
        name: 'settings.section',
        id: 'about',
        order: 999,
        label: () => ((ctx.locale?.getSnapshot().active ?? 'zh').startsWith('zh') ? '关于' : 'About'),
      },
      () => <ConnectedAboutSettingsPage locale={ctx.locale} />,
    ),
  )

  ctx.slots.inject('settings.section.icon', () =>
    ctx.slots.register(
      { name: 'settings.section.icon', id: 'about' },
      ({ size }: { size?: number }) => <AboutSectionIcon size={size ?? 16} />,
    ),
  )

  // Mount XWorkmate 8-card visual theme gallery directly below upstream Appearance (`order: 10`)
  // and before Font Settings (`order: 11`) without shadowing upstream's Light/Dark/System selector.
  ctx.slots.inject('settings.general.item', () =>
    ctx.slots.register(
      { name: 'settings.general.item', id: 'xworkmate-appearance-themes', order: 10.5 },
      () => createElement(ConnectedAppearanceThemes, { locale: ctx.locale, registry: themeStyleRegistry }),
    ),
  )
}

function ConnectedAboutSettingsPage({
  locale,
}: {
  locale?: BrandClientContext['locale']
}): ReactElement {
  const active = useSyncExternalStore(
    (listener) => locale?.subscribe(listener) ?? (() => {}),
    () => locale?.getSnapshot().active ?? 'zh',
    () => 'zh',
  )
  return <AboutSettingsPage locale={active.startsWith('zh') ? 'zh' : 'en'} />
}
