/** XWorkmate navigation, Bot Team panel, Scenario Catalog, and the session terminal entry. */
import {
  createElement,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import {
  CURATED_AGENT_TEAM_SCENARIOS,
  createAgentTeamScenarioCatalogRegistry,
  readPinnedScenarioIds,
  togglePinnedScenarioId,
  writePinnedScenarioIds,
  type AgentTeamScenarioCatalogRegistry,
  type AgentTeamScenarioTemplate,
} from './agent-teams-catalog.js'
import {
  AgentTeamScenarioDetailView,
  AgentTeamsCatalogSection,
} from './agent-teams-catalog-view.js'
import {
  HOME_SCENARIO_SLOTS_STORAGE_KEY,
  attachScenarioToTaskSession,
  notifyScenarioStateChanged,
} from './scenario-memory-synthesizer.js'

export * from './index.js'

interface LocaleServiceLike {
  subscribe(listener: () => void): () => void
  getSnapshot(): { active: string }
}

interface UiWorkspaceServiceLike {
  startSession?(
    workspaceId?: string,
    options?: {
      readonly prompt?: string
      readonly whenDraftExists?: 'replace' | 'append' | 'keep'
    },
  ): void
}

interface UiConversationServiceLike {
  setDraft?(text: string): void
}

interface CordisClientContext {
  slots: {
    inject(slotName: string, factory: () => () => void): () => void
    register(options: Record<string, unknown>, component: (props: any) => ReactElement | null): () => void
  }
  layout: {
    selectPanel(panelId: string | null): void
  }
  get<T = unknown>(name: string): T | undefined
  provide?(name: string, value: unknown): () => void
  effect(fn: () => (() => void) | void, label?: string): void
}

const LAYOUT_INJECTED_CSS = `
.xw-bot-team-panel {
  padding: calc(16px + var(--dsh-frame-top-clearance, 0px)) 24px 28px;
  background: var(--xw-canvas-bg, #FFFFFF);
  color: var(--xw-text-primary, #1C1B1F);
  height: 100%;
  box-sizing: border-box;
  overflow: auto;
}
body[data-ds-dark-theme] .xw-bot-team-panel {
  --xw-canvas-bg: #141422;
  --xw-surface-primary: #1B2030;
  --xw-surface-secondary: #22293B;
  --xw-border-subtle: #2B3347;
  --xw-text-primary: #F3F4F6;
  --xw-text-secondary: #9CA3AF;
  --xw-hover-bg: #2A3248;
  --xw-accent-primary: #4B8FE8;
  --xw-accent-muted: rgba(75, 143, 232, 0.16);
  --xw-warn-bg: rgba(245, 158, 11, 0.16);
  --xw-warn-text: #FBBF24;
}
.xw-bot-team-stack {
  max-width: 1120px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.xw-bot-team-cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 12px;
}
.xw-panel-card {
  max-width: 1120px;
  padding: 18px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  border-radius: 14px;
  background: var(--xw-surface-primary, #FFF);
  line-height: 1.5;
}
.xw-chip-btn {
  padding: 8px 12px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  border-radius: 8px;
  background: var(--xw-surface-secondary, #F4F6FA);
  color: inherit;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.xw-chip-btn:hover {
  background: var(--xw-hover-bg, #EAEEF6);
}
.xw-catalog-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.xw-catalog-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}
.xw-catalog-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-catalog-count {
  font-size: 11px;
  font-weight: 500;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--xw-accent-muted, #E8F0FB);
  color: var(--xw-accent-primary, #0B57D0);
}
.xw-catalog-subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--xw-text-secondary, #667085);
}
.xw-catalog-header-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-catalog-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.xw-catalog-filters {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.xw-filter-pill {
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: transparent;
  color: var(--xw-text-secondary, #667085);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.xw-filter-pill.is-active {
  background: var(--xw-accent-muted, #E8F0FB);
  border-color: var(--xw-accent-primary, #0B57D0);
  color: var(--xw-accent-primary, #0B57D0);
  font-weight: 600;
}
.xw-catalog-search {
  min-width: 220px;
  flex: 1 1 220px;
  max-width: 320px;
  padding: 7px 11px;
  border-radius: 9px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-secondary, #F4F6FA);
  color: inherit;
  font: inherit;
  font-size: 12px;
}
.xw-catalog-import-drawer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: 10px;
  border: 1px dashed var(--xw-border-subtle, #CBD5E1);
  background: var(--xw-surface-secondary, #F8FAFC);
}
.xw-catalog-import-help {
  font-size: 12px;
  color: var(--xw-text-secondary, #667085);
}
.xw-catalog-import-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--xw-border-subtle, #CBD5E1);
  background: var(--xw-surface-primary, #FFFFFF);
  color: inherit;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  resize: vertical;
}
.xw-catalog-import-error {
  font-size: 12px;
  color: #DC2626;
}
.xw-catalog-import-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-catalog-synth-meta {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}
.xw-catalog-select {
  padding: 7px 10px;
  border-radius: 9px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-primary, #FFFFFF);
  color: inherit;
  font: inherit;
  font-size: 12px;
}
.xw-catalog-grid,
.xw-catalog-slot-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 12px;
}
.xw-scenario-card {
  position: relative;
  display: flex;
  flex-direction: column;
  border-radius: 14px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: #0F172A;
  color: #F8FAFC;
  overflow: hidden;
  transition: transform 0.22s ease, border-color 0.22s ease, box-shadow 0.22s ease;
}
.xw-scenario-visual-card {
  min-height: 238px;
}
.xw-scenario-card.is-interactive {
  cursor: pointer;
}
.xw-scenario-card.is-pinned {
  border-color: #60A5FA;
  box-shadow: 0 6px 20px rgba(37, 99, 235, 0.22);
}
.xw-scenario-card.is-interactive:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.28);
}
.xw-scenario-art-bg {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  transition: transform 0.36s cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}
.xw-scenario-visual-card:hover .xw-scenario-art-bg,
.xw-scenario-visual-card:focus-within .xw-scenario-art-bg {
  transform: scale(1.06);
}
.xw-scenario-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgba(10, 18, 36, 0.34) 0%,
    rgba(10, 18, 36, 0.14) 44%,
    rgba(8, 13, 28, 0.86) 100%
  );
  pointer-events: none;
}
.xw-scenario-face {
  position: relative;
  z-index: 1;
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 14px;
  min-height: 210px;
}
.xw-scenario-card-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.xw-scenario-meta-right {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.xw-scenario-pin-btn {
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: rgba(15, 23, 42, 0.45);
  backdrop-filter: blur(8px);
  color: #F1F5F9;
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}
.xw-scenario-pin-btn:hover {
  background: rgba(15, 23, 42, 0.72);
  color: #FFFFFF;
}
.xw-scenario-pin-btn.is-pinned {
  background: rgba(37, 99, 235, 0.85);
  border-color: #93C5FD;
  color: #FFFFFF;
  font-weight: 600;
}
.xw-scenario-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.5);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(255, 255, 255, 0.22);
  color: #E0F2FE;
}
.xw-scenario-gate-chip {
  font-size: 11px;
  font-weight: 500;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.28);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(252, 211, 77, 0.4);
  color: #FEF3C7;
}
.xw-scenario-custom-wrap {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.xw-scenario-custom-chip {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: rgba(15, 23, 42, 0.45);
  color: #E2E8F0;
}
.xw-scenario-plugin-source-chip {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: rgba(15, 23, 42, 0.45);
  color: #E2E8F0;
}
.xw-scenario-remove-btn {
  border: none;
  background: transparent;
  color: #E2E8F0;
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  padding: 2px 4px;
}
.xw-scenario-resting-footer {
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: opacity 0.18s ease;
}
.xw-scenario-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  color: #FFFFFF;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.45);
}
.xw-scenario-resting-caption {
  font-size: 11px;
  color: rgba(226, 232, 240, 0.86);
}
.xw-scenario-hover-sheet {
  position: absolute;
  inset: 44px 0 0 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px 14px;
  background: rgba(9, 15, 32, 0.86);
  backdrop-filter: blur(14px);
  border-top: 1px solid rgba(255, 255, 255, 0.16);
  opacity: 0;
  transform: translateY(14px);
  pointer-events: none;
  overflow-y: auto;
  transition: opacity 0.22s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}
.xw-scenario-visual-card:hover .xw-scenario-hover-sheet,
.xw-scenario-visual-card:focus-within .xw-scenario-hover-sheet {
  opacity: 1;
  transform: translateY(0);
  pointer-events: auto;
}
.xw-scenario-visual-card:hover .xw-scenario-resting-footer,
.xw-scenario-visual-card:focus-within .xw-scenario-resting-footer {
  opacity: 0;
}
.xw-scenario-hover-title {
  font-size: 14px;
  font-weight: 600;
  color: #FFFFFF;
}
.xw-scenario-summary {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: #CBD5E1;
}
.xw-scenario-roles {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 11px;
}
.xw-scenario-role-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.xw-scenario-role-arrow {
  color: #94A3B8;
}
.xw-scenario-role-chip {
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: #F1F5F9;
}
.xw-scenario-deliverable {
  font-size: 12px;
  padding: 6px 9px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.16);
  color: #E2E8F0;
}
.xw-scenario-plugins {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.xw-scenario-plugin-chip {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.16);
  color: #CBD5E1;
}
.xw-scenario-plugin-chip.is-required {
  color: #93C5FD;
  border-color: rgba(147, 197, 253, 0.55);
}
.xw-scenario-actions {
  display: flex;
  gap: 7px;
  flex-wrap: wrap;
  margin-top: auto;
  padding-top: 2px;
}
.xw-frosted-btn {
  padding: 7px 11px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  background: rgba(255, 255, 255, 0.12);
  color: #F8FAFC;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.xw-frosted-btn:hover {
  background: rgba(255, 255, 255, 0.22);
}
.xw-scenario-btn-primary {
  padding: 8px 12px;
  border-radius: 8px;
  border: none;
  background: var(--xw-accent-primary, #0B57D0);
  color: #FFFFFF;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.xw-scenario-btn-primary:hover {
  opacity: 0.92;
}
.xw-detail-view {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.xw-detail-hero {
  position: relative;
  border-radius: 16px;
  overflow: hidden;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: #0B1330;
  color: #F8FAFC;
}
.xw-detail-hero-bg {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  pointer-events: none;
}
.xw-detail-hero-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, rgba(8, 15, 34, 0.84) 0%, rgba(12, 24, 52, 0.68) 100%);
  pointer-events: none;
}
.xw-detail-hero-content {
  position: relative;
  z-index: 1;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.xw-detail-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.xw-detail-topbar-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-detail-title {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  color: #FFFFFF;
}
.xw-detail-summary {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: #E2E8F0;
  max-width: 820px;
}
.xw-detail-hero-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.xw-detail-spec-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.xw-detail-spec-card .xw-scenario-role-chip,
.xw-detail-spec-card .xw-scenario-deliverable,
.xw-detail-spec-card .xw-scenario-plugin-chip {
  background: var(--xw-surface-secondary, #F4F6FA);
  border-color: var(--xw-border-subtle, #E4E8F0);
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-detail-spec-card .xw-scenario-plugin-chip.is-required {
  color: var(--xw-accent-primary, #0B57D0);
  border-color: var(--xw-accent-primary, #0B57D0);
}
.xw-detail-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.xw-detail-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--xw-text-secondary, #667085);
}
.xw-scenario-prompt-preview {
  margin: 0;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-secondary, #F4F6FA);
  color: inherit;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
@media (hover: none) {
  .xw-scenario-visual-card {
    min-height: 200px;
  }
  .xw-scenario-hover-sheet {
    position: relative;
    inset: auto;
    opacity: 1;
    transform: none;
    pointer-events: auto;
  }
  .xw-scenario-resting-footer {
    display: none;
  }
}
.xw-catalog-empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px;
  border-radius: 10px;
  border: 1px dashed var(--xw-border-subtle, #CBD5E1);
  color: var(--xw-text-secondary, #667085);
  font-size: 13px;
}
@media (max-width: 640px) {
  .xw-bot-team-panel {
    padding: calc(12px + var(--dsh-frame-top-clearance, 0px)) 12px 20px;
  }
  .xw-panel-card {
    padding: 14px;
  }
  .xw-catalog-grid,
  .xw-catalog-slot-grid,
  .xw-bot-team-cards-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .xw-catalog-search {
    max-width: none;
    width: 100%;
  }
}
/* The pinned DSH sidebar lays out footer slots horizontally at both widths. */
:is([class$="_collapsed"], [class*="_collapsed "]) [class$="_footerActions"],
.xw-settings-launcher[data-xw-collapsed="true"] {
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
:is([class$="_collapsed"], [class*="_collapsed "]) [class$="_footerActions"] > * {
  max-width: 28px;
  flex-shrink: 0;
}
[data-dsh-bottom-toggle] { display: none !important; }
.xw-session-terminal-row { display: flex; justify-content: flex-end; padding-block: 3px; }
.xw-session-terminal {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 8px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  border-radius: 8px;
  background: var(--xw-surface-primary, #FFF);
  color: var(--xw-text-secondary, #667085);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.xw-session-terminal:hover { background: var(--xw-hover-bg, #EAEEF6); }
.xw-session-terminal:focus-visible { outline: 2px solid var(--xw-accent-primary, #0B57D0); }
[data-composer-card] button[aria-label='提交'],
[data-composer-card] button[aria-label='Submit'] {
  background: var(--xw-accent-primary, #0B57D0);
  color: #FFFFFF;
}
`

function BotTeamIcon({ size = 16 }: { size?: number }): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2.5" y="5" width="11" height="8.5" rx="2.5" />
      <path d="M8 2.5V5M5.75 9v1m4.5-1v1M1 9h1.5m11 0H15" />
    </svg>
  )
}

