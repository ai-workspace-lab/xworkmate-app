/**
 * 3-family extensible Theme Style Templates for @ai-workspace-lab/xworkmate-ui-brand:
 * 1. Minimal / Work (minimal-work)
 * 2. CodeX Style (codex-style)
 * 3. Platform & Adaptive (platform-auto, google-material, windows-fluent, macos-native, ios-glass, android-material)
 *
 * Works strictly at the distro plugin layer over `--xw-*`, `--dsw-*`, and scoped CSS variables
 * without modifying the upstream DeepSeek Harness kernel.
 */
import {
  XWORKMATE_DARK_TOKENS,
  XWORKMATE_LIGHT_TOKENS,
  type BrandThemeTokenPair,
} from './brand-tokens.js'

export type ThemeStyleFamily = 'minimal' | 'codex' | 'platform'
export type ThemeStyleFilterFamily = 'all' | ThemeStyleFamily
export type HostPlatformKind = 'macos' | 'windows' | 'ios' | 'android' | 'linux'

export interface ThemeStyleTemplate {
  readonly id: string
  readonly family: ThemeStyleFamily
  readonly badgeZh: string
  readonly badgeEn: string
  readonly titleZh: string
  readonly titleEn: string
  readonly summaryZh: string
  readonly summaryEn: string
  readonly highlightsZh: readonly string[]
  readonly highlightsEn: readonly string[]
  readonly isAuto?: boolean
  readonly coverImageUrl: string
  readonly lightTokens: Readonly<Record<string, string>>
  readonly darkTokens: Readonly<Record<string, string>>
  readonly styleCss: string
  readonly source?: 'curated' | 'plugin' | 'custom'
  readonly ownerPluginId?: string
}

export interface ThemeStyleFamilyMeta {
  readonly id: ThemeStyleFilterFamily
  readonly labelZh: string
  readonly labelEn: string
}

export interface ThemeStyleFilter {
  readonly family?: ThemeStyleFilterFamily
  readonly query?: string
}

export interface ThemeStyleRegistrySnapshot {
  readonly activeId: string
  readonly effectiveId: string
  readonly hostPlatform: HostPlatformKind
  readonly templates: readonly ThemeStyleTemplate[]
}

export interface ThemeStyleRegistry {
  register(
    input: ThemeStyleTemplate | readonly ThemeStyleTemplate[],
    ownerPluginId?: string,
  ): () => void
  setActiveStyleId(styleId: string): void
  getActiveStyleId(): string
  getEffectiveStyle(): {
    readonly selected: ThemeStyleTemplate
    readonly effective: ThemeStyleTemplate
    readonly hostPlatform: HostPlatformKind
  }
  getSnapshot(): ThemeStyleRegistrySnapshot
  subscribe(listener: () => void): () => void
}

export const THEME_STYLE_STORAGE_KEY = 'xworkmate.brand.theme-style.v1'
export const CUSTOM_THEME_STYLES_STORAGE_KEY = 'xworkmate.brand.custom-themes.v1'

const VALID_FAMILIES: ReadonlySet<ThemeStyleFamily> = new Set(['minimal', 'codex', 'platform'])

export const THEME_STYLE_FAMILIES: readonly ThemeStyleFamilyMeta[] = Object.freeze([
  { id: 'all', labelZh: '全部风格', labelEn: 'All Styles' },
  { id: 'minimal', labelZh: '简约 / 工作', labelEn: 'Minimal / Work' },
  { id: 'codex', labelZh: 'CodeX 风格', labelEn: 'CodeX Style' },
  { id: 'platform', labelZh: '系统与自适应', labelEn: 'OS & Auto' },
])

interface ThemeArtworkPalette {
  readonly bgTop: string
  readonly bgBottom: string
  readonly orbA: string
  readonly orbB: string
  readonly sidebar: string
  readonly card: string
  readonly accent: string
  readonly radius: number
  readonly frosted?: boolean
}

function buildThemeSvgArtwork(palette: ThemeArtworkPalette): string {
  const glassStroke = palette.frosted ? 'rgba(255,255,255,0.58)' : 'rgba(255,255,255,0.24)'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.bgTop}"/>
      <stop offset="100%" stop-color="${palette.bgBottom}"/>
    </linearGradient>
    <radialGradient id="g1" cx="0.25" cy="0.25" r="0.55">
      <stop offset="0%" stop-color="${palette.orbA}" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="${palette.orbA}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="g2" cx="0.82" cy="0.32" r="0.52">
      <stop offset="0%" stop-color="${palette.orbB}" stop-opacity="0.65"/>
      <stop offset="100%" stop-color="${palette.orbB}" stop-opacity="0"/>
    </radialGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="24"/></filter>
  </defs>
  <rect width="640" height="400" fill="url(#bg)"/>
  <ellipse cx="170" cy="110" rx="220" ry="150" fill="url(#g1)" filter="url(#blur)"/>
  <ellipse cx="495" cy="130" rx="210" ry="145" fill="url(#g2)" filter="url(#blur)"/>
  <g transform="translate(86 58)">
    <rect width="468" height="252" rx="${palette.radius}" fill="${palette.card}" fill-opacity="0.84" stroke="${glassStroke}" stroke-width="1.6"/>
    <rect x="14" y="14" width="118" height="224" rx="${Math.max(4, palette.radius - 4)}" fill="${palette.sidebar}" fill-opacity="0.92" stroke="${glassStroke}" stroke-width="1"/>
    <circle cx="32" cy="34" r="7" fill="${palette.accent}"/>
    <rect x="46" y="29" width="64" height="10" rx="5" fill="${palette.accent}" fill-opacity="0.24"/>
    <rect x="24" y="58" width="98" height="22" rx="${Math.max(4, palette.radius - 6)}" fill="${palette.accent}" fill-opacity="0.18"/>
    <rect x="24" y="90" width="84" height="14" rx="5" fill="#94A3B8" fill-opacity="0.24"/>
    <rect x="24" y="114" width="76" height="14" rx="5" fill="#94A3B8" fill-opacity="0.18"/>
    <rect x="148" y="18" width="302" height="130" rx="${Math.max(4, palette.radius - 3)}" fill="${palette.card}" fill-opacity="0.55" stroke="${glassStroke}" stroke-width="1"/>
    <rect x="166" y="38" width="142" height="16" rx="6" fill="${palette.accent}" fill-opacity="0.34"/>
    <rect x="166" y="66" width="248" height="10" rx="5" fill="#94A3B8" fill-opacity="0.26"/>
    <rect x="166" y="86" width="212" height="10" rx="5" fill="#94A3B8" fill-opacity="0.2"/>
    <rect x="166" y="110" width="88" height="24" rx="${Math.max(4, palette.radius - 4)}" fill="${palette.accent}"/>
    <rect x="148" y="162" width="302" height="72" rx="${Math.max(4, palette.radius - 3)}" fill="${palette.sidebar}" fill-opacity="0.72" stroke="${glassStroke}" stroke-width="1"/>
    <circle cx="426" cy="198" r="14" fill="${palette.accent}"/>
  </g>
  <rect x="0" y="258" width="640" height="142" fill="#070D1D" fill-opacity="0.62"/>
