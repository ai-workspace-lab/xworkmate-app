/**
 * Persistent 4-slot dynamic Home card store with update, replace, reset,
 * JSON import/export, and cross-plugin scenario-catalog conversion helpers.
 */
import {
  HOME_SCENARIO_SLOTS_STORAGE_KEY,
  notifyScenarioStateChanged,
  parseCustomScenarioTemplates,
  type AgentTeamScenarioTemplate,
} from '@ai-workspace-lab/xworkmate-ui-layout'
import { XWORKMATE_HOME_STARTER_CARDS, type StarterCardId } from './home-hero.js'

export type HomeSlotItemKind = 'builtin' | 'scenario' | 'custom'

export interface HomeSlotCard {
  readonly id: string
  readonly kind: HomeSlotItemKind
  readonly titleZh: string
  readonly titleEn: string
  readonly descriptionZh: string
  readonly descriptionEn: string
  readonly badge: string
  readonly pluginId: string
  readonly builtinCardId?: StarterCardId
  readonly scenarioId?: string
  readonly promptZh?: string
  readonly promptEn?: string
}

export interface HomeSlotsImportResult {
  readonly ok: true
  readonly slots: readonly HomeSlotCard[]
  readonly mode: 'replace-all' | 'append-slot'
}

export interface HomeSlotsImportFailure {
  readonly ok: false
  readonly error: string
}

export const HOME_SLOT_COUNT = 4

function resolveBrowserStorage(
  storage?: (Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>) | null,
): (Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>) | null {
  if (storage !== undefined) return storage
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch (error) {
    console.warn('[xworkmate-ui-home] Unable to access localStorage for Home slots:', error)
    return null
  }
}

export function getDefaultHomeSlots(): readonly HomeSlotCard[] {
  return Object.freeze(
    XWORKMATE_HOME_STARTER_CARDS.map((card) => ({
      id: `builtin:${card.id}`,
      kind: 'builtin' as const,
      builtinCardId: card.id,
      titleZh: card.titleZh,
      titleEn: card.titleEn,
      descriptionZh: card.descriptionZh,
      descriptionEn: card.descriptionEn,
      badge: card.badge,
      pluginId: card.pluginId,
    })),
  )
}

export function scenarioTemplateToHomeSlot(
  template: AgentTeamScenarioTemplate,
  locale: 'zh' | 'en' = 'zh',
): HomeSlotCard {
  return {
    id: `scenario:${template.id}`,
    kind: 'scenario',
    scenarioId: template.id,
    titleZh: template.titleZh,
    titleEn: template.titleEn,
    descriptionZh: template.summaryZh,
    descriptionEn: template.summaryEn,
    badge: locale === 'zh' ? template.badgeZh : template.badgeEn,
    pluginId: template.recommendedPlugins[0]?.id ?? '@nanmicoder/dsh-agent-teams',
    promptZh: template.promptZh,
    promptEn: template.promptEn,
  }
}

function normalizeHomeSlotRecord(raw: unknown, fallback: HomeSlotCard): HomeSlotCard {
  if (!raw || typeof raw !== 'object') return fallback
  const r = raw as Record<string, unknown>
  const titleZh = typeof r.titleZh === 'string' && r.titleZh.trim() ? r.titleZh.trim() : ''
  const titleEn = typeof r.titleEn === 'string' && r.titleEn.trim() ? r.titleEn.trim() : titleZh
  if (!titleZh && !titleEn) return fallback

  const kind: HomeSlotItemKind =
    r.kind === 'builtin' || r.kind === 'scenario' || r.kind === 'custom'
      ? r.kind
      : typeof r.scenarioId === 'string' && r.scenarioId.trim()
        ? 'scenario'
        : typeof r.promptZh === 'string' || typeof r.promptEn === 'string'
          ? 'custom'
          : fallback.kind

  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : fallback.id
  const descriptionZh =
    typeof r.descriptionZh === 'string' && r.descriptionZh.trim()
      ? r.descriptionZh.trim()
      : fallback.descriptionZh
  const descriptionEn =
    typeof r.descriptionEn === 'string' && r.descriptionEn.trim()
      ? r.descriptionEn.trim()
      : descriptionZh
  const badge = typeof r.badge === 'string' && r.badge.trim() ? r.badge.trim() : fallback.badge
  const pluginId = typeof r.pluginId === 'string' && r.pluginId.trim() ? r.pluginId.trim() : fallback.pluginId
  const builtinCardId =
    r.builtinCardId === 'chat-import' ||
    r.builtinCardId === 'deja-recall' ||
    r.builtinCardId === 'agent-teams' ||
    r.builtinCardId === 'remote-desktop'
      ? r.builtinCardId
      : kind === 'builtin'
        ? fallback.builtinCardId
        : undefined
  const scenarioId = typeof r.scenarioId === 'string' && r.scenarioId.trim() ? r.scenarioId.trim() : undefined
  const promptZh = typeof r.promptZh === 'string' && r.promptZh.trim() ? r.promptZh.trim() : undefined
  const promptEn = typeof r.promptEn === 'string' && r.promptEn.trim() ? r.promptEn.trim() : promptZh

  return {
    id,
    kind,
    titleZh: titleZh || titleEn,
    titleEn: titleEn || titleZh,
    descriptionZh,
    descriptionEn,
    badge,
    pluginId,
    ...(builtinCardId ? { builtinCardId } : {}),
    ...(scenarioId ? { scenarioId } : {}),
    ...(promptZh ? { promptZh } : {}),
    ...(promptEn ? { promptEn } : {}),
  }
}