function pinScenarioToHomeStorage(template: AgentTeamScenarioTemplate, locale: 'zh' | 'en'): void {
  if (typeof window === 'undefined') return
  try {
    const raw = window.localStorage.getItem(HOME_SCENARIO_SLOTS_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    const list: Array<Record<string, unknown>> = Array.isArray(parsed)
      ? parsed.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).slots)
        ? ((parsed as Record<string, unknown>).slots as unknown[]).filter(
            (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'),
          )
        : []

    const nextSlot = {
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

    const padded = [...list]
    while (padded.length < 4) {
      padded.push({})
    }
    const existingIndex = padded.findIndex((item) => item?.scenarioId === template.id)
    const targetIndex = existingIndex >= 0 ? existingIndex : 3
    padded[targetIndex] = nextSlot
    window.localStorage.setItem(HOME_SCENARIO_SLOTS_STORAGE_KEY, JSON.stringify({ version: 1, slots: padded.slice(0, 4) }))
    notifyScenarioStateChanged('home')
  } catch (error) {
    console.warn('[xworkmate-ui-layout] Failed pinning scenario to home slots:', error)
  }
}

export function BotTeamPanel({
  onOpenAgentTeams,
  onOpenMarket,
  onLaunchScenario,
  onPinToHome,
  onSynthesizeViaAgent,
  registry,
  locale = 'zh',
  initialActiveScenarioId = null,
  renderSlot,
}: {
  onOpenAgentTeams: () => void
  onOpenMarket?: () => void
  onLaunchScenario?: (template: AgentTeamScenarioTemplate) => void
  onPinToHome?: (template: AgentTeamScenarioTemplate) => void
  onSynthesizeViaAgent?: (prompt: string) => void
  registry?: AgentTeamScenarioCatalogRegistry
  locale?: 'zh' | 'en'
  initialActiveScenarioId?: string | null
  renderSlot?: (slotName: string, ownerProps: Record<string, unknown>) => ReactNode
}): ReactElement {
  const isZh = locale === 'zh'
  const [activeScenario, setActiveScenario] = useState<AgentTeamScenarioTemplate | null>(() => {
    if (!initialActiveScenarioId) return null
    const pool = registry ? registry.getSnapshot() : CURATED_AGENT_TEAM_SCENARIOS
    return pool.find((item) => item.id === initialActiveScenarioId) ?? null
  })
  const [pinnedIds, setPinnedIds] = useState<readonly string[]>([])

  useEffect(() => {
    const loadedPins = readPinnedScenarioIds()
    if (loadedPins.length > 0) {
      setPinnedIds(loadedPins)
    }
  }, [])

  const handleTogglePin = (templateId: string): void => {
    const nextPinned = togglePinnedScenarioId(pinnedIds, templateId)
    setPinnedIds(nextPinned)
    writePinnedScenarioIds(nextPinned)
  }

  const catalogSlot = !activeScenario && typeof renderSlot === 'function' ? renderSlot('bot-team.catalog', {}) : null
  const isSreScenario = activeScenario?.id === 'sre-closed-loop'
  const statusCardsSlot =
    isSreScenario && typeof renderSlot === 'function'
      ? renderSlot('bot-team.status-cards', { scenarioId: activeScenario.id })
      : null
  const liveSectionSlot =
    isSreScenario && typeof renderSlot === 'function'
      ? renderSlot('bot-team.sections', { scenarioId: activeScenario.id })
      : null
  const detailSlot =
    activeScenario && typeof renderSlot === 'function'
      ? renderSlot('bot-team.scenario-detail', { scenarioId: activeScenario.id, template: activeScenario })
      : null

  return (
    <section className="xw-bot-team-panel" data-xw-panel="bot-team">
      <div className="xw-bot-team-stack">
        {activeScenario ? (
          <AgentTeamScenarioDetailView
            template={activeScenario}
            locale={locale}
            isPinned={pinnedIds.includes(activeScenario.id)}
            onBack={() => setActiveScenario(null)}
            onTogglePin={handleTogglePin}
            onPinToHome={onPinToHome}
            onLaunchTemplate={onLaunchScenario}
            statusCardsSlot={statusCardsSlot}
            liveSectionSlot={liveSectionSlot}
            detailSlot={detailSlot}
          />
        ) : (
          <>
            <div className="xw-panel-card">
              <h2 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 600 }}>Bot 团队 · Agent Teams</h2>
              <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--xw-text-secondary, #667085)' }}>
                {isZh
                  ? '多智能体协同由 @nanmicoder/dsh-agent-teams 驱动；点击下方场景卡片可进入对应团队详情、实时运行面板与连接器状态，并支持插件通过 bot-team.catalog / bot-team.scenario-detail 扩展。'
                  : 'Multi-agent collaboration powered by @nanmicoder/dsh-agent-teams; click any scenario card to inspect its detail workflow and runtime status, extensible via bot-team.catalog and bot-team.scenario-detail.'}
              </p>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="xw-chip-btn"
                  onClick={onOpenAgentTeams}
                >
                  {isZh ? '打开 AgentTeams 实时监控' : 'Open AgentTeams Monitor'}
                </button>
                {onOpenMarket && (
                  <button
                    type="button"
                    className="xw-chip-btn"
                    onClick={onOpenMarket}
                  >
                    {isZh ? '打开插件市场' : 'Open Plugin Market'}
                  </button>
                )}
              </div>
            </div>
            <AgentTeamsCatalogSection
              locale={locale}
              registry={registry}
              pinnedIds={pinnedIds}
              onTogglePin={handleTogglePin}
              onSelectTemplate={(template) => setActiveScenario(template)}
              extraSlotCards={catalogSlot}
              onLaunchTemplate={onLaunchScenario}
              onPinToHome={onPinToHome}
              onSynthesizeViaAgent={onSynthesizeViaAgent}
              onOpenMarket={onOpenMarket}
            />
          </>
        )}
      </div>
    </section>
  )
}

