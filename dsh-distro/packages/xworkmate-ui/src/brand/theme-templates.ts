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
  XWORKMATE_THEME_OVERRIDES,
  type BrandThemeTokenPair,
} from './brand-tokens.js'
import { buildCustomCover } from './theme-artwork.js'
import { CURATED_THEME_STYLE_TEMPLATES } from './curated-themes.js'

export { CURATED_THEME_STYLE_TEMPLATES } from './curated-themes.js'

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
  setCustomTemplates?(templates: readonly ThemeStyleTemplate[]): void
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

const DSW_OVERRIDE_KEYS = Object.keys(XWORKMATE_THEME_OVERRIDES)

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
      '--xw-button-fill': accent,
      '--xw-button-hover': accent,
      '--xw-focus-ring': accent,
      '--dsw-focus-ring-color': accent,
      '--dsw-alias-brand-primary': accent,
      '--dsw-alias-button-info-fill': accent,
      '--dsw-alias-button-info-hover': accent,
      '--dsw-alias-button-primary-fill': accent,
      ...lightOverride,
    })
    const darkTokens: Readonly<Record<string, string>> = Object.freeze({
      ...XWORKMATE_DARK_TOKENS,
      '--xw-accent-primary': accent,
      '--xw-button-fill': accent,
      '--xw-button-hover': accent,
      '--xw-focus-ring': accent,
      '--dsw-focus-ring-color': accent,
      '--dsw-alias-brand-primary': accent,
      '--dsw-alias-button-info-fill': accent,
      '--dsw-alias-button-info-hover': accent,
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
      ...(typeof record.isAuto === 'boolean' ? { isAuto: record.isAuto } : {}),
      coverImageUrl: customCover ?? buildCustomCover(accent),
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
  readonly isAuto?: boolean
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
    isAuto: template.isAuto,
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
  initialCustomTemplates: readonly ThemeStyleTemplate[] = [],
): ThemeStyleRegistry {
  const entries = new Map<symbol, readonly ThemeStyleTemplate[]>()
  const listeners = new Set<() => void>()
  let activeId = initialActiveId
  let customTemplates = initialCustomTemplates
  let cachedTemplates: readonly ThemeStyleTemplate[]
  let cachedSnapshot: ThemeStyleRegistrySnapshot

  const rebuild = (): void => {
    const pluginList: ThemeStyleTemplate[] = []
    for (const batch of entries.values()) {
      pluginList.push(...batch)
    }
    cachedTemplates = Object.freeze(mergeThemeStyleTemplates(curated, customTemplates, pluginList))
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

  rebuild()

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
    setCustomTemplates(templates) {
      customTemplates = templates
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
