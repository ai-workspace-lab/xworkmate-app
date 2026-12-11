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

function rgba(value: string): number[] {
  if (value.startsWith('rgba(')) return value.slice(5, -1).split(',').map(Number)
  if (!/^#[0-9a-f]{6}$/i.test(value)) throw new Error(`Expected a literal color, got ${value}`)
  const rgb = value.slice(1).match(/../g)!.map((pair) => Number.parseInt(pair, 16))
  return [...rgb, 1]
}

function contrast(foreground: string, background: number[]): number {
  const luminance = (rgb: number[]) => rgb.slice(0, 3).reduce((sum, channel, i) => {
    const srgb = channel / 255
    const linear = srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
    return sum + linear * [0.2126, 0.7152, 0.0722][i]
  }, 0)
  const [a, b] = [luminance(rgba(foreground)), luminance(background)]
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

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

  it('draws eight distinct, self-contained preview scenes', () => {
    const subjects = ['workspace', 'terminal', 'adaptive', 'tonal', 'mica', 'aqua', 'glass', 'dynamic']
    CURATED_THEME_STYLE_TEMPLATES.forEach((template, i) => {
      const svg = Buffer.from(template.coverImageUrl.split(',')[1], 'base64').toString('utf8')
      expect(svg).toContain(`data-scene="${subjects[i]}"`)
      expect(svg).not.toMatch(/<image|(?:href|src)="https?:|<foreignObject/)
    })
  })

  it('pairs the complete supported DSH token set and applies scoped material rules', () => {
    const expected = Object.keys(XWORKMATE_LIGHT_TOKENS).filter((key) => key.startsWith('--dsw-'))
    expect(expected).toEqual(expect.arrayContaining([
      '--dsw-alias-label-on-color', '--dsw-alias-interactive-bg-active',
      '--dsw-specific-input-major', '--dsw-alias-markdown-code-block', '--dsw-alias-scrollbar-bg-l1',
      '--dsw-focus-ring-color',
    ]))
    for (const template of CURATED_THEME_STYLE_TEMPLATES) {
      expect(Object.keys(buildThemeStyleOverrides(template))).toEqual(expected)
      expect(template.styleCss).not.toMatch(/\baside\b|\[class\*="sidebar"\]|\[role="dialog"\]/)
    }
    expect(expected).not.toContain('--dsw-radius-panel')
    const byId = new Map(CURATED_THEME_STYLE_TEMPLATES.map((theme) => [theme.id, theme]))
    expect(byId.get('codex-style')?.styleCss).toContain('monospace')
    expect(byId.get('codex-style')?.styleCss).toContain('var(--dsh-font-family-code,')
    expect(byId.get('codex-style')?.styleCss).toContain('.xw-starter-card-badge')
    expect(byId.get('codex-style')?.styleCss).toContain('_newSessionShortcut')
    expect(byId.get('minimal-work')?.styleCss).not.toContain('var(--dsh-font-family-code,')
    expect(byId.get('google-material')?.styleCss).toContain('--dsw-specific-input-major: var(--xw-surface-secondary)')
    expect(byId.get('google-material')?.styleCss).toContain('--dsw-radius-sm: var(--xw-radius-chip)')
    expect(byId.get('windows-fluent')?.styleCss).toContain('inset 3px 0 0')
    expect(byId.get('windows-fluent')?.styleCss).toContain('button[class$="_add"], button[class$="_primary"]')
    expect(byId.get('windows-fluent')?.lightTokens['--xw-radius-control']).toBe('6px')
    expect(byId.get('macos-native')?.styleCss).toContain('blur(20px) saturate(180%)')
    expect(byId.get('ios-glass')?.styleCss).toContain('blur(24px) saturate(190%)')
    expect(byId.get('android-material')?.lightTokens['--xw-radius-chip']).toBe('999px')
  })

  it('skins the macOS workspace scrollbar while preserving the sidebar scroll handoff', () => {
    const macos = CURATED_THEME_STYLE_TEMPLATES.find((theme) => theme.id === 'macos-native')!
    expect(macos.styleCss).toMatch(/\[class\$="_sidebarCol"\] \{[^}]*--dsh-scrollbar-width: 7px/)
    expect(macos.styleCss).toContain('--dsw-alias-scrollbar-bg-l2: var(--xw-control-border)')
    expect(macos.styleCss).not.toContain('scrollbar-width: thin')
  })

  it('keeps curated text, selected navigation, controls and focus indicators above WCAG AA thresholds', () => {
    const neutralSurfaces = ['canvas-bg', 'surface-primary', 'surface-secondary', 'surface-tertiary', 'sidebar-bg']
    for (const template of CURATED_THEME_STYLE_TEMPLATES) {
      for (const [mode, palette] of [['light', template.lightTokens], ['dark', template.darkTokens]] as const) {
        const check = (foreground: string, background: string, minimum: number): void => {
          const color = palette[`--xw-${foreground}`]
          const surface = rgba(palette[`--xw-${background}`])
          const canvas = rgba(palette['--xw-canvas-bg'])
          const ratio = contrast(color, surface.slice(0, 3).map((channel, i) => (
            channel * surface[3] + canvas[i] * (1 - surface[3])
          )))
          expect(ratio, `${template.id}/${mode}: ${foreground} on ${background}`).toBeGreaterThanOrEqual(minimum)
        }
        for (const foreground of ['text-primary', 'text-secondary', 'text-muted', 'accent-text']) {
          for (const surface of neutralSurfaces) check(foreground, surface, 4.5)
        }
        check('accent-text', 'accent-muted', 4.5)
        check('accent-foreground', 'button-fill', 4.5)
        check('accent-foreground', 'button-hover', 4.5)
        for (const foreground of ['focus-ring', 'control-border']) {
          for (const surface of neutralSurfaces) check(foreground, surface, 3)
        }
        check('focus-ring', 'accent-muted', 3)
        check('success', 'success-muted', 4.5)
        check('danger', 'surface-secondary', 4.5)
        check('warning', 'surface-secondary', 4.5)
      }
    }
  })

  it('keeps iOS glass panels readable and restores solid fills when transparency is reduced', () => {
    const ios = CURATED_THEME_STYLE_TEMPLATES.find((theme) => theme.id === 'ios-glass')!
    const [glass, reduced] = ios.styleCss.split('@media (prefers-reduced-transparency: reduce)')
    expect(glass).toContain('.xw-panel-card, .xw-starter-card, .xw-about-card')
    expect(glass).toContain('.xw-home-manager, .xw-about-hero, .xw-starter-card:hover')
    expect(glass).toContain('background-color: color-mix(in srgb, var(--xw-surface-primary) 86%, transparent)')
    expect(glass).toContain('background-color: color-mix(in srgb, var(--xw-surface-secondary) 86%, transparent)')
    expect(reduced).toContain('background-color: var(--xw-surface-primary); backdrop-filter: none;')
    expect(reduced).toContain('background-color: var(--xw-surface-secondary); backdrop-filter: none;')

    const blend = (front: number[], back: number[], opacity: number): number[] =>
      front.slice(0, 3).map((channel, i) => channel * opacity + back[i] * (1 - opacity))
    for (const colors of [ios.lightTokens, ios.darkTokens]) {
      const canvas = rgba(colors['--xw-canvas-bg'])
      const tint = blend(rgba(colors['--xw-accent-muted']), canvas, 0.52)
      for (const base of [canvas, tint]) {
        for (const key of ['--xw-surface-primary', '--xw-surface-secondary']) {
          const panel = blend(rgba(colors[key]), base, 0.86)
          expect(contrast(colors['--xw-text-muted'], panel)).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })

  it('keeps imported themes in the live registry and resolves persisted selections', () => {
    const result = parseCustomThemeStyleTemplates(JSON.stringify({
      id: 'custom-review', titleEn: 'Custom review', accentColor: '#266759',
    }))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const registry = createXWorkmateThemeStyleRegistry(CURATED_THEME_STYLE_TEMPLATES, 'minimal-work', 'macos')
    const listener = vi.fn()
    registry.subscribe(listener)
    registry.setCustomTemplates!(result.templates)
    registry.setActiveStyleId('custom-review')
    expect(registry.getEffectiveStyle().effective.lightTokens['--xw-button-fill']).toBe('#266759')
    expect(listener).toHaveBeenCalledTimes(2)

    const reloaded = createXWorkmateThemeStyleRegistry(CURATED_THEME_STYLE_TEMPLATES, 'custom-review', 'macos', result.templates)
    expect(reloaded.getActiveStyleId()).toBe('custom-review')
    reloaded.setCustomTemplates!([])
    expect(reloaded.getActiveStyleId()).toBe('minimal-work')

    const latePlugin = createXWorkmateThemeStyleRegistry(CURATED_THEME_STYLE_TEMPLATES, 'plugin-late', 'macos')
    latePlugin.register({ ...result.templates[0], id: 'plugin-late' })
    expect(latePlugin.getActiveStyleId()).toBe('plugin-late')
  })

  it('rounds Android Composer chips and keeps both touch dimensions stable across enabled states', () => {
    const android = CURATED_THEME_STYLE_TEMPLATES.find((theme) => theme.id === 'android-material')!
    const toolbar = 'html[data-xw-theme-style="android-material"] [data-composer-card] > [class$="_row"]'
    expect(android.styleCss).toContain(`${toolbar} {\n  --dsw-specific-selector: var(--xw-surface-tertiary);`)
    expect(android.styleCss).toContain(`${toolbar} :is(button, select) {\n  --dsw-radius-sm: var(--xw-radius-chip);`)
    expect(android.styleCss).toContain(`@media (pointer: coarse) {\n  ${toolbar} :is(button, select) {\n    min-block-size: 44px;\n    min-inline-size: 44px;`)
  })

  it('detects host platforms and resolves platform-auto cleanly to native platform themes', () => {
    expect(detectHostPlatform({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' })).toBe('macos')
    expect(detectHostPlatform({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      platform: 'MacIntel',
      maxTouchPoints: 5,
    })).toBe('ios')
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
      expect(parsedAll.templates.find((item) => item.id === 'platform-auto')?.isAuto).toBe(true)
      for (const template of CURATED_THEME_STYLE_TEMPLATES) {
        expect(parsedAll.templates.find((item) => item.id === template.id)?.lightTokens).toEqual(template.lightTokens)
        expect(parsedAll.templates.find((item) => item.id === template.id)?.darkTokens).toEqual(template.darkTokens)
      }
    }
  })

  it('keeps a single exported Auto selection adaptive when imported on a different host', () => {
    const source = createXWorkmateThemeStyleRegistry(CURATED_THEME_STYLE_TEMPLATES, 'platform-auto', 'macos')
    const { selected, effective } = source.getEffectiveStyle()
    expect(effective.id).toBe('macos-native')

    const parsed = parseCustomThemeStyleTemplates(serializeThemeStyleTemplates(selected))
    expect(parsed).toMatchObject({
      ok: true,
      templates: [{ id: 'platform-auto', isAuto: true, coverImageUrl: selected.coverImageUrl }],
    })
    if (!parsed.ok) return
    const destination = createXWorkmateThemeStyleRegistry(
      CURATED_THEME_STYLE_TEMPLATES,
      'platform-auto',
      'android',
      parsed.templates,
    )
    expect(destination.getSnapshot()).toMatchObject({ activeId: 'platform-auto', effectiveId: 'android-material' })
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
    expect(expandedHtml.match(/aria-pressed="true"/g)).toHaveLength(1)
    expect(expandedHtml).toContain('data-xw-theme-subtitle="true"')
    expect(expandedHtml).toContain('background:#090A0D')
    expect(expandedHtml).toContain('background:#181A20')
    expect(expandedHtml).toContain('background:#10A37F')
    expect(expandedHtml).toContain('Google 主题风格')
    expect(expandedHtml).toContain('Windows 主题风格')
    expect(expandedHtml).toContain('macOS 主题风格')
    expect(expandedHtml).toContain('iOS 玻璃主题')
    expect(expandedHtml).toContain('Android 系统主题')

    const standaloneHtml = renderToStaticMarkup(
      createElement(ThemeStyleCatalogSection, {
        locale: 'en',
        initialActiveStyleId: 'codex-style',
        hostPlatform: 'linux',
      }),
    )
    expect(standaloneHtml).toContain('Auto Google Web → Google M3')
    expect(standaloneHtml).toContain('Precision Mono')
    expect(standaloneHtml).not.toContain('data-xw-appearance-themes="true"')
    expect(standaloneHtml).toContain('data-xw-theme-card="codex-style" data-xw-theme-family="codex" data-xw-theme-active="true"')
  })
})