</svg>`

  const bytes = new TextEncoder().encode(svg)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return `data:image/svg+xml;base64,${btoa(binary)}`
}

interface PaletteSeed {
  readonly sidebarBg: string
  readonly canvasBg: string
  readonly surfacePrimary: string
  readonly surfaceSecondary: string
  readonly surfaceTertiary: string
  readonly accentPrimary: string
  readonly accentHover: string
  readonly accentMuted: string
  readonly borderSubtle: string
  readonly borderStrong: string
  readonly textPrimary: string
  readonly textSecondary: string
  readonly textMuted: string
  readonly hoverBg: string
  readonly success?: string
  readonly successMuted?: string
  readonly warning?: string
  readonly danger?: string
}

function buildTokenMapFromSeed(seed: PaletteSeed): Readonly<Record<string, string>> {
  return Object.freeze({
    '--xw-sidebar-bg': seed.sidebarBg,
    '--xw-canvas-bg': seed.canvasBg,
    '--xw-surface-primary': seed.surfacePrimary,
    '--xw-surface-secondary': seed.surfaceSecondary,
    '--xw-surface-tertiary': seed.surfaceTertiary,
    '--xw-accent-primary': seed.accentPrimary,
    '--xw-accent-hover': seed.accentHover,
    '--xw-accent-muted': seed.accentMuted,
    '--xw-border-subtle': seed.borderSubtle,
    '--xw-border-strong': seed.borderStrong,
    '--xw-text-primary': seed.textPrimary,
    '--xw-text-secondary': seed.textSecondary,
    '--xw-text-muted': seed.textMuted,
    '--xw-success': seed.success ?? '#34A853',
    '--xw-success-muted': seed.successMuted ?? '#E6F4EA',
    '--xw-warning': seed.warning ?? '#8F4A00',
    '--xw-danger': seed.danger ?? '#C3655C',
    '--xw-hover-bg': seed.hoverBg,
    '--dsw-specific-sidebar-fill': seed.sidebarBg,
    '--dsw-alias-bg-base': seed.canvasBg,
    '--dsw-alias-bg-layer-1': seed.surfacePrimary,
    '--dsw-alias-bg-layer-2': seed.surfaceSecondary,
    '--dsw-alias-bg-layer-3': seed.surfaceTertiary,
    '--dsw-alias-brand-primary': seed.accentPrimary,
    '--dsw-alias-button-info-fill': seed.accentPrimary,
    '--dsw-alias-button-primary-fill': seed.accentPrimary,
    '--dsw-alias-button-primary-hover': seed.accentHover,
    '--dsw-alias-link': seed.accentPrimary,
    '--dsw-alias-border-l1': seed.borderSubtle,
    '--dsw-alias-border-l2': seed.borderSubtle,
    '--dsw-alias-border-l3': seed.borderSubtle,
    '--dsw-alias-border-l4': seed.borderStrong,
    '--dsw-alias-label-primary': seed.textPrimary,
    '--dsw-alias-label-secondary': seed.textSecondary,
    '--dsw-alias-label-tertiary': seed.textMuted,
    '--dsw-alias-state-business-primary': seed.accentPrimary,
    '--dsw-alias-state-business-tertiary': seed.accentMuted,
    '--dsw-specific-sidebar-nav-item-active': seed.accentMuted,
    '--dsw-specific-sidebar-nav-item-active-accent': seed.accentMuted,
    '--dsw-specific-sidebar-nav-item-hover': seed.hoverBg,
  })
}

export const CURATED_THEME_STYLE_TEMPLATES: readonly ThemeStyleTemplate[] = Object.freeze([
  {
    id: 'minimal-work',
    family: 'minimal',
    badgeZh: '简约 / 工作',
    badgeEn: 'Minimal Work',
    titleZh: '简约工作 · Clean Workspace',
    titleEn: 'Minimal Work · Clean Workspace',
    summaryZh: '零干扰高亮工作台配色，柔和蓝白对比与经典三栏留白，适合长时间工程写作与架构排查。',
    summaryEn: 'Zero-distraction workspace palette with crisp contrast and balanced 3-column breathing room.',
    highlightsZh: ['柔和蓝灰层级', '清晰卡片边界', '默认稳定基准'],
    highlightsEn: ['Calm Slate Hierarchy', 'Crisp Card Borders', 'Baseline Clarity'],
    coverImageUrl: buildThemeSvgArtwork({
      bgTop: '#0F172A',
      bgBottom: '#1E3A5F',
      orbA: '#38BDF8',
      orbB: '#60A5FA',
      sidebar: '#F4F6FA',
      card: '#FFFFFF',
      accent: '#0B57D0',
      radius: 14,
    }),
    lightTokens: XWORKMATE_LIGHT_TOKENS,
    darkTokens: XWORKMATE_DARK_TOKENS,
    styleCss: `
