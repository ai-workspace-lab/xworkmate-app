import { describe, expect, it, vi, afterEach } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  CURATED_THEME_STYLE_TEMPLATES,
  CUSTOM_THEME_STYLES_STORAGE_KEY,
  THEME_STYLE_FAMILIES,
  THEME_STYLE_STORAGE_KEY,
  ThemeStyleCatalogSection,
  XWORKMATE_LIGHT_TOKENS,
  buildThemeStyleCssText,
  buildThemeStyleOverrides,
  createXWorkmateThemeStyleRegistry,
  detectHostPlatform,
  filterThemeStyleTemplates,
  parseCustomThemeStyleTemplates,
  readActiveThemeStyleId,
  readCustomThemeStyleTemplates,
  resolveAutoThemeTemplateId,
  resolveEffectiveThemeTemplate,
  serializeThemeStyleTemplates,
  writeActiveThemeStyleId,
  writeCustomThemeStyleTemplates,
} from '../src/brand/index.js'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('XWorkmate 3-family Theme Style Templates', () => {
  it('defines all 8 curated themes across Minimal/Work, CodeX, and Platform & Auto families', () => {
    expect(THEME_STYLE_FAMILIES.map((f) => f.id)).toEqual(['all', 'minimal', 'codex', 'platform'])
    expect(CURATED_THEME_STYLE_TEMPLATES.map((t) => t.id)).toEqual([
      'minimal-work',
      'codex-style',
      'platform-auto',
      'google-material',
      'windows-fluent',
      'macos-native',
      'ios-glass',
      'android-material',
    ])

    const lightKeys = Object.keys(XWORKMATE_LIGHT_TOKENS)
    for (const template of CURATED_THEME_STYLE_TEMPLATES) {
      expect(template.coverImageUrl.startsWith('data:image/svg+xml;base64,')).toBe(true)
      for (const key of lightKeys) {
        expect(template.lightTokens[key]).toBeTruthy()
        expect(template.darkTokens[key]).toBeTruthy()
      }
      const overrides = buildThemeStyleOverrides(template)
      expect(Object.keys(overrides).every((k) => k.startsWith('--dsw-'))).toBe(true)
      const css = buildThemeStyleCssText(template)
      expect(css).toContain('--xw-accent-primary:')
      expect(css).toContain('body[data-ds-dark-theme]')
    }
  })

  it('detects host platforms and resolves platform-auto cleanly to native platform themes', () => {
    expect(detectHostPlatform({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' })).toBe('macos')
    expect(detectHostPlatform({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' })).toBe('windows')
    expect(detectHostPlatform({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' })).toBe('ios')
    expect(detectHostPlatform({ userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9)' })).toBe('android')
    expect(detectHostPlatform({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' })).toBe('linux')

    expect(resolveAutoThemeTemplateId('macos')).toBe('macos-native')
    expect(resolveAutoThemeTemplateId('windows')).toBe('windows-fluent')
    expect(resolveAutoThemeTemplateId('ios')).toBe('ios-glass')
    expect(resolveAutoThemeTemplateId('android')).toBe('android-material')
    expect(resolveAutoThemeTemplateId('linux')).toBe('google-material')

    const autoOnIos = resolveEffectiveThemeTemplate('platform-auto', CURATED_THEME_STYLE_TEMPLATES, 'ios')
    expect(autoOnIos.selected.id).toBe('platform-auto')
    expect(autoOnIos.effective.id).toBe('ios-glass')
    expect(autoOnIos.effective.styleCss).toContain('backdrop-filter')
  })

  it('filters theme templates by family and keyword query', () => {
    expect(filterThemeStyleTemplates(CURATED_THEME_STYLE_TEMPLATES, { family: 'minimal' }).map((t) => t.id)).toEqual([
      'minimal-work',
    ])
    expect(filterThemeStyleTemplates(CURATED_THEME_STYLE_TEMPLATES, { family: 'codex' }).map((t) => t.id)).toEqual([
      'codex-style',
    ])
    expect(filterThemeStyleTemplates(CURATED_THEME_STYLE_TEMPLATES, { family: 'platform' })).toHaveLength(6)
    expect(filterThemeStyleTemplates(CURATED_THEME_STYLE_TEMPLATES, { query: '玻璃' }).map((t) => t.id)).toEqual([
      'macos-native',
      'ios-glass',
    ])
    expect(filterThemeStyleTemplates(CURATED_THEME_STYLE_TEMPLATES, { query: 'Liquid Glass' }).map((t) => t.id)).toEqual([
      'ios-glass',
    ])
  })

  it('supports custom JSON theme validation, unsafe URL rejection, storage persistence, and plugin registry extensions', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const parsed = parseCustomThemeStyleTemplates(
      JSON.stringify({
        id: 'solar-amber',
        family: 'codex',
        titleZh: '琥珀暖光终端',
        accentColor: '#D97706',
      }),
    )
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.templates[0]).toMatchObject({
        id: 'solar-amber',
        family: 'codex',
        source: 'custom',
      })
      expect(parsed.templates[0].lightTokens['--xw-accent-primary']).toBe('#D97706')
    }

    expect(
      parseCustomThemeStyleTemplates(
        JSON.stringify({ id: 'bad', titleZh: 'Bad', coverImageUrl: 'javascript:alert(1)' }),
      ),
    ).toMatchObject({ ok: false })

    const store = new Map<string, string>()
    const fakeStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, val: string) => {
        store.set(key, val)
      },
    }
    expect(writeActiveThemeStyleId('codex-style', fakeStorage)).toBe(true)
    expect(readActiveThemeStyleId(fakeStorage)).toBe('codex-style')
    expect(store.get(THEME_STYLE_STORAGE_KEY)).toBe('codex-style')

    if (parsed.ok) {
      writeCustomThemeStyleTemplates(parsed.templates, fakeStorage)
      expect(readCustomThemeStyleTemplates(fakeStorage).map((t) => t.id)).toEqual(['solar-amber'])
    }
    store.set(CUSTOM_THEME_STYLES_STORAGE_KEY, '{broken')
    expect(readCustomThemeStyleTemplates(fakeStorage)).toEqual([])
    expect(warnSpy).toHaveBeenCalledTimes(1)

    const registry = createXWorkmateThemeStyleRegistry(CURATED_THEME_STYLE_TEMPLATES, 'platform-auto', 'macos')
    expect(registry.getEffectiveStyle().effective.id).toBe('macos-native')

    const listener = vi.fn()
    const unsub = registry.subscribe(listener)
    const disposePlugin = registry.register(
      {
        ...CURATED_THEME_STYLE_TEMPLATES[0],
        id: 'plugin-tokyo-night',
        family: 'codex',
        titleZh: 'Tokyo Night 插件主题',
        titleEn: 'Tokyo Night Plugin',
      },
      '@community/dsh-theme-tokyo-night',
    )
    expect(registry.getSnapshot().templates).toHaveLength(9)
    registry.setActiveStyleId('plugin-tokyo-night')
    expect(registry.getEffectiveStyle().effective.ownerPluginId).toBe('@community/dsh-theme-tokyo-night')
    expect(listener).toHaveBeenCalledTimes(2)

    disposePlugin()
    unsub()
    expect(registry.getSnapshot().templates).toHaveLength(8)
  })

  it('serializes single or multiple theme templates losslessly for export/import round-trips', () => {
    const codex = CURATED_THEME_STYLE_TEMPLATES.find((t) => t.id === 'codex-style')!
    const singleJson = serializeThemeStyleTemplates(codex)
    const parsedSingle = parseCustomThemeStyleTemplates(singleJson)
    expect(parsedSingle.ok).toBe(true)
    if (parsedSingle.ok) {
      expect(parsedSingle.templates[0]).toMatchObject({
        id: 'codex-style',
        family: 'codex',
        titleZh: codex.titleZh,
        styleCss: codex.styleCss,
        coverImageUrl: codex.coverImageUrl,
      })
      expect(parsedSingle.templates[0].lightTokens['--xw-accent-primary']).toBe(
        codex.lightTokens['--xw-accent-primary'],
      )
      expect(parsedSingle.templates[0].darkTokens['--xw-accent-primary']).toBe(
        codex.darkTokens['--xw-accent-primary'],
      )
    }

    const allJson = serializeThemeStyleTemplates(CURATED_THEME_STYLE_TEMPLATES)
    const parsedAll = parseCustomThemeStyleTemplates(allJson)
    expect(parsedAll.ok).toBe(true)
    if (parsedAll.ok) {
      expect(parsedAll.templates).toHaveLength(8)
    }
  })

  it('renders embedded collapsed by default and expands to 8 visual cards + IO trigger when opened', () => {
    const collapsedHtml = renderToStaticMarkup(
      createElement(ThemeStyleCatalogSection, {
        embedded: true,
        locale: 'zh',
        initialActiveStyleId: 'platform-auto',
        hostPlatform: 'ios',
      }),
    )
    expect(collapsedHtml).toContain('data-xw-appearance-themes="true"')
    expect(collapsedHtml).toContain('data-xw-theme-collapse-toggle="true"')
    expect(collapsedHtml).toContain('aria-expanded="false"')
    expect(collapsedHtml).not.toContain('data-xw-theme-grid="true"')
    expect(collapsedHtml).not.toContain('data-xw-theme-io-panel="true"')

    const expandedHtml = renderToStaticMarkup(
      createElement(ThemeStyleCatalogSection, {
        embedded: true,
        defaultExpanded: true,
        locale: 'zh',
        initialActiveStyleId: 'platform-auto',
        hostPlatform: 'ios',
      }),
    )
    expect(expandedHtml).toContain('data-xw-appearance-themes="true"')
    expect(expandedHtml).toContain('data-xw-theme-catalog="true"')
    expect(expandedHtml).toContain('aria-expanded="true"')
    expect(expandedHtml).toContain('data-xw-theme-io-toggle="true"')
    expect(expandedHtml).not.toContain('data-xw-theme-io-panel="true"')
    expect(expandedHtml.match(/data-xw-theme-card=/g)).toHaveLength(8)
    expect(expandedHtml.match(/data-xw-theme-hover=/g)).toHaveLength(8)
    expect(expandedHtml).toContain('data-xw-theme-card="platform-auto" data-xw-theme-family="platform" data-xw-theme-active="true"')
    expect(expandedHtml).toContain('自动匹配 iOS → iOS 玻璃主题')
    expect(expandedHtml).toContain('CodeX 极客终端')
    expect(expandedHtml).toContain('Google 主题风格')
    expect(expandedHtml).toContain('Windows 主题风格')
    expect(expandedHtml).toContain('macOS 主题风格')
    expect(expandedHtml).toContain('iOS 玻璃主题')
    expect(expandedHtml).toContain('Android 系统主题')

    const standaloneHtml = renderToStaticMarkup(
      createElement(ThemeStyleCatalogSection, {
        locale: 'en',
        initialActiveStyleId: 'codex-style',
      }),
    )
    expect(standaloneHtml).not.toContain('data-xw-appearance-themes="true"')
    expect(standaloneHtml).toContain('data-xw-theme-card="codex-style" data-xw-theme-family="codex" data-xw-theme-active="true"')
  })
})