function ConnectedBotTeamPanel({
  ctx,
  registry,
  onOpenAgentTeams,
  onOpenMarket,
  onLaunchScenario,
  onPinToHome,
  onSynthesizeViaAgent,
  renderSlot,
}: {
  ctx: CordisClientContext
  registry: AgentTeamScenarioCatalogRegistry
  onOpenAgentTeams: () => void
  onOpenMarket: () => void
  onLaunchScenario: (template: AgentTeamScenarioTemplate, locale?: 'zh' | 'en') => void
  onPinToHome: (template: AgentTeamScenarioTemplate, locale?: 'zh' | 'en') => void
  onSynthesizeViaAgent: (prompt: string) => void
  renderSlot?: (slotName: string, ownerProps: Record<string, unknown>) => ReactNode
}): ReactElement {
  const localeService = ctx.get<LocaleServiceLike>('locale')
  const activeLocale = useSyncExternalStore(
    (listener) => (localeService?.subscribe ? localeService.subscribe(listener) : () => undefined),
    () => localeService?.getSnapshot?.()?.active ?? 'zh',
    () => 'zh',
  )
  const resolvedLocale: 'zh' | 'en' = activeLocale.startsWith('zh') ? 'zh' : 'en'

  return createElement(BotTeamPanel, {
    locale: resolvedLocale,
    registry,
    onOpenAgentTeams,
    onOpenMarket,
    onLaunchScenario: (template) => onLaunchScenario(template, resolvedLocale),
    onPinToHome: (template) => onPinToHome(template, resolvedLocale),
    onSynthesizeViaAgent,
    renderSlot,
  })
}