html[data-xw-theme-style="minimal-work"] [data-composer-card],
html[data-xw-theme-style="minimal-work"] .xw-panel-card {
  border-radius: 14px;
}`,
    source: 'curated',
  },
  {
    id: 'codex-style',
    family: 'codex',
    badgeZh: 'CodeX 风格',
    badgeEn: 'CodeX Style',
    titleZh: 'CodeX 极客终端 · Precision Mono',
    titleEn: 'CodeX Style · Precision Mono',
    summaryZh: '高对比中性石墨灰与锐利微圆角网格，突出代码块、Diff 与终端执行密度。',
    summaryEn: 'High-contrast graphite surfaces, crisp 8px geometry, and emerald-obsidian precision for code workflows.',
    highlightsZh: ['8px 锐利边角', '中性石墨高对比', '代码阅读优先'],
    highlightsEn: ['Sharp 8px Geometry', 'Graphite Contrast', 'Code-First Density'],
    coverImageUrl: buildThemeSvgArtwork({
      bgTop: '#09090B',
      bgBottom: '#18181B',
      orbA: '#10A37F',
      orbB: '#52525B',
      sidebar: '#141519',
      card: '#1C1E24',
      accent: '#10A37F',
      radius: 8,
    }),
    lightTokens: buildTokenMapFromSeed({
      sidebarBg: '#F4F4F5',
      canvasBg: '#FAFAFA',
      surfacePrimary: '#FFFFFF',
      surfaceSecondary: '#F4F4F5',
      surfaceTertiary: '#E4E4E7',
      accentPrimary: '#111827',
      accentHover: '#27272A',
      accentMuted: '#E4E4E7',
      borderSubtle: '#E4E4E7',
      borderStrong: '#A1A1AA',
      textPrimary: '#09090B',
      textSecondary: '#52525B',
      textMuted: '#71717A',
      hoverBg: '#ECECEF',
      success: '#10A37F',
      successMuted: '#D1FAE5',
    }),
    darkTokens: buildTokenMapFromSeed({
      sidebarBg: '#0D0E11',
      canvasBg: '#090A0D',
      surfacePrimary: '#111318',
      surfaceSecondary: '#181A20',
      surfaceTertiary: '#22252D',
      accentPrimary: '#10A37F',
      accentHover: '#16B990',
      accentMuted: '#123129',
      borderSubtle: '#27272A',
      borderStrong: '#3F3F46',
      textPrimary: '#FAFAFA',
      textSecondary: '#A1A1AA',
      textMuted: '#71717A',
      hoverBg: '#1F222A',
      success: '#10A37F',
      successMuted: '#123129',
    }),
    styleCss: `
html[data-xw-theme-style="codex-style"] [data-composer-card],
html[data-xw-theme-style="codex-style"] .xw-panel-card,
html[data-xw-theme-style="codex-style"] .xw-scenario-card {
  border-radius: 8px;
}
html[data-xw-theme-style="codex-style"] code,
html[data-xw-theme-style="codex-style"] pre,
html[data-xw-theme-style="codex-style"] .xw-scenario-badge {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}`,
    source: 'curated',
  },
  {
    id: 'platform-auto',
    family: 'platform',
    badgeZh: 'Auto 自适应',
    badgeEn: 'Auto Adaptive',
    isAuto: true,
    titleZh: 'Auto 系统自适应 · Smart Native',
    titleEn: 'Auto Adaptive · Host OS Native',
    summaryZh: '自动识别当前宿主环境（macOS / Windows / iOS / Android / Google Web）并切换对应原生系统质感。',
    summaryEn: 'Automatically detects host platform (macOS, Windows, iOS, Android, Google Web) and applies its native look.',
    highlightsZh: ['跨端统一配置', '自动跟随宿主系统', '零手动维护'],
    highlightsEn: ['Cross-Device Sync', 'Auto Host Detection', 'Zero Config'],
    coverImageUrl: buildThemeSvgArtwork({
      bgTop: '#0B1330',
      bgBottom: '#0D4A6B',
      orbA: '#38BDF8',
      orbB: '#34D399',
      sidebar: '#132642',
      card: '#1A3458',
      accent: '#38BDF8',
      radius: 16,
      frosted: true,
    }),
    lightTokens: XWORKMATE_LIGHT_TOKENS,
    darkTokens: XWORKMATE_DARK_TOKENS,
    styleCss: '',
    source: 'curated',
  },
  {
    id: 'google-material',
    family: 'platform',
    badgeZh: 'Google 风格',
    badgeEn: 'Google M3',
    titleZh: 'Google 主题风格 · Material You',
    titleEn: 'Google Style · Material You',
    summaryZh: 'Chrome / Google Workspace 同款胶囊导航与清澈色调层级，卡片圆润通透。',
    summaryEn: 'Material 3 tonal elevation with #0B57D0 workspace accents, pill navigation, and airy spacing.',
    highlightsZh: ['胶囊式高亮导航', 'Workspace 色调面板', '18px 柔和卡片'],
    highlightsEn: ['Pill Navigation', 'Workspace Tones', '18px Soft Cards'],
    coverImageUrl: buildThemeSvgArtwork({
      bgTop: '#0B357A',
      bgBottom: '#164E9E',
      orbA: '#8AB4F8',
      orbB: '#34A853',
      sidebar: '#EDF2FA',
      card: '#FFFFFF',
      accent: '#0B57D0',
      radius: 20,
    }),
    lightTokens: buildTokenMapFromSeed({
      sidebarBg: '#F8FAFD',
      canvasBg: '#FFFFFF',
      surfacePrimary: '#FFFFFF',
      surfaceSecondary: '#F0F4F9',
      surfaceTertiary: '#E1E7F0',
      accentPrimary: '#0B57D0',
      accentHover: '#0842A0',
      accentMuted: '#D3E3FD',
      borderSubtle: '#DFE3E7',
      borderStrong: '#C4C7C5',
      textPrimary: '#1F1F1F',
      textSecondary: '#444746',
      textMuted: '#747775',
      hoverBg: '#E9EEF6',
    }),
    darkTokens: buildTokenMapFromSeed({
      sidebarBg: '#1E1F20',
      canvasBg: '#131314',
      surfacePrimary: '#1E1F20',
      surfaceSecondary: '#282A2C',
      surfaceTertiary: '#333537',
      accentPrimary: '#A8C7FA',
      accentHover: '#D3E3FD',
      accentMuted: '#0842A0',
      borderSubtle: '#333537',
      borderStrong: '#444746',
      textPrimary: '#E3E3E3',
      textSecondary: '#C4C7C5',
      textMuted: '#8E918F',
      hoverBg: '#2D2F31',
    }),
    styleCss: `
