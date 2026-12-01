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

/** Host plugin body — browser presentation ships via exports["./client"]. */
export function apply(): void {}
