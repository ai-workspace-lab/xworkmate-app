/**
 * @ai-workspace-lab/xworkmate-ui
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
  serializeThemeStyleTemplates,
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
export { ThemeStyleCatalogSection } from './theme-studio-view.js'
export type { ThemeStyleCatalogSectionProps } from './theme-studio-view.js'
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

/** Host plugin body — browser presentation ships via exports["./client"]. */
export function apply(): void {}