html[data-xw-theme-style="google-material"] .xw-panel-card,
html[data-xw-theme-style="google-material"] [data-composer-card] {
  border-radius: 20px;
}
html[data-xw-theme-style="google-material"] .xw-chip-btn,
html[data-xw-theme-style="google-material"] .xw-scenario-btn-primary {
  border-radius: 999px;
}`,
    source: 'curated',
  },
  {
    id: 'windows-fluent',
    family: 'platform',
    badgeZh: 'Windows 风格',
    badgeEn: 'Windows Fluent',
    titleZh: 'Windows 主题风格 · Fluent Mica',
    titleEn: 'Windows Style · Fluent Mica',
    summaryZh: 'Windows 11 Mica 云母底层质感、6px 克制微圆角与 #0067C0 现代系统高光描边。',
    summaryEn: 'Windows 11 Mica surface tint, crisp 6px geometry, and Fluent Azure specular strokes.',
    highlightsZh: ['Mica 云母分层底色', '6px 克制微圆角', 'Fluent 亮边描框'],
    highlightsEn: ['Mica Surface', 'Crisp 6px Corners', 'Fluent Highlights'],
    coverImageUrl: buildThemeSvgArtwork({
      bgTop: '#08264A',
      bgBottom: '#0F4C81',
      orbA: '#60CDFF',
      orbB: '#0078D4',
      sidebar: '#EFF4F9',
      card: '#FFFFFF',
      accent: '#0067C0',
      radius: 8,
    }),
    lightTokens: buildTokenMapFromSeed({
      sidebarBg: '#F3F3F3',
      canvasBg: '#F9F9F9',
      surfacePrimary: '#FFFFFF',
      surfaceSecondary: '#F3F3F3',
      surfaceTertiary: '#E5E5E5',
      accentPrimary: '#0067C0',
      accentHover: '#005A9E',
      accentMuted: '#DCEEFF',
      borderSubtle: '#E5E5E5',
      borderStrong: '#CCCCCC',
      textPrimary: '#1A1A1A',
      textSecondary: '#5D5D5D',
      textMuted: '#8A8A8A',
      hoverBg: '#EAEAEA',
    }),
    darkTokens: buildTokenMapFromSeed({
      sidebarBg: '#202020',
      canvasBg: '#191919',
      surfacePrimary: '#242424',
      surfaceSecondary: '#2D2D2D',
      surfaceTertiary: '#373737',
      accentPrimary: '#60CDFF',
      accentHover: '#99E1FF',
      accentMuted: '#003E73',
      borderSubtle: '#353535',
      borderStrong: '#4A4A4A',
      textPrimary: '#FFFFFF',
      textSecondary: '#C8C8C8',
      textMuted: '#9A9A9A',
      hoverBg: '#323232',
    }),
    styleCss: `
html[data-xw-theme-style="windows-fluent"] .xw-panel-card,
html[data-xw-theme-style="windows-fluent"] [data-composer-card] {
  border-radius: 8px;
}
html[data-xw-theme-style="windows-fluent"] .xw-chip-btn,
html[data-xw-theme-style="windows-fluent"] .xw-scenario-btn-primary {
  border-radius: 6px;
}`,
    source: 'curated',
  },
  {
    id: 'macos-native',
    family: 'platform',
    badgeZh: 'macOS 风格',
    badgeEn: 'macOS Aqua',
    titleZh: 'macOS 主题风格 · Aqua Vibrancy',
    titleEn: 'macOS Style · Aqua Vibrancy',
    summaryZh: '苹果桌面半透明侧栏通透质感、12px 超椭圆卡片与 System Blue 精密排布。',
    summaryEn: 'Translucent macOS sidebar vibrancy, 12px squircle cards, and crisp System Blue accents.',
    highlightsZh: ['半透明毛玻璃侧栏', 'Apple Blue 焦点色', '细腻发丝分割线'],
    highlightsEn: ['Sidebar Vibrancy', 'System Blue Accent', 'Hairline Dividers'],
    coverImageUrl: buildThemeSvgArtwork({
      bgTop: '#0E1C36',
      bgBottom: '#1F3A68',
      orbA: '#0A84FF',
      orbB: '#64D2FF',
      sidebar: '#EAECEF',
      card: '#FFFFFF',
      accent: '#007AFF',
      radius: 12,
      frosted: true,
    }),
    lightTokens: buildTokenMapFromSeed({
      sidebarBg: 'rgba(242, 244, 248, 0.86)',
      canvasBg: '#FFFFFF',
      surfacePrimary: '#FFFFFF',
      surfaceSecondary: '#F5F6F8',
      surfaceTertiary: '#E8EAF0',
      accentPrimary: '#007AFF',
      accentHover: '#0062CC',
      accentMuted: '#E0F0FF',
      borderSubtle: '#E2E4EA',
      borderStrong: '#C7CAD1',
      textPrimary: '#1D1D1F',
      textSecondary: '#6E6E73',
      textMuted: '#8E8E93',
      hoverBg: '#E8ECF4',
    }),
    darkTokens: buildTokenMapFromSeed({
      sidebarBg: 'rgba(28, 31, 38, 0.84)',
      canvasBg: '#16181D',
      surfacePrimary: '#1F2229',
      surfaceSecondary: '#272B33',
      surfaceTertiary: '#313640',
      accentPrimary: '#0A84FF',
      accentHover: '#409CFF',
      accentMuted: '#0A3566',
      borderSubtle: '#2F343E',
      borderStrong: '#434A57',
      textPrimary: '#F5F5F7',
      textSecondary: '#AEAEB2',
      textMuted: '#8E8E93',
      hoverBg: '#2C313B',
    }),
    styleCss: `
