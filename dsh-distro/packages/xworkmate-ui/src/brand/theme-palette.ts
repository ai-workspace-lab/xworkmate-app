interface PaletteSeed {
  readonly sidebarBg: string
  readonly canvasBg: string
  readonly surfacePrimary: string
  readonly surfaceSecondary: string
  readonly surfaceTertiary: string
  readonly accentPrimary: string
  readonly accentHover: string
  readonly accentMuted: string
  readonly accentForeground: string
  readonly accentText: string
  readonly borderSubtle: string
  readonly borderStrong: string
  readonly controlBorder: string
  readonly textPrimary: string
  readonly textSecondary: string
  readonly textMuted: string
  readonly hoverBg: string
  readonly success?: string
  readonly successMuted?: string
  readonly warning?: string
  readonly danger?: string
  readonly buttonFill?: string
  readonly buttonHover?: string
}

interface Geometry {
  readonly card: string
  readonly control: string
  readonly chip: string
  readonly shadow: string
  readonly material?: string
}

const DEFAULT_GEOMETRY: Geometry = {
  card: '14px',
  control: '8px',
  chip: '8px',
  shadow: '0 1px 3px var(--xw-shadow-ink)',
}

export function buildTokenMapFromSeed(
  scheme: 'light' | 'dark',
  seed: PaletteSeed,
  geometry = DEFAULT_GEOMETRY,
): Readonly<Record<string, string>> {
  const dark = scheme === 'dark'
  const success = seed.success ?? (dark ? '#78D59A' : '#236F3A')
  const successMuted = seed.successMuted ?? (dark ? '#1E3828' : '#E6F4EA')
  const warning = seed.warning ?? (dark ? '#F0C780' : '#804500')
  const danger = seed.danger ?? (dark ? '#FFABAB' : '#A43936')
  const buttonFill = seed.buttonFill ?? seed.accentPrimary
  const buttonHover = seed.buttonHover ?? seed.accentHover
  // Some saturated system accents need a distinct button fill and on-fill color for small text.
  const buttonForeground = seed.buttonFill && !dark ? '#FFFFFF' : seed.accentForeground
  const focus = seed.accentPrimary
  const shadowInk = dark ? '#00000066' : '#16244212'
  const specular = dark ? '#FFFFFF24' : '#FFFFFFC9'
  const sidebarTint = dark ? seed.surfaceTertiary : seed.accentMuted
  return Object.freeze({
    '--xw-sidebar-bg': seed.sidebarBg,
    '--xw-canvas-bg': seed.canvasBg,
    '--xw-surface-primary': seed.surfacePrimary,
    '--xw-surface-secondary': seed.surfaceSecondary,
    '--xw-surface-tertiary': seed.surfaceTertiary,
    '--xw-accent-primary': seed.accentPrimary,
    '--xw-accent-hover': seed.accentHover,
    '--xw-accent-muted': seed.accentMuted,
    '--xw-accent-text': seed.accentText,
    '--xw-accent-foreground': buttonForeground,
    '--xw-button-fill': buttonFill,
    '--xw-button-hover': buttonHover,
    '--xw-border-subtle': seed.borderSubtle,
    '--xw-border-strong': seed.borderStrong,
    '--xw-control-border': seed.controlBorder,
    '--xw-focus-ring': focus,
    '--xw-text-primary': seed.textPrimary,
    '--xw-text-secondary': seed.textSecondary,
    '--xw-text-muted': seed.textMuted,
    '--xw-success': success,
    '--xw-success-muted': successMuted,
    '--xw-warning': warning,
    '--xw-danger': danger,
    '--xw-hover-bg': seed.hoverBg,
    '--xw-radius-card': geometry.card,
    '--xw-radius-control': geometry.control,
    '--xw-radius-chip': geometry.chip,
    '--xw-shadow-ink': shadowInk,
    '--xw-specular': `inset 0 1px 0 ${specular}`,
    '--xw-shadow-card': geometry.shadow,
    '--xw-shadow-raised': '0 10px 28px var(--xw-shadow-ink)',
    '--xw-panel-material': geometry.material ?? 'none',

    '--dsw-alias-bg-base': seed.canvasBg,
    '--dsw-alias-bg-layer-1': seed.surfacePrimary,
    '--dsw-alias-bg-layer-2': seed.surfaceSecondary,
    '--dsw-alias-bg-layer-3': seed.surfaceTertiary,
    '--dsw-alias-bg-overlay': seed.surfaceTertiary,
    '--dsw-alias-brand-primary': seed.accentPrimary,
    '--dsw-alias-button-info-fill': buttonFill,
    '--dsw-alias-button-info-hover': buttonHover,
    '--dsw-alias-button-primary-fill': buttonFill,
    '--dsw-alias-button-primary-hover': buttonHover,
    '--dsw-alias-button-primary-dimmed': seed.accentMuted,
    '--dsw-alias-button-elevated-fill': seed.surfacePrimary,
    '--dsw-alias-button-floating-fill': seed.surfaceSecondary,
    '--dsw-alias-button-floating-hover': seed.hoverBg,
    '--dsw-alias-link': seed.accentText,
    '--dsw-alias-border-l1': seed.borderSubtle,
    '--dsw-alias-border-l2': seed.borderSubtle,
    '--dsw-alias-border-l2-darkmode-thin': seed.borderSubtle,
    '--dsw-alias-border-l3': seed.borderStrong,
    '--dsw-alias-border-l4': seed.borderStrong,
    '--dsw-alias-border-selected': focus,
    '--dsw-alias-label-primary': seed.textPrimary,
    '--dsw-alias-label-secondary': seed.textSecondary,
    '--dsw-alias-label-tertiary': seed.textMuted,
    '--dsw-alias-label-caption': seed.textMuted,
    '--dsw-alias-label-on-color': buttonForeground,
    '--dsw-alias-label-primary-foreground': buttonForeground,
    '--dsw-alias-label-primary-inverted': dark ? seed.surfacePrimary : '#FFFFFF',
    '--dsw-alias-interactive-bg-hover': seed.hoverBg,
    '--dsw-alias-interactive-bg-hover-accent': seed.accentMuted,
    '--dsw-alias-interactive-bg-hover-solid': seed.surfaceTertiary,
    '--dsw-alias-interactive-bg-active': seed.accentMuted,
    '--dsw-alias-state-business-primary': seed.accentText,
    '--dsw-alias-state-business-tertiary': seed.accentMuted,
    '--dsw-alias-state-success-primary': success,
    '--dsw-alias-state-success-tertiary': successMuted,
    '--dsw-alias-state-warn-label': warning,
    '--dsw-alias-state-warn-primary': warning,
    '--dsw-alias-state-error-primary': danger,
    '--dsw-alias-markdown-code-block': seed.surfaceSecondary,
    '--dsw-alias-markdown-code-block-banner': seed.surfaceTertiary,
    '--dsw-alias-markdown-inline-code': seed.surfaceTertiary,
    '--dsw-alias-scrollbar-bg-l1': seed.borderStrong,
    '--dsw-alias-scrollbar-bg-l2': seed.borderStrong,
    '--dsw-alias-scrollbar-hover-l1': seed.controlBorder,
    '--dsw-alias-scrollbar-hover-l2': seed.controlBorder,
    '--dsw-specific-input-major': seed.surfacePrimary,
    '--dsw-specific-sidebar-fill': seed.sidebarBg,
    '--dsw-specific-sidebar-tint': sidebarTint,
    '--dsw-specific-sidebar-wash-top': `color-mix(in srgb, ${sidebarTint} 36%, transparent)`,
    '--dsw-specific-sidebar-wash-top-clear': 'transparent',
    '--dsw-specific-sidebar-wash-bottom': `color-mix(in srgb, ${sidebarTint} 30%, transparent)`,
    '--dsw-specific-sidebar-wash-bottom-clear': 'transparent',
    '--dsw-specific-sidebar-nav-item-active': seed.accentMuted,
    '--dsw-specific-sidebar-nav-item-active-accent': seed.accentMuted,
    '--dsw-specific-sidebar-nav-item-hover': seed.hoverBg,
    '--dsw-focus-ring-color': focus,
  })
}
