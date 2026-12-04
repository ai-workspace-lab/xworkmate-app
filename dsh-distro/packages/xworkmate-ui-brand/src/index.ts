/**
 * @ai-workspace-lab/xworkmate-ui-brand
 *
 * Host entry and shared brand metadata / CSS token exports.
 */
export {
  XWORKMATE_BRAND_METADATA,
  XWORKMATE_LIGHT_TOKENS,
  XWORKMATE_DARK_TOKENS,
  XWORKMATE_THEME_OVERRIDES,
  getBrandTokens,
  buildBrandCssText,
} from './brand-tokens.js'
export type {
  BrandColorScheme,
  BrandMetadata,
  BrandThemeTokenPair,
} from './brand-tokens.js'
export {
  XWorkmateBrandMark,
  XWorkmateBrandName,
  type BrandMarkProps,
  type BrandNameProps,
} from './brand-mark.js'
export {
  THEME_STYLE_STORAGE_KEY,
  CUSTOM_THEME_STYLES_STORAGE_KEY,
  THEME_STYLE_FAMILIES,
  CURATED_THEME_STYLE_TEMPLATES,
  detectHostPlatform,
  resolveAutoThemeTemplateId,
  resolveEffectiveThemeTemplate,
  mergeThemeStyleTemplates,
  filterThemeStyleTemplates,
  buildThemeStyleOverrides,
  buildThemeStyleCssText,
  parseCustomThemeStyleTemplates,
  readActiveThemeStyleId,
  writeActiveThemeStyleId,
  readCustomThemeStyleTemplates,
  writeCustomThemeStyleTemplates,
  createXWorkmateThemeStyleRegistry,
} from './theme-templates.js'
export type {
  ThemeStyleFamily,
  ThemeStyleFilterFamily,
  HostPlatformKind,
  ThemeStyleTemplate,
  ThemeStyleFamilyMeta,
  ThemeStyleFilter,
  ThemeStyleRegistrySnapshot,
  ThemeStyleRegistry,
  ParseCustomThemeResult,
} from './theme-templates.js'
export {
  ThemeStyleCatalogSection,
  UnifiedAppearancePanel,
} from './theme-studio-view.js'
export type {
  AppearanceColorPreference,
  ThemeStyleCatalogSectionProps,
  UnifiedAppearancePanelProps,
} from './theme-studio-view.js'

/** Host plugin body — browser presentation ships via exports["./client"]. */
export function apply(): void {}