html[data-xw-theme-style="macos-native"] aside,
html[data-xw-theme-style="macos-native"] [class*="sidebar"] {
  backdrop-filter: blur(18px) saturate(160%);
}
html[data-xw-theme-style="macos-native"] .xw-panel-card,
html[data-xw-theme-style="macos-native"] [data-composer-card] {
  border-radius: 12px;
}`,
    source: 'curated',
  },
  {
    id: 'ios-glass',
    family: 'platform',
    badgeZh: 'iOS 玻璃主题',
    badgeEn: 'iOS Liquid Glass',
    titleZh: 'iOS 玻璃主题 · Liquid Glass',
    titleEn: 'iOS Glass · Liquid Glass',
    summaryZh: '流光半透明液态玻璃卡片、20px 柔和圆角与高光内描边，桌面端与 iPhone 同步一致。',
    summaryEn: 'Luminous Liquid Glass frosted panels, 20px plush corners, and specular highlights matching iOS.',
    highlightsZh: ['20px 液态玻璃圆角', '22px 背景通透模糊', '移动端同款手感'],
    highlightsEn: ['20px Glass Radii', '22px Backdrop Blur', 'iPhone 16e Parity'],
    coverImageUrl: buildThemeSvgArtwork({
      bgTop: '#0F2557',
      bgBottom: '#164E8A',
      orbA: '#38BDF8',
      orbB: '#A78BFA',
      sidebar: 'rgba(235, 245, 255, 0.72)',
      card: 'rgba(255, 255, 255, 0.78)',
      accent: '#007AFF',
      radius: 20,
      frosted: true,
    }),
    lightTokens: buildTokenMapFromSeed({
      sidebarBg: 'rgba(241, 246, 255, 0.76)',
      canvasBg: '#F3F7FD',
      surfacePrimary: 'rgba(255, 255, 255, 0.80)',
      surfaceSecondary: 'rgba(239, 245, 255, 0.78)',
      surfaceTertiary: 'rgba(222, 234, 252, 0.85)',
      accentPrimary: '#007AFF',
      accentHover: '#0062CC',
      accentMuted: 'rgba(0, 122, 255, 0.14)',
      borderSubtle: 'rgba(148, 163, 184, 0.34)',
      borderStrong: 'rgba(100, 116, 139, 0.45)',
      textPrimary: '#0F172A',
      textSecondary: '#475569',
      textMuted: '#64748B',
      hoverBg: 'rgba(226, 236, 252, 0.82)',
    }),
    darkTokens: buildTokenMapFromSeed({
      sidebarBg: 'rgba(17, 25, 44, 0.78)',
      canvasBg: '#0B1222',
      surfacePrimary: 'rgba(22, 32, 54, 0.78)',
      surfaceSecondary: 'rgba(30, 44, 72, 0.76)',
      surfaceTertiary: 'rgba(42, 60, 96, 0.82)',
      accentPrimary: '#38BDF8',
      accentHover: '#7DD3FC',
      accentMuted: 'rgba(56, 189, 248, 0.18)',
      borderSubtle: 'rgba(148, 163, 184, 0.24)',
      borderStrong: 'rgba(148, 163, 184, 0.40)',
      textPrimary: '#F8FAFC',
      textSecondary: '#CBD5E1',
      textMuted: '#94A3B8',
      hoverBg: 'rgba(51, 65, 95, 0.65)',
    }),
    styleCss: `
html[data-xw-theme-style="ios-glass"] .xw-panel-card,
html[data-xw-theme-style="ios-glass"] [data-composer-card],
html[data-xw-theme-style="ios-glass"] .xw-bot-team-panel .xw-panel-card {
  backdrop-filter: blur(22px) saturate(185%);
  border-radius: 20px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.32), 0 8px 24px rgba(15, 23, 42, 0.08);
}`,
    source: 'curated',
  },
  {
    id: 'android-material',
    family: 'platform',
    badgeZh: 'Android 系统主题',
    badgeEn: 'Android Dynamic',
    titleZh: 'Android 系统主题 · Material Dynamic',
    titleEn: 'Android Style · Material Dynamic',
    summaryZh: 'Material You 动态取色容器感（清雅松石绿与暖灰表面），圆润舒适的触控反馈。',
    summaryEn: 'Material You Dynamic tonal surfaces in crisp sage-emerald with generous touch-friendly radii.',
    highlightsZh: ['Material 动态色调', '松石绿主视觉', '大圆角触控控件'],
    highlightsEn: ['Dynamic Sage Tones', 'Expressive Emerald', 'Touch-Ready Radii'],
    coverImageUrl: buildThemeSvgArtwork({
      bgTop: '#062C22',
      bgBottom: '#0E5542',
      orbA: '#6DD5A6',
      orbB: '#34D399',
      sidebar: '#E8F2EC',
      card: '#F9FCFA',
      accent: '#006C4C',
      radius: 18,
    }),
    lightTokens: buildTokenMapFromSeed({
      sidebarBg: '#EEF5F0',
      canvasBg: '#F7FAF7',
      surfacePrimary: '#FFFFFF',
      surfaceSecondary: '#E7F0EA',
      surfaceTertiary: '#D6E6DC',
      accentPrimary: '#006C4C',
      accentHover: '#005239',
      accentMuted: '#BFEBD6',
      borderSubtle: '#D6E0D9',
      borderStrong: '#B5C4BA',
      textPrimary: '#191C1A',
      textSecondary: '#404943',
      textMuted: '#707973',
      hoverBg: '#E1ECE5',
      success: '#006C4C',
      successMuted: '#BFEBD6',
    }),
    darkTokens: buildTokenMapFromSeed({
      sidebarBg: '#161D19',
      canvasBg: '#0F1512',
      surfacePrimary: '#19211D',
      surfaceSecondary: '#222C26',
      surfaceTertiary: '#2C3831',
      accentPrimary: '#6DD5A6',
      accentHover: '#8BE2BA',
      accentMuted: '#004D36',
      borderSubtle: '#2D3831',
      borderStrong: '#404E45',
      textPrimary: '#E1E3DF',
      textSecondary: '#BFC9C2',
      textMuted: '#89938D',
      hoverBg: '#26322B',
      success: '#6DD5A6',
      successMuted: '#004D36',
    }),
    styleCss: `