interface TerminalSidebar {
  getTab(type: string): unknown
  isTabEnabled(type: string): boolean
  openTab(seed: { type: 'terminal-bottom'; target: 'bottom' }, scope: { sessionId: string }): void
}

export function SessionTerminalButton({ ctx, sessionId }: { ctx: CordisClientContext; sessionId: string }): ReactElement | null {
  const sidebar = ctx.get<TerminalSidebar>('betterSidebar')
  if (!sidebar?.getTab('terminal-bottom') || !sidebar.isTabEnabled('terminal-bottom') || !ctx.get('webTerminals')) return null

  return (
    <div className="xw-session-terminal-row">
      <button
        type="button"
        className="xw-session-terminal"
        data-xw-session-terminal
        onClick={() => sidebar.openTab({ type: 'terminal-bottom', target: 'bottom' }, { sessionId })}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor"
          strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="1.75" y="2.5" width="12.5" height="11" rx="2" />
          <path d="m4.5 6 2 2-2 2m4 0h3" />
        </svg>
        会话终端
      </button>
    </div>
  )
}

function SessionTerminalFrame({ ctx, children }: { ctx: CordisClientContext; children: ReactNode }): ReactElement {
  const frame = useRef<HTMLDivElement>(null)
  const [placement, setPlacement] = useState<{ node: HTMLDivElement; sessionId: string } | null>(null)

  useLayoutEffect(() => {
    const root = frame.current
    const content = root?.closest('[data-conversation-content]')
    if (!root || !content) return

    const node = document.createElement('div')
    const attach = () => {
      const sessionId = content.getAttribute('data-conversation-session')
      // DSH does not render the session-scoped Composer slot before model configuration.
      const dock = root.querySelector('[data-composer-dock]')
      if (!sessionId || !dock) {
        node.remove()
        setPlacement(null)
        return
      }
      if (node.parentElement !== dock) dock.append(node)
      setPlacement((current) => current?.sessionId === sessionId ? current : { node, sessionId })
    }

    const observer = new MutationObserver(attach)
    observer.observe(root, { subtree: true, childList: true })
    observer.observe(content, { attributes: true, attributeFilter: ['data-conversation-session'] })
    attach()
    return () => {
      observer.disconnect()
      node.remove()
    }
  }, [])

  return (
    <div ref={frame} style={{ display: 'contents' }}>
      {children}
      {placement && createPortal(<SessionTerminalButton ctx={ctx} sessionId={placement.sessionId} />, placement.node)}
    </div>
  )
}

