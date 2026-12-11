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
  detectHostPlatform,
  readCustomThemeStyleTemplates,
  readActiveThemeStyleId,
  type ThemeStyleRegistry,
} from './theme-templates.js'
import { ThemeStyleCatalogSection } from './theme-studio-view.js'
import { APPEARANCE_THEMES_CSS } from './theme-studio-styles.js'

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
export const inject = ['slots', 'locale', 'theme']

/**
 * Mount XWorkmate brand slots, 3-family theme templates, and Appearance theme catalog into DSH client.
 */
export function apply(ctx: BrandClientContext): void {
  const initialStyleId = readActiveThemeStyleId()
  const themeStyleRegistry = createXWorkmateThemeStyleRegistry(
    CURATED_THEME_STYLE_TEMPLATES,
    initialStyleId,
    detectHostPlatform(),
    readCustomThemeStyleTemplates(),
  )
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
      if (typeof document !== 'undefined') {
        delete document.documentElement.dataset.xwThemeStyle
        delete document.documentElement.dataset.xwThemePreference
      }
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