html[data-xw-theme-style="android-material"] .xw-panel-card,
html[data-xw-theme-style="android-material"] [data-composer-card] {
  border-radius: 18px;
}
html[data-xw-theme-style="android-material"] .xw-chip-btn,
html[data-xw-theme-style="android-material"] .xw-scenario-btn-primary {
  border-radius: 999px;
}`,
    source: 'curated',
  },
])

export function detectHostPlatform(env?: {
  readonly userAgent?: string
  readonly platform?: string
  readonly maxTouchPoints?: number
}): HostPlatformKind {
  const nav =
    env ??
    (typeof navigator !== 'undefined'
      ? {
          userAgent: navigator.userAgent,
          platform: navigator.platform,
          maxTouchPoints: navigator.maxTouchPoints,
        }
      : undefined)
  if (!nav) return 'macos'

  const ua = (nav.userAgent ?? '').toLowerCase()
  const plat = (nav.platform ?? '').toLowerCase()
  const touchPoints = nav.maxTouchPoints ?? 0

  if (/android/.test(ua)) return 'android'
  if (/iphone|ipad|ipod/.test(ua) || (/mac/.test(plat) && touchPoints > 1)) return 'ios'
  if (/win/.test(ua) || /win/.test(plat)) return 'windows'
  if (/mac/.test(ua) || /mac/.test(plat)) return 'macos'
  return 'linux'
}

export function resolveAutoThemeTemplateId(platform: HostPlatformKind): string {
  switch (platform) {
    case 'macos':
      return 'macos-native'
    case 'windows':
      return 'windows-fluent'
    case 'ios':
      return 'ios-glass'
    case 'android':
      return 'android-material'
    case 'linux':
      return 'google-material'
  }
}

export function resolveEffectiveThemeTemplate(
  selectedId: string,
  templates: readonly ThemeStyleTemplate[] = CURATED_THEME_STYLE_TEMPLATES,
  hostPlatform: HostPlatformKind = detectHostPlatform(),
): {
  readonly selected: ThemeStyleTemplate
  readonly effective: ThemeStyleTemplate
  readonly hostPlatform: HostPlatformKind
} {
  const defaultTemplate = templates[0] ?? CURATED_THEME_STYLE_TEMPLATES[0]
  const selected = templates.find((item) => item.id === selectedId) ?? defaultTemplate
  if (!selected.isAuto) {
    return { selected, effective: selected, hostPlatform }
  }
  const targetId = resolveAutoThemeTemplateId(hostPlatform)
  const effective = templates.find((item) => item.id === targetId) ?? defaultTemplate
  return { selected, effective, hostPlatform }
}

export function mergeThemeStyleTemplates(
  curated: readonly ThemeStyleTemplate[],
  custom: readonly ThemeStyleTemplate[],
  pluginTemplates: readonly ThemeStyleTemplate[] = [],
): readonly ThemeStyleTemplate[] {
  const overrideById = new Map<string, ThemeStyleTemplate>()
  for (const item of pluginTemplates) {
    overrideById.set(item.id, { ...item, source: 'plugin' })
  }
  for (const item of custom) {
    overrideById.set(item.id, { ...item, source: 'custom' })
  }

  const merged: ThemeStyleTemplate[] = []
  const seen = new Set<string>()
  for (const item of curated) {
    seen.add(item.id)
    merged.push(overrideById.get(item.id) ?? item)
  }
  for (const item of pluginTemplates) {
    if (!seen.has(item.id)) {
      seen.add(item.id)
      merged.push(overrideById.get(item.id) ?? { ...item, source: 'plugin' })
    }
  }
  for (const item of custom) {
    if (!seen.has(item.id)) {
      seen.add(item.id)
      merged.push(overrideById.get(item.id) ?? { ...item, source: 'custom' })
    }
  }
  return merged
}

export function filterThemeStyleTemplates(
  templates: readonly ThemeStyleTemplate[],
  filter: ThemeStyleFilter,
): readonly ThemeStyleTemplate[] {
  const family = filter.family ?? 'all'
  const query = (filter.query ?? '').trim().toLowerCase()
  return templates.filter((item) => {
    if (family !== 'all' && item.family !== family) return false
    if (!query) return true
    const fields = [
      item.id,
      item.family,
      item.badgeZh,
      item.badgeEn,
      item.titleZh,
      item.titleEn,
      item.summaryZh,
      item.summaryEn,
      ...item.highlightsZh,
      ...item.highlightsEn,
    ]
    return fields.some((field) => field.toLowerCase().includes(query))
  })
}

const DSW_OVERRIDE_KEYS: readonly string[] = [
  '--dsw-alias-bg-base',
  '--dsw-alias-bg-layer-1',
  '--dsw-alias-bg-layer-2',
  '--dsw-alias-border-l1',
  '--dsw-alias-border-l2',
  '--dsw-alias-brand-primary',
  '--dsw-alias-label-primary',
  '--dsw-alias-label-secondary',
]

export function buildThemeStyleOverrides(
  template: Pick<ThemeStyleTemplate, 'lightTokens' | 'darkTokens'>,
): Readonly<Record<string, BrandThemeTokenPair>> {
  const entries: Record<string, BrandThemeTokenPair> = {}
  for (const key of DSW_OVERRIDE_KEYS) {
    const light = template.lightTokens[key] ?? XWORKMATE_LIGHT_TOKENS[key]
    const dark = template.darkTokens[key] ?? XWORKMATE_DARK_TOKENS[key] ?? light
    if (light) {
      entries[key] = Object.freeze({ light, dark })
    }
  }
  return Object.freeze(entries)
}

export function buildThemeStyleCssText(template: ThemeStyleTemplate): string {
  const formatEntries = (tokens: Readonly<Record<string, string>>): string =>
    Object.entries(tokens)
      .map(([name, value]) => `  ${name}: ${value};`)
      .join('\n')

  return [
    `:root, body {\n${formatEntries(template.lightTokens)}\n}`,
    `body[data-ds-dark-theme], [data-xw-theme="dark"] {\n${formatEntries(template.darkTokens)}\n}`,
    template.styleCss,
  ]
    .filter((block) => block.trim().length > 0)
    .join('\n\n')
}

function sanitizeThemeCoverUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  const lower = trimmed.toLowerCase()
  if (lower.startsWith('https://') || lower.startsWith('http://') || lower.startsWith('data:image/')) {
    if (/[\r\n"()]/.test(trimmed)) return undefined
    return trimmed
  }
  return undefined
}

export type ParseCustomThemeResult =
  | { readonly ok: true; readonly templates: readonly ThemeStyleTemplate[] }
  | { readonly ok: false; readonly error: string }

export function parseCustomThemeStyleTemplates(rawJson: string): ParseCustomThemeResult {
  const trimmed = rawJson.trim()
  if (!trimmed) {
    return { ok: false, error: '请输入主题风格 JSON（单个对象或数组）。' }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch (error) {
    return {
      ok: false,
      error: `JSON 解析失败：${error instanceof Error ? error.message : String(error)}`,
    }
  }
  const items = Array.isArray(parsed) ? parsed : [parsed]
  if (items.length === 0) {
    return { ok: false, error: '主题模板数组不能为空。' }
  }

  const templates: ThemeStyleTemplate[] = []
  const seen = new Set<string>()
  for (let i = 0; i < items.length; i += 1) {
    const entry = items[i]
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { ok: false, error: `第 ${i + 1} 项必须是 JSON 对象。` }
    }
    const record = entry as Record<string, unknown>
    const id = typeof record.id === 'string' ? record.id.trim() : ''
    const titleZh =
      (typeof record.titleZh === 'string' && record.titleZh.trim()) ||
      (typeof record.titleEn === 'string' && record.titleEn.trim()) ||
      ''
    if (!id) return { ok: false, error: `第 ${i + 1} 项缺少非空 id。` }
    if (!titleZh) return { ok: false, error: `主题 "${id}" 缺少 titleZh 或 titleEn。` }
    if (seen.has(id)) return { ok: false, error: `存在重复主题 id："${id}"。` }
    seen.add(id)

    const rawCover = record.coverImageUrl
    const customCover = sanitizeThemeCoverUrl(rawCover)
    if (typeof rawCover === 'string' && rawCover.trim().length > 0 && !customCover) {
      return { ok: false, error: `主题 "${id}" 的 coverImageUrl 仅允许 https://、http:// 或 data:image/。` }
    }

    const familyRaw = typeof record.family === 'string' ? (record.family.trim() as ThemeStyleFamily) : 'minimal'
    const family: ThemeStyleFamily = VALID_FAMILIES.has(familyRaw) ? familyRaw : 'minimal'
    const accent = typeof record.accentColor === 'string' && record.accentColor.trim() ? record.accentColor.trim() : '#0B57D0'

    const lightOverride =
      record.lightTokens && typeof record.lightTokens === 'object' && !Array.isArray(record.lightTokens)
        ? (record.lightTokens as Record<string, string>)
        : {}
    const darkOverride =
      record.darkTokens && typeof record.darkTokens === 'object' && !Array.isArray(record.darkTokens)
        ? (record.darkTokens as Record<string, string>)
        : {}

    const lightTokens: Readonly<Record<string, string>> = Object.freeze({
      ...XWORKMATE_LIGHT_TOKENS,
      '--xw-accent-primary': accent,
      '--dsw-alias-brand-primary': accent,
      '--dsw-alias-button-primary-fill': accent,
      ...lightOverride,
    })
    const darkTokens: Readonly<Record<string, string>> = Object.freeze({
      ...XWORKMATE_DARK_TOKENS,
      '--xw-accent-primary': accent,
      '--dsw-alias-brand-primary': accent,
      '--dsw-alias-button-primary-fill': accent,
      ...darkOverride,
    })

    const titleEn = (typeof record.titleEn === 'string' && record.titleEn.trim()) || titleZh
    const summaryZh =
      (typeof record.summaryZh === 'string' && record.summaryZh.trim()) ||
      (typeof record.summaryEn === 'string' && record.summaryEn.trim()) ||
      titleZh
    const summaryEn = (typeof record.summaryEn === 'string' && record.summaryEn.trim()) || summaryZh

    templates.push({
      id,
      family,
      badgeZh: (typeof record.badgeZh === 'string' && record.badgeZh.trim()) || '自定义主题',
      badgeEn: (typeof record.badgeEn === 'string' && record.badgeEn.trim()) || 'Custom',
      titleZh,
      titleEn,
      summaryZh,
      summaryEn,
      highlightsZh: Array.isArray(record.highlightsZh)
        ? record.highlightsZh.filter((v): v is string => typeof v === 'string')
        : ['自定义配色'],
      highlightsEn: Array.isArray(record.highlightsEn)
        ? record.highlightsEn.filter((v): v is string => typeof v === 'string')
        : ['Custom Palette'],
      coverImageUrl:
        customCover ??
        buildThemeSvgArtwork({
          bgTop: '#0F172A',
          bgBottom: '#1E293B',
          orbA: accent,
          orbB: '#38BDF8',
          sidebar: lightTokens['--xw-sidebar-bg'] ?? '#F4F6FA',
          card: lightTokens['--xw-surface-primary'] ?? '#FFFFFF',
          accent,
          radius: 14,
        }),
      lightTokens,
      darkTokens,
      styleCss: typeof record.styleCss === 'string' ? record.styleCss : '',
      source: 'custom',
    })
  }
  return { ok: true, templates }
}