export function normalizeHomeSlotsList(rawList: readonly unknown[]): readonly HomeSlotCard[] {
  const defaults = getDefaultHomeSlots()
  return Object.freeze(
    defaults.map((fallback, index) => normalizeHomeSlotRecord(rawList[index], fallback)),
  )
}

export function readHomeSlots(storage?: Pick<Storage, 'getItem'> | null): readonly HomeSlotCard[] {
  const target = storage !== undefined ? storage : resolveBrowserStorage(undefined)
  const defaults = getDefaultHomeSlots()
  if (!target) return defaults
  try {
    const raw = target.getItem(HOME_SCENARIO_SLOTS_STORAGE_KEY)
    if (!raw || !raw.trim()) return defaults
    const parsed: unknown = JSON.parse(raw)
    const rawList = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).slots)
        ? ((parsed as Record<string, unknown>).slots as unknown[])
        : null
    if (!rawList) return defaults
    return normalizeHomeSlotsList(rawList)
  } catch (error) {
    console.warn('[xworkmate-ui-home] Failed reading custom Home slots, falling back to defaults:', error)
    return defaults
  }
}

export function writeHomeSlots(
  slots: readonly HomeSlotCard[],
  storage?: (Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>) | null,
): boolean {
  const target = storage !== undefined ? storage : resolveBrowserStorage(undefined)
  if (!target) return false
  try {
    const normalized = normalizeHomeSlotsList(slots)
    target.setItem(HOME_SCENARIO_SLOTS_STORAGE_KEY, JSON.stringify({ version: 1, slots: normalized }))
    notifyScenarioStateChanged('home')
    return true
  } catch (error) {
    console.warn('[xworkmate-ui-home] Failed saving Home slots:', error)
    return false
  }
}

export function replaceHomeSlotWithScenario(
  slots: readonly HomeSlotCard[],
  slotIndex: number,
  template: AgentTeamScenarioTemplate,
  locale: 'zh' | 'en' = 'zh',
): readonly HomeSlotCard[] {
  const next = [...normalizeHomeSlotsList(slots)]
  const idx = Math.max(0, Math.min(HOME_SLOT_COUNT - 1, Math.trunc(slotIndex)))
  next[idx] = scenarioTemplateToHomeSlot(template, locale)
  return Object.freeze(next)
}

export function replaceHomeSlotWithBuiltin(
  slots: readonly HomeSlotCard[],
  slotIndex: number,
  builtinCardId: StarterCardId,
): readonly HomeSlotCard[] {
  const defaults = getDefaultHomeSlots()
  const match = defaults.find((item) => item.builtinCardId === builtinCardId)
  if (!match) return normalizeHomeSlotsList(slots)
  const next = [...normalizeHomeSlotsList(slots)]
  const idx = Math.max(0, Math.min(HOME_SLOT_COUNT - 1, Math.trunc(slotIndex)))
  next[idx] = match
  return Object.freeze(next)
}

