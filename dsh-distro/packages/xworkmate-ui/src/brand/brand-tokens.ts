/**
 * Brand identity metadata and light/dark CSS token maps for XWorkmate.
 * Palette aligns with the XWorkmate 3-column desktop screenshot and maps
 * onto DeepSeek Harness `--dsw-*` theme variables.
 */

import { buildTokenMapFromSeed } from './theme-palette.js'

export type BrandColorScheme = 'light' | 'dark'

export interface BrandMetadata {
  readonly id: 'xworkmate'
  readonly name: 'XWorkmate'
  readonly displayName: 'XWorkmate'
  readonly tagline: 'Open-Source DeepSeek Harness Distribution'
  readonly taglineZh: '开源 DeepSeek Harness 发行版'
  readonly overrideTarget: '@deepseek-ai/dsh-client-ui-brand-official'
  readonly homepage: string
}

export const XWORKMATE_BRAND_METADATA: BrandMetadata = Object.freeze({
  id: 'xworkmate',
  name: 'XWorkmate',
  displayName: 'XWorkmate',
  tagline: 'Open-Source DeepSeek Harness Distribution',
  taglineZh: '开源 DeepSeek Harness 发行版',
  overrideTarget: '@deepseek-ai/dsh-client-ui-brand-official',
  homepage: 'https://xworkmate.svc.plus',
})

export const XWORKMATE_LIGHT_TOKENS = buildTokenMapFromSeed('light', {
  sidebarBg: '#F4F6FA',
  canvasBg: '#FFFFFF',
  surfacePrimary: '#FFFFFF',
  surfaceSecondary: '#F4F6FA',
  surfaceTertiary: '#E9EEF5',
  accentPrimary: '#0B57D0',
  accentHover: '#0842A0',
  accentMuted: '#E8F0FB',
  borderSubtle: '#E4E8F0',
  borderStrong: '#CBD5E1',
  textPrimary: '#1C1B1F',
  textSecondary: '#535F73',
  textMuted: '#586477',
  hoverBg: '#EAEEF6',
  success: '#236F3A',
  successMuted: '#E6F4EA',
  warning: '#8F4A00',
  danger: '#A43936',
  accentForeground: '#FFFFFF',
  accentText: '#0842A0',
  controlBorder: '#748197',
})

export const XWORKMATE_DARK_TOKENS = buildTokenMapFromSeed('dark', {
  sidebarBg: '#171C28',
  canvasBg: '#141422',
  surfacePrimary: '#171C28',
  surfaceSecondary: '#1E2433',
  surfaceTertiary: '#262D3F',
  accentPrimary: '#4B8FE8',
  accentHover: '#5B9BF0',
  accentMuted: '#1C3355',
  borderSubtle: '#2A3244',
  borderStrong: '#3A445C',
  textPrimary: '#E6E1E5',
  textSecondary: '#B0B8C8',
  textMuted: '#98A2B5',
  hoverBg: '#22293A',
  success: '#5CB978',
  successMuted: '#1E3828',
  warning: '#E0AE5A',
  danger: '#EF9A9A',
  accentForeground: '#111827',
  accentText: '#A8CDFF',
  controlBorder: '#78859D',
})

export interface BrandThemeTokenPair {
  readonly light: string
  readonly dark: string
}

/**
 * Paired `{ light, dark }` token map compatible with DSH `ctx.theme.overrideTokens()`.
 */
export const XWORKMATE_THEME_OVERRIDES: Readonly<Record<string, BrandThemeTokenPair>> = Object.freeze(
  Object.fromEntries(
    Object.keys(XWORKMATE_LIGHT_TOKENS).filter((key) => key.startsWith('--dsw-')).map((key) => [
      key,
      Object.freeze({
        light: XWORKMATE_LIGHT_TOKENS[key],
        dark: XWORKMATE_DARK_TOKENS[key] ?? XWORKMATE_LIGHT_TOKENS[key],
      }),
    ]),
  ),
)

/** Return token map for the requested color scheme. */
export function getBrandTokens(scheme: BrandColorScheme): Readonly<Record<string, string>> {
  return scheme === 'dark' ? XWORKMATE_DARK_TOKENS : XWORKMATE_LIGHT_TOKENS
}

/** Generate CSS variable blocks for `:root` / `body` and `body[data-ds-dark-theme]`. */
export function buildBrandCssText(): string {
  const formatEntries = (tokens: Readonly<Record<string, string>>): string =>
    Object.entries(tokens)
      .map(([name, value]) => `  ${name}: ${value};`)
      .join('\n')

  return [
    `:root, body {\n${formatEntries(XWORKMATE_LIGHT_TOKENS)}\n}`,
    `body[data-ds-dark-theme], [data-xw-theme="dark"] {\n${formatEntries(XWORKMATE_DARK_TOKENS)}\n}`,
  ].join('\n\n')
}