interface SerializedThemeStyleTemplate {
  readonly id: string
  readonly family: ThemeStyleFamily
  readonly badgeZh: string
  readonly badgeEn: string
  readonly titleZh: string
  readonly titleEn: string
  readonly summaryZh: string
  readonly summaryEn: string
  readonly highlightsZh: readonly string[]
  readonly highlightsEn: readonly string[]
  readonly accentColor: string
  readonly lightTokens: Readonly<Record<string, string>>
  readonly darkTokens: Readonly<Record<string, string>>
  readonly styleCss: string
  readonly coverImageUrl: string
}

function toSerializableThemeTemplate(template: ThemeStyleTemplate): SerializedThemeStyleTemplate {
  return {
    id: template.id,
    family: template.family,
    badgeZh: template.badgeZh,
    badgeEn: template.badgeEn,
    titleZh: template.titleZh,
    titleEn: template.titleEn,
    summaryZh: template.summaryZh,
    summaryEn: template.summaryEn,
    highlightsZh: [...template.highlightsZh],
    highlightsEn: [...template.highlightsEn],
    accentColor: template.lightTokens['--xw-accent-primary'] ?? '#0B57D0',
    lightTokens: { ...template.lightTokens },
    darkTokens: { ...template.darkTokens },
    styleCss: template.styleCss,
    coverImageUrl: template.coverImageUrl,
  }
}

