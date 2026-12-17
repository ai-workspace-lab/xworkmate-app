import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  XWORKMATE_BRAND_METADATA,
  XWORKMATE_DARK_TOKENS,
  XWORKMATE_LIGHT_TOKENS,
  XWORKMATE_THEME_OVERRIDES,
  buildBrandCssText,
  getBrandTokens,
} from '../src/index.js'
import { apply, XWorkmateBrandMark, XWorkmateBrandName } from '../src/brand/client.js'
import { ABOUT_PAGE_CSS } from '../src/brand/about-page.js'

describe('../src/brand/index.js', () => {
  it('keeps About badge variants and card geometry tied to the selected theme in both schemes', () => {
    expect(ABOUT_PAGE_CSS).not.toMatch(/body\[data-ds-dark-theme\] \.xw-about-badge\s*\{/)
    expect(ABOUT_PAGE_CSS).toMatch(/\.xw-about-card\s*\{[^}]*var\(--xw-radius-card/)
    expect(ABOUT_PAGE_CSS).toMatch(/\.xw-about-badge\.is-accent\s*\{[^}]*var\(--xw-accent-text/)
    expect(ABOUT_PAGE_CSS).toMatch(/\.xw-about-link:focus-visible\s*\{[^}]*var\(--xw-focus-ring/)
  })

  it('exports XWorkmate brand metadata and override target', () => {
    expect(XWORKMATE_BRAND_METADATA.name).toBe('XWorkmate')
    expect(XWORKMATE_BRAND_METADATA.tagline).toBe('Open-Source DeepSeek Harness Distribution')
    expect(XWORKMATE_BRAND_METADATA.overrideTarget).toBe('@deepseek-ai/dsh-client-ui-brand-official')
  })

  it('defines light palette matching screenshot specification', () => {
    const light = getBrandTokens('light')
    expect(light['--xw-sidebar-bg']).toBe('#F4F6FA')
    expect(light['--xw-canvas-bg']).toBe('#FFFFFF')
    expect(light['--xw-accent-primary']).toBe('#0B57D0')
    expect(light['--xw-border-subtle']).toBe('#E4E8F0')
    expect(light['--dsw-specific-sidebar-fill']).toBe('#F4F6FA')
    expect(light['--dsw-alias-bg-base']).toBe('#FFFFFF')
    expect(light['--dsw-alias-brand-primary']).toBe('#0B57D0')
  })

  it('defines dark palette with every light token mirrored', () => {
    const dark = getBrandTokens('dark')
    expect(dark['--xw-sidebar-bg']).toBe('#171C28')
    expect(dark['--xw-canvas-bg']).toBe('#141422')
    expect(dark['--xw-accent-primary']).toBe('#4B8FE8')
    for (const key of Object.keys(XWORKMATE_LIGHT_TOKENS)) {
      expect(XWORKMATE_DARK_TOKENS[key]).toBeTruthy()
      if (!Object.hasOwn(XWORKMATE_THEME_OVERRIDES, key)) continue
      expect(XWORKMATE_THEME_OVERRIDES[key]).toEqual({
        light: XWORKMATE_LIGHT_TOKENS[key],
        dark: XWORKMATE_DARK_TOKENS[key],
      })
    }
  })

  it('registers xworkmate-appearance-themes at order 10.5 below appearance and updates theme overrides reactively', () => {
    const registered: Array<{ options: Record<string, unknown>; component: (props: unknown) => unknown }> = []
    const provided = new Map<string, unknown>()
    const overrideCalls: Array<Record<string, unknown>> = []
    let overrideAttempt = 0
    apply({
      slots: {
        inject: (_name, factory) => factory(),
        register: (options, component) => {
          registered.push({ options, component })
          return () => {}
        },
      },
      theme: {
        overrideTokens: (_source, tokens) => {
          overrideAttempt += 1
          if (overrideAttempt === 1) throw new Error('Rejected token')
          overrideCalls.push(tokens)
          return () => {}
        },
      },
      provide: (name, val) => {
        provided.set(name, val)
        return () => provided.delete(name)
      },
      effect: (mount) => { mount() },
    })
    expect(Object.keys(XWORKMATE_THEME_OVERRIDES)).not.toHaveLength(0)
    expect(Object.keys(XWORKMATE_THEME_OVERRIDES).every((key) => key.startsWith('--dsw-'))).toBe(true)
    expect(registered.map((item) => String(item.options.name))).toEqual([
      'sidebar.brand.mark',
      'sidebar.brand.name',
      'conversation.hero.brand.mark',
      'settings.section',
      'settings.section.icon',
      'settings.general.item',
    ])
    const settingsItem = registered.find((item) => item.options.name === 'settings.general.item')
    expect(settingsItem?.options).toEqual({
      name: 'settings.general.item',
      id: 'xworkmate-appearance-themes',
      order: 10.5,
    })
    expect(settingsItem?.options.priority).toBeUndefined()

    const html = renderToStaticMarkup(createElement(settingsItem!.component as () => ReturnType<typeof createElement>))
    expect(html).toContain('data-xw-appearance-themes="true"')
    expect(html).toContain('data-xw-theme-catalog="true"')
    expect(html).toContain('data-xw-theme-collapse-toggle="true"')
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain('data-xw-theme-grid="true"')
    expect(html).not.toContain('data-xw-theme-io-panel="true"')

    const registry = provided.get('xworkmateThemes') as { setActiveStyleId(id: string): void } | undefined
    expect(registry).toBeDefined()
    registry!.setActiveStyleId('codex-style')
    expect(overrideCalls.length).toBe(1)
    expect(overrideCalls[0]['--dsw-alias-brand-primary']).toEqual({
      light: '#111827',
      dark: '#10A37F',
    })
  })

  it('builds CSS stylesheet containing both light, dark token blocks, and About page styles', () => {
    const css = buildBrandCssText()
    expect(css).toContain('--xw-sidebar-bg: #F4F6FA;')
    expect(css).toContain('--xw-canvas-bg: #141422;')
    expect(css).toContain('body[data-ds-dark-theme]')
  })

  it('renders brand mark SVG and brand name markup', () => {
    const svg = renderToStaticMarkup(createElement(XWorkmateBrandMark, { size: 24 }))
    const title = renderToStaticMarkup(createElement(XWorkmateBrandName, { showTagline: true }))
    expect(svg).toContain('data-xw-brand-mark="xworkmate"')
    expect(svg).toContain('width="24"')
    expect(title).toContain('XWorkmate')
    expect(title).toContain('Open-Source DeepSeek Harness Distribution')
  })

  it('disables upstream ui-brand-official in cordis.patch.yml so XWorkmate owns sidebar branding', () => {
    const patchYml = readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8')
    expect(patchYml).toMatch(/- id:\s*ui-brand-official\s*\n\s*disabled:\s*true/)
  })
})
