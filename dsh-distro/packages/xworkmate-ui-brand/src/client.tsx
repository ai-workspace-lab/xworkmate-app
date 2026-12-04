/**
 * Browser half of @ai-workspace-lab/xworkmate-ui-brand.
 * Registers XWorkmate brand mark & wordmark into DSH sidebar/hero slots
 * and applies light/dark palette overrides onto ctx.theme.
 */
import { useSyncExternalStore, type ReactElement } from 'react'
import {
  XWORKMATE_THEME_OVERRIDES,
  buildBrandCssText,
  type BrandThemeTokenPair,
} from './brand-tokens.js'
import { XWorkmateBrandMark, XWorkmateBrandName } from './brand-mark.js'
import { ABOUT_PAGE_CSS, AboutSectionIcon, AboutSettingsPage } from './about-page.js'

export * from './brand-tokens.js'
export {
  XWorkmateBrandMark,
  XWorkmateBrandName,
  type BrandMarkProps,
  type BrandNameProps,
} from './brand-mark.js'
export {
  XWORKMATE_DISTRO_INFO,
  DISTRO_PLUGIN_ATTRIBUTIONS,
  filterPluginAttributions,
  type DistroInfoSummary,
  type DistroPluginAttribution,
  type DistroPluginCategory,
  type DistroPluginSource,
} from './distro-attributions.js'
export {
  AboutSettingsPage,
  AboutSectionIcon,
  ABOUT_PAGE_CSS,
} from './about-page.js'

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
  effect(fn: () => (() => void) | void, label?: string): void
}

/** Required Cordis services for browser brand registration. */
export const inject = ['slots', 'locale']

/**
 * Mount XWorkmate brand slots and theme token overrides into the DSH client.
 */
export function apply(ctx: BrandClientContext): void {
  if (typeof document !== 'undefined') {
    ctx.effect(() => {
      const styleEl = document.createElement('style')
      styleEl.dataset.plugin = '@ai-workspace-lab/xworkmate-ui-brand'
      styleEl.textContent = buildBrandCssText() + ABOUT_PAGE_CSS + `
        [data-content-phase="hero"] [class$="_headline"]:has(.xw-hero-identity) > [class$="_titleGroup"],
        [data-home-whale] { display: none; }
        .xw-hero-identity { display: inline-flex; align-items: center; gap: 12px; }
        .xw-hero-identity svg { flex: none; }
      `
      document.head.appendChild(styleEl)
      return () => {
        styleEl.remove()
      }
    }, 'xworkmate-ui-brand: token stylesheet')
  }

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
  ctx.effect(() => {
    try {
      return ctx.theme?.overrideTokens('@ai-workspace-lab/xworkmate-ui-brand', XWORKMATE_THEME_OVERRIDES)
    } catch {
      console.debug('XWorkmate theme overrides were rejected')
    }
  }, 'xworkmate-ui-brand: theme overrides')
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

function HeroIdentity({ locale, size, className }: {
  locale?: BrandClientContext['locale']
  size: number
  className?: string
}): ReactElement {
  const active = useSyncExternalStore(
    (listener) => locale?.subscribe(listener) ?? (() => {}),
    () => locale?.getSnapshot().active ?? 'zh',
    () => 'zh',
  )
  return (
    <span className="xw-hero-identity">
      <XWorkmateBrandMark size={size} className={className} />
      <span>{active.startsWith('zh') ? 'XWorkmate 智能协作空间' : 'What shall we build with XWorkmate?'}</span>
    </span>
  )
}