/**
 * Serialize one or multiple theme templates into portable JSON compatible with
 * `parseCustomThemeStyleTemplates` for export and sharing.
 */
export function serializeThemeStyleTemplates(
  input: ThemeStyleTemplate | readonly ThemeStyleTemplate[],
): string {
  if (Array.isArray(input)) {
    return JSON.stringify(input.map(toSerializableThemeTemplate), null, 2)
  }
  return JSON.stringify(toSerializableThemeTemplate(input as ThemeStyleTemplate), null, 2)
}

function getSafeStorage(storage?: Pick<Storage, 'getItem' | 'setItem'> | null): Pick<Storage, 'getItem' | 'setItem'> | null {
  if (storage !== undefined) return storage
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch (error) {
    console.warn('[xworkmate-ui-brand] Unable to access localStorage for theme styles:', error)
    return null
  }
}

export function readActiveThemeStyleId(storage?: Pick<Storage, 'getItem'> | null): string {
  const target = storage !== undefined ? storage : getSafeStorage(undefined)
  if (!target) return 'minimal-work'
  try {
    const val = target.getItem(THEME_STYLE_STORAGE_KEY)?.trim()
    return val || 'minimal-work'
  } catch (error) {
    console.warn('[xworkmate-ui-brand] Failed reading active theme style id:', error)
    return 'minimal-work'
  }
}

export function writeActiveThemeStyleId(
  styleId: string,
  storage?: Pick<Storage, 'setItem'> | null,
): boolean {
  const target = storage !== undefined ? storage : getSafeStorage(undefined)
  if (!target) return false
  try {
    target.setItem(THEME_STYLE_STORAGE_KEY, styleId.trim() || 'minimal-work')
    return true
  } catch (error) {
    console.warn('[xworkmate-ui-brand] Failed saving active theme style id:', error)
    return false
  }
}

export function readCustomThemeStyleTemplates(
  storage?: Pick<Storage, 'getItem'> | null,
): readonly ThemeStyleTemplate[] {
  const target = storage !== undefined ? storage : getSafeStorage(undefined)
  if (!target) return []
  try {
    const raw = target.getItem(CUSTOM_THEME_STYLES_STORAGE_KEY)
    if (!raw || !raw.trim()) return []
    const parsed = parseCustomThemeStyleTemplates(raw)
    if (!parsed.ok) {
      console.warn('[xworkmate-ui-brand] Ignoring malformed custom theme styles:', parsed.error)
      return []
    }
    return parsed.templates
  } catch (error) {
    console.warn('[xworkmate-ui-brand] Failed reading custom theme styles:', error)
    return []
  }
}

export function writeCustomThemeStyleTemplates(
  templates: readonly ThemeStyleTemplate[],
  storage?: Pick<Storage, 'setItem'> | null,
): boolean {
  const target = storage !== undefined ? storage : getSafeStorage(undefined)
  if (!target) return false
  try {
    target.setItem(CUSTOM_THEME_STYLES_STORAGE_KEY, JSON.stringify(templates))
    return true
  } catch (error) {
    console.warn('[xworkmate-ui-brand] Failed saving custom theme styles:', error)
    return false
  }
}

export function createXWorkmateThemeStyleRegistry(
  curated: readonly ThemeStyleTemplate[] = CURATED_THEME_STYLE_TEMPLATES,
  initialActiveId = 'minimal-work',
  hostPlatform: HostPlatformKind = detectHostPlatform(),
): ThemeStyleRegistry {
  const entries = new Map<symbol, readonly ThemeStyleTemplate[]>()
  const listeners = new Set<() => void>()
  let activeId = initialActiveId
  let cachedTemplates: readonly ThemeStyleTemplate[] = Object.freeze([...curated])
  let cachedSnapshot: ThemeStyleRegistrySnapshot = Object.freeze({
    activeId,
    effectiveId: resolveEffectiveThemeTemplate(activeId, cachedTemplates, hostPlatform).effective.id,
    hostPlatform,
    templates: cachedTemplates,
  })

  const rebuild = (): void => {
    const pluginList: ThemeStyleTemplate[] = []
    for (const batch of entries.values()) {
      pluginList.push(...batch)
    }
    cachedTemplates = Object.freeze(mergeThemeStyleTemplates(curated, [], pluginList))
    const resolved = resolveEffectiveThemeTemplate(activeId, cachedTemplates, hostPlatform)
    cachedSnapshot = Object.freeze({
      activeId: resolved.selected.id,
      effectiveId: resolved.effective.id,
      hostPlatform,
      templates: cachedTemplates,
    })
  }

  const notify = (): void => {
    for (const listener of Array.from(listeners)) {
      listener()
    }
  }

  return {
    register(input, ownerPluginId) {
      const token = Symbol('xworkmate-theme-style')
      const list = Array.isArray(input) ? input : [input]
      const stamped = Object.freeze(
        list.map((item) => ({
          ...item,
          source: 'plugin' as const,
          ...(ownerPluginId ? { ownerPluginId } : item.ownerPluginId ? { ownerPluginId: item.ownerPluginId } : {}),
        })),
      )
      entries.set(token, stamped)
      rebuild()
      notify()

      let disposed = false
      return () => {
        if (disposed) return
        disposed = true
        entries.delete(token)
        rebuild()
        notify()
      }
    },
    setActiveStyleId(styleId) {
      const next = styleId.trim() || 'minimal-work'
      if (next === activeId) return
      activeId = next
      rebuild()
      notify()
    },
    getActiveStyleId: () => cachedSnapshot.activeId,
    getEffectiveStyle: () => resolveEffectiveThemeTemplate(activeId, cachedTemplates, hostPlatform),
    getSnapshot: () => cachedSnapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
