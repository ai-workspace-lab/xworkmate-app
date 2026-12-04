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
import { apply, XWorkmateBrandMark, XWorkmateBrandName } from '../src/client.js'

describe('@ai-workspace-lab/xworkmate-ui-brand', () => {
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

  it('shadows settings.general.item appearance at priority -1 alongside brand slots even when ctx.theme rejects overrides', () => {
    const registered: Record<string, unknown>[] = []
    const provided = new Map<string, unknown>()
    apply({
      slots: {
        inject: (_name, factory) => factory(),
        register: (options) => {
          registered.push(options)
          return () => {}
        },
      },
      theme: { overrideTokens: () => { throw new Error('Rejected token') } },
      provide: (name, val) => {
        provided.set(name, val)
        return () => provided.delete(name)
      },
      effect: (mount) => { mount() },
    })
    expect(Object.keys(XWORKMATE_THEME_OVERRIDES)).not.toHaveLength(0)
    expect(Object.keys(XWORKMATE_THEME_OVERRIDES).every((key) => key.startsWith('--dsw-'))).toBe(true)
    expect(registered.map((opts) => String(opts.name))).toEqual([
      'sidebar.brand.mark',
      'sidebar.brand.name',
      'conversation.hero.brand.mark',
      'settings.general.item',
    ])
    expect(registered.find((opts) => opts.name === 'settings.general.item')).toMatchObject({
      name: 'settings.general.item',
      id: 'appearance',
      order: 10,
      priority: -1,
    })
    expect(provided.get('xworkmateThemes')).toBeDefined()
  })

  it('builds CSS stylesheet containing both light and dark token blocks', () => {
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
})