export function updateHomeSlot(
  slots: readonly HomeSlotCard[],
  slotIndex: number,
  patch: Partial<Pick<HomeSlotCard, 'titleZh' | 'titleEn' | 'descriptionZh' | 'descriptionEn' | 'badge' | 'promptZh' | 'promptEn'>>,
): readonly HomeSlotCard[] {
  const normalized = normalizeHomeSlotsList(slots)
  const idx = Math.max(0, Math.min(HOME_SLOT_COUNT - 1, Math.trunc(slotIndex)))
  const current = normalized[idx]
  const nextTitleZh = patch.titleZh?.trim() || current.titleZh
  const nextTitleEn = patch.titleEn?.trim() || (patch.titleZh?.trim() ? patch.titleZh.trim() : current.titleEn)
  const nextDescZh = patch.descriptionZh?.trim() || current.descriptionZh
  const nextDescEn =
    patch.descriptionEn?.trim() || (patch.descriptionZh?.trim() ? patch.descriptionZh.trim() : current.descriptionEn)
  const nextBadge = patch.badge?.trim() || current.badge
  const nextPromptZh = patch.promptZh !== undefined ? patch.promptZh.trim() : current.promptZh
  const nextPromptEn =
    patch.promptEn !== undefined
      ? patch.promptEn.trim()
      : patch.promptZh !== undefined
        ? patch.promptZh.trim()
        : current.promptEn

  const hasPrompt = Boolean(nextPromptZh || nextPromptEn)
  const nextCard: HomeSlotCard = {
    ...current,
    id: hasPrompt && current.kind === 'builtin' ? `custom:${current.id}:${Date.now().toString(36)}` : current.id,
    kind: hasPrompt ? 'custom' : current.kind,
    titleZh: nextTitleZh,
    titleEn: nextTitleEn,
    descriptionZh: nextDescZh,
    descriptionEn: nextDescEn,
    badge: nextBadge,
    ...(nextPromptZh ? { promptZh: nextPromptZh } : {}),
    ...(nextPromptEn ? { promptEn: nextPromptEn } : {}),
  }

  const next = [...normalized]
  next[idx] = nextCard
  return Object.freeze(next)
}

export function serializeHomeSlotsForExport(slots: readonly HomeSlotCard[]): string {
  return JSON.stringify({ version: 1, slots: normalizeHomeSlotsList(slots) }, null, 2)
}

export function parseHomeSlotsImport(
  rawJson: string,
  currentSlots: readonly HomeSlotCard[] = getDefaultHomeSlots(),
  targetSlotIndex = 3,
): HomeSlotsImportResult | HomeSlotsImportFailure {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch (error) {
    return {
      ok: false,
      error: `JSON 解析失败: ${error instanceof Error ? error.message : String(error)}`,
    }
  }

  // Case 1: { version: 1, slots: [...] } full Home export bundle
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const obj = parsed as Record<string, unknown>
    if (Array.isArray(obj.slots)) {
      if (obj.slots.length === 0) {
        return { ok: false, error: 'slots 数组不能为空。' }
      }
      return {
        ok: true,
        slots: normalizeHomeSlotsList(obj.slots),
        mode: 'replace-all',
      }
    }
  }

  // Case 2: Check if input is one or more AgentTeamScenarioTemplates
  const templateCheck = parseCustomScenarioTemplates(rawJson)
  if (templateCheck.ok && templateCheck.templates.length > 0) {
    let next = normalizeHomeSlotsList(currentSlots)
    const startIdx = Math.max(0, Math.min(HOME_SLOT_COUNT - 1, Math.trunc(targetSlotIndex)))
    if (templateCheck.templates.length === 1) {
      next = replaceHomeSlotWithScenario(next, startIdx, templateCheck.templates[0])
      return { ok: true, slots: next, mode: 'append-slot' }
    }
    const items = [...next]
    templateCheck.templates.slice(0, HOME_SLOT_COUNT).forEach((tpl, idx) => {
      items[idx] = scenarioTemplateToHomeSlot(tpl)
    })
    return { ok: true, slots: Object.freeze(items), mode: 'replace-all' }
  }

  // Case 3: Array of HomeSlotCard items
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      return { ok: false, error: '导入数组不能为空。' }
    }
    const first = parsed[0] as Record<string, unknown> | undefined
    if (!first || typeof first !== 'object' || (typeof first.titleZh !== 'string' && typeof first.titleEn !== 'string')) {
      return { ok: false, error: '数组元素缺少 titleZh / titleEn 字段。' }
    }
    return {
      ok: true,
      slots: normalizeHomeSlotsList(parsed),
      mode: 'replace-all',
    }
  }

  return {
    ok: false,
    error: '仅支持 { version: 1, slots: [...] } 首页配置或 AgentTeams 场景模板 JSON。',
  }
}

export function resetHomeSlots(
  storage?: (Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>) | null,
): readonly HomeSlotCard[] {
  const defaults = getDefaultHomeSlots()
  writeHomeSlots(defaults, storage)
  return defaults
}

export function pinScenarioToHomeSlots(
  template: AgentTeamScenarioTemplate,
  slotIndex = 3,
  storage?: (Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>) | null,
  locale: 'zh' | 'en' = 'zh',
): readonly HomeSlotCard[] {
  const current = readHomeSlots(storage)
  const existingIdx = current.findIndex((item) => item.scenarioId === template.id)
  const next = replaceHomeSlotWithScenario(
    current,
    existingIdx >= 0 ? existingIdx : slotIndex,
    template,
    locale,
  )
  writeHomeSlots(next, storage)
  return next
}