export const inject = ['slots', 'layout']

export function apply(ctx: CordisClientContext): void {
  if (typeof document !== 'undefined') {
    ctx.effect(() => {
      const style = document.createElement('style')
      style.dataset.plugin = '@ai-workspace-lab/xworkmate-ui-layout'
      style.textContent = LAYOUT_INJECTED_CSS
      document.head.appendChild(style)
      return () => {
        style.remove()
      }
    }, 'xworkmate-ui-layout: polish styles')
  }

  const catalogRegistry = createAgentTeamScenarioCatalogRegistry(CURATED_AGENT_TEAM_SCENARIOS)
  if (typeof ctx.provide === 'function') {
    ctx.provide('agentTeamsCatalog', catalogRegistry)
  }

  const openAgentTeams = (): void => {
    ctx.layout.selectPanel(null)
    const tryOpen = (): boolean => {
      const sidebarRight = ctx.get<{ openTab?: (kind: string) => void }>('sidebarRight')
      if (typeof sidebarRight?.openTab !== 'function') return false
      try {
        sidebarRight.openTab('agent-teams')
        return true
      } catch (error) {
        console.warn('[xworkmate-ui-layout] deferred openTab("agent-teams") retry:', error)
        return false
      }
    }
    if (!tryOpen() && typeof setTimeout === 'function') {
      setTimeout(() => {
        tryOpen()
      }, 0)
    }
  }

  const openMarket = (): void => {
    ctx.layout.selectPanel('plugins')
  }

  const dispatchPromptToTaskSession = (prompt: string, whenDraftExists: 'append' | 'replace' = 'append'): void => {
    const uiWorkspace = ctx.get<UiWorkspaceServiceLike>('uiWorkspace')
    const uiConversation = ctx.get<UiConversationServiceLike>('uiConversation')
    if (uiWorkspace?.startSession) {
      uiWorkspace.startSession(undefined, { prompt, whenDraftExists })
    } else if (uiConversation?.setDraft) {
      uiConversation.setDraft(prompt)
    }
    ctx.layout.selectPanel(null)
  }

  const handleLaunchScenario = (template: AgentTeamScenarioTemplate, locale: 'zh' | 'en' = 'zh'): void => {
    const uiWorkspace = ctx.get<UiWorkspaceServiceLike>('uiWorkspace')
    const uiConversation = ctx.get<UiConversationServiceLike>('uiConversation')
    attachScenarioToTaskSession(
      template,
      {
        startSessionWithPrompt: uiWorkspace?.startSession
          ? (prompt, whenDraftExists = 'append') => uiWorkspace.startSession?.(undefined, { prompt, whenDraftExists })
          : undefined,
        setComposerDraft: uiConversation?.setDraft
          ? (prompt) => uiConversation.setDraft?.(prompt)
          : undefined,
        selectConversationPanel: () => ctx.layout.selectPanel(null),
      },
      locale,
      { mode: 'append' },
    )
  }

  const handlePinToHome = (template: AgentTeamScenarioTemplate, locale: 'zh' | 'en' = 'zh'): void => {
    pinScenarioToHomeStorage(template, locale)
  }

  const handleSynthesizeViaAgent = (prompt: string): void => {
    dispatchPromptToTaskSession(prompt, 'append')
  }

  ctx.slots.inject('main', () =>
    ctx.slots.register(
      {
        name: 'main',
        key: 'bot-team',
        children: {
          'bot-team.catalog': { kind: 'list', scope: 'root' },
          'bot-team.scenario-detail': { kind: 'list', scope: 'root' },
          'bot-team.status-cards': { kind: 'list', scope: 'root' },
          'bot-team.sections': { kind: 'list', scope: 'root' },
        },
      },
      ({ renderSlot }: { renderSlot?: (slotName: string, ownerProps: Record<string, unknown>) => ReactNode }) =>
        createElement(ConnectedBotTeamPanel, {
          ctx,
          registry: catalogRegistry,
          onOpenAgentTeams: openAgentTeams,
          onOpenMarket: openMarket,
          onLaunchScenario: handleLaunchScenario,
          onPinToHome: handlePinToHome,
          onSynthesizeViaAgent: handleSynthesizeViaAgent,
          renderSlot,
        }),
    ),
  )

  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register(
      { name: 'sidebar.panellist', id: 'bot-team', order: 5, label: () => 'Bot 团队' },
      ({ size }: { size?: number }) => <BotTeamIcon size={size} />,
    ),
  )

  ctx.slots.inject('conversation.hero.frame', () =>
    ctx.slots.register(
      { name: 'conversation.hero.frame', id: 'xworkmate-session-terminal-frame' },
      ({ children }: { children: ReactNode }) => createElement(SessionTerminalFrame, { ctx, children }),
    ),
  )
}
