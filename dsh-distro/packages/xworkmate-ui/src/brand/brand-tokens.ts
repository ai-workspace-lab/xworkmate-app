/**
 * Brand identity metadata and light/dark CSS token maps for XWorkmate.
 * Palette aligns with the XWorkmate 3-column desktop screenshot and maps
 * onto DeepSeek Harness `--dsw-*` theme variables.
 */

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

/** Core palette tokens matching the XWorkmate light screenshot. */
export const XWORKMATE_LIGHT_TOKENS: Readonly<Record<string, string>> = Object.freeze({
  // XWorkmate semantic tokens
  '--xw-sidebar-bg': '#F4F6FA',
  '--xw-canvas-bg': '#FFFFFF',
  '--xw-surface-primary': '#FFFFFF',
  '--xw-surface-secondary': '#F4F6FA',
  '--xw-surface-tertiary': '#E9EEF5',
  '--xw-accent-primary': '#0B57D0',
  '--xw-accent-hover': '#0842A0',
  '--xw-accent-muted': '#E8F0FB',
  '--xw-border-subtle': '#E4E8F0',
  '--xw-border-strong': '#CBD5E1',
  '--xw-text-primary': '#1C1B1F',
  '--xw-text-secondary': '#667085',
  '--xw-text-muted': '#98A1B2',
  '--xw-success': '#34A853',
  '--xw-success-muted': '#E6F4EA',
  '--xw-warning': '#8F4A00',
  '--xw-danger': '#C3655C',
  '--xw-hover-bg': '#EAEEF6',

  // DeepSeek Harness `--dsw-*` compatibility overrides
  '--dsw-specific-sidebar-fill': '#F4F6FA',
  '--dsw-alias-bg-base': '#FFFFFF',
  '--dsw-alias-bg-layer-1': '#FFFFFF',
  '--dsw-alias-bg-layer-2': '#F4F6FA',
  '--dsw-alias-bg-layer-3': '#E9EEF5',
  '--dsw-alias-brand-primary': '#0B57D0',
  '--dsw-alias-button-info-fill': '#0B57D0',
  '--dsw-alias-button-primary-fill': '#0B57D0',
  '--dsw-alias-button-primary-hover': '#0842A0',
  '--dsw-alias-link': '#0B57D0',
  '--dsw-alias-border-l1': '#E4E8F0',
  '--dsw-alias-border-l2': '#E4E8F0',
  '--dsw-alias-border-l3': '#E4E8F0',
  '--dsw-alias-border-l4': '#CBD5E1',
  '--dsw-alias-label-primary': '#1C1B1F',
  '--dsw-alias-label-secondary': '#667085',
  '--dsw-alias-label-tertiary': '#98A1B2',
  '--dsw-alias-state-business-primary': '#0B57D0',
  '--dsw-alias-state-business-tertiary': '#E8F0FB',
  '--dsw-specific-sidebar-nav-item-active': '#E8F0FB',
  '--dsw-specific-sidebar-nav-item-active-accent': '#E8F0FB',
  '--dsw-specific-sidebar-nav-item-hover': '#EAEEF6',
})

/** Dark mode token map preserving contrast and brand accent continuity. */
export const XWORKMATE_DARK_TOKENS: Readonly<Record<string, string>> = Object.freeze({
  // XWorkmate semantic tokens
  '--xw-sidebar-bg': '#171C28',
  '--xw-canvas-bg': '#141422',
  '--xw-surface-primary': '#171C28',
  '--xw-surface-secondary': '#1E2433',
  '--xw-surface-tertiary': '#262D3F',
  '--xw-accent-primary': '#4B8FE8',
  '--xw-accent-hover': '#5B9BF0',
  '--xw-accent-muted': '#1C3355',
  '--xw-border-subtle': '#2A3244',
  '--xw-border-strong': '#3A445C',
  '--xw-text-primary': '#E6E1E5',
  '--xw-text-secondary': '#B0B8C8',
  '--xw-text-muted': '#8B95A8',
  '--xw-success': '#5CB978',
  '--xw-success-muted': '#1E3828',
  '--xw-warning': '#E0AE5A',
  '--xw-danger': '#EF9A9A',
  '--xw-hover-bg': '#22293A',

  // DeepSeek Harness `--dsw-*` compatibility overrides
  '--dsw-specific-sidebar-fill': '#171C28',
  '--dsw-alias-bg-base': '#141422',
  '--dsw-alias-bg-layer-1': '#171C28',
  '--dsw-alias-bg-layer-2': '#1E2433',
  '--dsw-alias-bg-layer-3': '#262D3F',
  '--dsw-alias-brand-primary': '#4B8FE8',
  '--dsw-alias-button-info-fill': '#4B8FE8',
  '--dsw-alias-button-primary-fill': '#4B8FE8',
  '--dsw-alias-button-primary-hover': '#5B9BF0',
  '--dsw-alias-link': '#4B8FE8',
  '--dsw-alias-border-l1': '#2A3244',
  '--dsw-alias-border-l2': '#2A3244',
  '--dsw-alias-border-l3': '#2A3244',
  '--dsw-alias-border-l4': '#3A445C',
  '--dsw-alias-label-primary': '#E6E1E5',
  '--dsw-alias-label-secondary': '#B0B8C8',
  '--dsw-alias-label-tertiary': '#8B95A8',
  '--dsw-alias-state-business-primary': '#4B8FE8',
  '--dsw-alias-state-business-tertiary': '#1C3355',
  '--dsw-specific-sidebar-nav-item-active': '#1C3355',
  '--dsw-specific-sidebar-nav-item-active-accent': '#1C3355',
  '--dsw-specific-sidebar-nav-item-hover': '#22293A',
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
    [
      '--dsw-alias-bg-base',
      '--dsw-alias-bg-layer-1',
      '--dsw-alias-bg-layer-2',
      '--dsw-alias-border-l1',
      '--dsw-alias-border-l2',
      '--dsw-alias-brand-primary',
      '--dsw-alias-label-primary',
      '--dsw-alias-label-secondary',
    ].map((key) => [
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
