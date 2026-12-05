/**
 * Pure state, pagination, and persistence helpers for the bottom-docked
 * Inspiration Mode ("灵感参考") carousel combining pinned Home slots with
 * Bot Team Scenario Catalog templates.
 */
import type { AgentTeamScenarioTemplate } from '@ai-workspace-lab/xworkmate-ui-layout'
import type { HomeSlotCard } from './home-slots-store.js'

export const INSPIRATION_CARDS_PER_SLIDE = 4
export const INSPIRATION_AUTOPLAY_INTERVAL_MS = 7000
export const INSPIRATION_COLLAPSED_STORAGE_KEY = 'xworkmate.home.inspiration.collapsed.v1'

export type InspirationStorageLike = Pick<Storage, 'getItem' | 'setItem'> &
  Partial<Pick<Storage, 'removeItem'>>

export interface InspirationCardItem {
  readonly id: string
  readonly kind: 'home-slot' | 'scenario'
  readonly slotIndex?: number
  readonly slot?: HomeSlotCard
  readonly scenario?: AgentTeamScenarioTemplate
  readonly cardAttr: string
  readonly titleZh: string
  readonly titleEn: string
  readonly descriptionZh: string
  readonly descriptionEn: string
  readonly badge: string
}

export interface InspirationSlide {
  readonly id: string
  readonly kind: 'home-slots' | 'catalog'
  readonly labelZh: string
  readonly labelEn: string
  readonly items: readonly InspirationCardItem[]
}

function resolveStorage(storage?: InspirationStorageLike | null): InspirationStorageLike | null {
  if (storage !== undefined) return storage
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch (error) {
    console.warn('[xworkmate-ui-home] Unable to access localStorage for Inspiration state:', error)
    return null
  }
}

export function buildInspirationSlides(
  slots: readonly HomeSlotCard[],
  catalogTemplates: readonly AgentTeamScenarioTemplate[],
  locale: 'zh' | 'en' = 'zh',
  pageSize = INSPIRATION_CARDS_PER_SLIDE,
): readonly InspirationSlide[] {
  const safePageSize = Number.isFinite(pageSize) && pageSize > 0 ? Math.floor(pageSize) : INSPIRATION_CARDS_PER_SLIDE
  const slides: InspirationSlide[] = []

  if (slots.length > 0) {
    slides.push({
      id: 'home-slots',
      kind: 'home-slots',
      labelZh: '首页快捷',
      labelEn: 'Quick Start',
      items: slots.map((slot, slotIndex) => ({
        id: `${slot.id}-${slotIndex}`,
        kind: 'home-slot',
        slotIndex,
        slot,
        cardAttr: slot.kind === 'builtin' && slot.builtinCardId ? slot.builtinCardId : slot.id,
        titleZh: slot.titleZh,
        titleEn: slot.titleEn,
        descriptionZh: slot.descriptionZh,
        descriptionEn: slot.descriptionEn,
        badge: slot.badge,
      })),
    })
  }

  const totalCatalogPages = Math.ceil(catalogTemplates.length / safePageSize)
  for (let page = 0; page < totalCatalogPages; page += 1) {
    const start = page * safePageSize
    const slice = catalogTemplates.slice(start, start + safePageSize)
    if (slice.length === 0) continue

    slides.push({
      id: `catalog-${page + 1}`,
      kind: 'catalog',
      labelZh: totalCatalogPages > 1 ? `场景目录 ${page + 1}` : '场景目录',
      labelEn: totalCatalogPages > 1 ? `Scenarios ${page + 1}` : 'Scenarios',
      items: slice.map((scenario) => ({
        id: scenario.id,
        kind: 'scenario',
        scenario,
        cardAttr: scenario.id,
        titleZh: scenario.titleZh,
        titleEn: scenario.titleEn,
        descriptionZh: scenario.summaryZh,
        descriptionEn: scenario.summaryEn,
        badge: locale === 'zh' ? scenario.badgeZh : scenario.badgeEn,
      })),
    })
  }

  return slides
}

export function stepSlideIndex(current: number, delta: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0
  const safeTotal = Math.floor(total)
  const normalizedCurrent = Number.isFinite(current) ? Math.trunc(current) : 0
  const normalizedDelta = Number.isFinite(delta) ? Math.trunc(delta) : 0
  return (((normalizedCurrent + normalizedDelta) % safeTotal) + safeTotal) % safeTotal
}

export function readInspirationCollapsed(
  defaultCollapsed: boolean,
  storage?: InspirationStorageLike | null,
): boolean {
  const target = resolveStorage(storage)
  if (!target) return defaultCollapsed
  try {
    const raw = target.getItem(INSPIRATION_COLLAPSED_STORAGE_KEY)
    if (raw === '1' || raw === 'true') return true
    if (raw === '0' || raw === 'false') return false
    return defaultCollapsed
  } catch (error) {
    console.warn('[xworkmate-ui-home] Failed reading Inspiration collapsed state:', error)
    return defaultCollapsed
  }
}

export function writeInspirationCollapsed(
  collapsed: boolean,
  storage?: InspirationStorageLike | null,
): boolean {
  const target = resolveStorage(storage)
  if (!target) return false
  try {
    target.setItem(INSPIRATION_COLLAPSED_STORAGE_KEY, collapsed ? '1' : '0')
    return true
  } catch (error) {
    console.warn('[xworkmate-ui-home] Failed writing Inspiration collapsed state:', error)
    return false
  }
}
