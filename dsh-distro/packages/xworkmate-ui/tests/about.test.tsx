import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  ABOUT_PAGE_CSS,
  AboutSectionIcon,
  AboutSettingsPage,
  DISTRO_PLUGIN_ATTRIBUTIONS,
  XWORKMATE_DISTRO_INFO,
  filterPluginAttributions,
} from '../src/index.js'
import { apply } from '../src/brand/client.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DISTRO_ROOT = resolve(__dirname, '../../..')

function readJson(relPath: string): any {
  return JSON.parse(readFileSync(resolve(DISTRO_ROOT, relPath), 'utf8'))
}

describe('About page & dsh-distro plugin attributions', () => {
  it('covers every package referenced in distro.manifest.json, profile/package.json, and dsh-browser-use-bundle', () => {
    const manifest = readJson('distro.manifest.json')
    const profilePkg = readJson('profile/package.json')
    const browserUseBundlePkg = readJson('packages/dsh-browser-use-bundle/package.json')

    const attributionMap = new Map(DISTRO_PLUGIN_ATTRIBUTIONS.map((item) => [item.name, item]))

    // Unique names, no duplicates
    expect(attributionMap.size).toBe(DISTRO_PLUGIN_ATTRIBUTIONS.length)

    // Every profile dependency must be attributed, and pinned versions must match
    for (const [name, spec] of Object.entries<string>(profilePkg.dependencies ?? {})) {
      const entry = attributionMap.get(name)
      expect(entry, `Missing attribution for profile dependency ${name}`).toBeDefined()
      if (spec !== 'workspace:*') {
        expect(entry!.version, `Version mismatch for ${name}`).toBe(spec)
      }
    }

    // Every bundle dependency in dsh-browser-use-bundle must be attributed with exact version
    for (const [name, spec] of Object.entries<string>(browserUseBundlePkg.dependencies ?? {})) {
      const entry = attributionMap.get(name)
      expect(entry, `Missing attribution for dsh-browser-use-bundle dependency ${name}`).toBeDefined()
      expect(entry!.version).toBe(spec)
    }

    // Every manifest defaultPlugin and distroPlugin must be attributed
    for (const plugin of manifest.defaultPlugins ?? []) {
      expect(attributionMap.has(plugin.name), `Missing defaultPlugin ${plugin.name}`).toBe(true)
    }
    for (const name of manifest.distroPlugins ?? []) {
      expect(attributionMap.has(name), `Missing distroPlugin ${name}`).toBe(true)
    }

    // Every entry must carry valid HTTPS repo, non-empty SPDX license, owner, and localized notices
    for (const entry of DISTRO_PLUGIN_ATTRIBUTIONS) {
      expect(entry.license.trim().length).toBeGreaterThan(0)
      expect(entry.upstreamOwner.trim().length).toBeGreaterThan(0)
      expect(entry.upstreamRepository).toMatch(/^https:\/\//)
      expect(entry.upstreamNoticeZh.trim().length).toBeGreaterThan(0)
      expect(entry.upstreamNoticeEn.trim().length).toBeGreaterThan(0)
    }
  })

  it('filters attributions by category and search query', () => {
    const kernels = filterPluginAttributions(DISTRO_PLUGIN_ATTRIBUTIONS, { category: 'kernel' })
    expect(kernels.length).toBe(4)
    expect(kernels.every((item) => item.category === 'kernel')).toBe(true)

    const apacheOnly = filterPluginAttributions(DISTRO_PLUGIN_ATTRIBUTIONS, { query: 'Apache-2.0' })
    expect(apacheOnly.some((item) => item.name === '@linxin666/dsh-client-ui-task-board')).toBe(true)
    expect(apacheOnly.some((item) => item.name === '@ai-workspace-lab/xworkmate-ui')).toBe(true)

    const mobileSearch = filterPluginAttributions(DISTRO_PLUGIN_ATTRIBUTIONS, { query: 'WNLUO' })
    expect(mobileSearch.map((item) => item.name)).toEqual(['dsh-mobile-plugin'])
  })

  it('renders localized About Settings page listing all plugins, licenses, and upstream declarations', () => {
    const zhHtml = renderToStaticMarkup(createElement(AboutSettingsPage, { locale: 'zh' }))
    const enHtml = renderToStaticMarkup(createElement(AboutSettingsPage, { locale: 'en' }))
    const iconSvg = renderToStaticMarkup(createElement(AboutSectionIcon, { size: 16 }))

    expect(iconSvg).toContain('<svg')
    expect(ABOUT_PAGE_CSS).toContain('.xw-about-page')
    expect(ABOUT_PAGE_CSS).toContain('var(--xw-surface-primary')
    expect(ABOUT_PAGE_CSS).toContain('var(--xw-text-secondary')
    expect(ABOUT_PAGE_CSS).not.toContain('body[data-ds-dark-theme]')

    for (const html of [zhHtml, enHtml]) {
      expect(html).toContain(XWORKMATE_DISTRO_INFO.name)
      expect(html).toContain(XWORKMATE_DISTRO_INFO.kernelVersion)
      expect(html).toContain('Apache-2.0')
      expect(html).toContain('MIT')
      for (const item of DISTRO_PLUGIN_ATTRIBUTIONS) {
        expect(html).toContain(`data-xw-about-plugin="${item.name}"`)
      }
      for (const ownerToken of [
        'DeepSeek',
        'WNLUO',
        'GooDAnDReaDY',
        'NanmiCoder',
        'Vladislav Shulcz',
        'fkysly',
        'Nwflower',
        'liguobao',
        'omdsh-dev',
        'STARDUSTLC666',
      ]) {
        expect(html).toContain(ownerToken)
      }
    }
    expect(zhHtml).toContain('开源 DeepSeek Harness 发行版')
    expect(enHtml).toContain('Open-Source DeepSeek Harness Distribution')
  })

  it('registers About settings.section and icon slots with localized label', () => {
    const registered: Array<{ name: string; id?: string; label?: string }> = []
    apply({
      locale: {
        subscribe: () => () => {},
        getSnapshot: () => ({ active: 'zh-CN' }),
      },
      slots: {
        inject: (_name, factory) => factory(),
        register: (opts: { name: string; id?: string; label?: () => string }) => {
          registered.push({
            name: opts.name,
            id: opts.id,
            label: typeof opts.label === 'function' ? opts.label() : undefined,
          })
          return () => {}
        },
      },
      effect: (fn) => { fn() },
    })

    const aboutSection = registered.find((r) => r.name === 'settings.section' && r.id === 'about')
    const aboutIcon = registered.find((r) => r.name === 'settings.section.icon' && r.id === 'about')
    expect(aboutSection?.label).toBe('关于')
    expect(aboutIcon).toBeDefined()
  })
})
