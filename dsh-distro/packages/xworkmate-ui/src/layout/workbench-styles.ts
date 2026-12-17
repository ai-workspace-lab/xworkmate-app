import { SCENARIO_CONFIG_DIMENSIONS_CSS } from './scenario-config-styles.js'

export const LAYOUT_INJECTED_CSS = `
.xw-bot-team-panel {
  padding: calc(16px + var(--dsh-frame-top-clearance, 0px)) 24px 28px;
  background: var(--xw-canvas-bg, #FFFFFF);
  color: var(--xw-text-primary, #1C1B1F);
  height: 100%;
  box-sizing: border-box;
  overflow: auto;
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
  border-radius: var(--xw-radius-card, 14px);
  background: var(--xw-surface-primary, #FFF);
  box-shadow: var(--xw-shadow-card, none);
  backdrop-filter: var(--xw-panel-material, none);
  line-height: 1.5;
}
.xw-chip-btn {
  padding: 8px 12px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  border-radius: var(--xw-radius-control, 8px);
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
  border-radius: var(--xw-radius-chip, 999px);
  background: var(--xw-accent-muted, #E8F0FB);
  color: var(--xw-accent-text, #0B57D0);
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
  border-radius: var(--xw-radius-chip, 999px);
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
  color: var(--xw-accent-text, #0B57D0);
  font-weight: 600;
}
.xw-catalog-search {
  min-width: 220px;
  flex: 1 1 220px;
  max-width: 320px;
  padding: 7px 11px;
  border-radius: var(--xw-radius-control, 9px);
  border: 1px solid var(--xw-control-border, #E4E8F0);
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
  border-radius: var(--xw-radius-card, 10px);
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
  border-radius: var(--xw-radius-control, 8px);
  border: 1px solid var(--xw-control-border, #CBD5E1);
  background: var(--xw-surface-primary, #FFFFFF);
  color: inherit;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  resize: vertical;
}
.xw-catalog-import-error {
  font-size: 12px;
  color: var(--xw-danger, #B42318);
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
  border-radius: var(--xw-radius-control, 9px);
  border: 1px solid var(--xw-control-border, #E4E8F0);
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
  border-radius: var(--xw-radius-card, 14px);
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
  border-color: var(--xw-focus-ring, #60A5FA);
  box-shadow: var(--xw-shadow-raised, 0 6px 20px rgba(37, 99, 235, 0.22));
}
.xw-scenario-card.is-interactive:hover {
  transform: translateY(-2px);
  box-shadow: var(--xw-shadow-raised, 0 12px 28px rgba(15, 23, 42, 0.28));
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
  background: var(--xw-button-fill, #0B57D0);
  border-color: var(--xw-focus-ring, #93C5FD);
  color: var(--xw-accent-foreground, #FFFFFF);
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
  /* Compose translucent theme surfaces over their own canvas to keep text contrast independent of artwork. */
  background: linear-gradient(var(--xw-surface-primary, #FFFFFF), var(--xw-surface-primary, #FFFFFF))
    var(--xw-canvas-bg, #FFFFFF);
  border-top: 1px solid var(--xw-border-subtle, #E4E8F0);
  color: var(--xw-text-primary, #1C1B1F);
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
  color: inherit;
}
.xw-scenario-summary {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--xw-text-secondary, #667085);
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
  color: var(--xw-text-muted, #667085);
}
.xw-scenario-role-chip {
  padding: 2px 7px;
  border-radius: var(--xw-radius-chip, 6px);
  background: var(--xw-surface-secondary, #F4F6FA);
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-scenario-deliverable {
  font-size: 12px;
  padding: 6px 9px;
  border-radius: var(--xw-radius-control, 8px);
  background: var(--xw-surface-secondary, #F4F6FA);
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-scenario-plugins {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.xw-scenario-plugin-chip {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: var(--xw-radius-chip, 6px);
  background: var(--xw-surface-secondary, #F4F6FA);
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  color: var(--xw-text-secondary, #667085);
}
.xw-scenario-plugin-chip.is-required {
  background: var(--xw-accent-muted, #E8F0FB);
  color: var(--xw-accent-text, #0B57D0);
  border-color: var(--xw-focus-ring, #0B57D0);
}
.xw-scenario-skills,
.xw-scenario-workspaces {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.xw-scenario-skill-chip,
.xw-scenario-workspace-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  padding: 2px 7px;
  border-radius: var(--xw-radius-chip, 6px);
  background: var(--xw-surface-secondary, #F4F6FA);
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  color: var(--xw-text-secondary, #667085);
}
.xw-scenario-skill-chip.is-required {
  background: var(--xw-accent-muted, #E8F0FB);
  color: var(--xw-accent-text, #0B57D0);
  border-color: var(--xw-focus-ring, #0B57D0);
}
.xw-scenario-workspace-chip {
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-scenario-workspace-meta {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10px;
  color: var(--xw-text-muted, #667085);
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
  border-radius: var(--xw-radius-control, 8px);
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
.xw-scenario-hover-sheet .xw-frosted-btn {
  border-color: var(--xw-control-border, #CBD5E1);
  background: var(--xw-surface-secondary, #F4F6FA);
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-scenario-hover-sheet .xw-frosted-btn:hover {
  background: var(--xw-hover-bg, #EAEEF6);
}
.xw-scenario-btn-primary {
  padding: 8px 12px;
  border-radius: var(--xw-radius-control, 8px);
  border: none;
  background: var(--xw-button-fill, #0B57D0);
  color: var(--xw-accent-foreground, #FFFFFF);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.xw-scenario-btn-primary:hover {
  background: var(--xw-button-hover, #0842A0);
}
.xw-detail-view {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.xw-detail-hero {
  position: relative;
  border-radius: var(--xw-radius-card, 16px);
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
  border-radius: var(--xw-radius-control, 10px);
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
  border-radius: var(--xw-radius-card, 10px);
  border: 1px dashed var(--xw-border-subtle, #CBD5E1);
  color: var(--xw-text-secondary, #667085);
  font-size: 13px;
}
:is(
  .xw-chip-btn, .xw-filter-pill, .xw-catalog-search, .xw-catalog-import-textarea,
  .xw-catalog-select, .xw-scenario-card, .xw-scenario-pin-btn, .xw-scenario-remove-btn,
  .xw-frosted-btn, .xw-scenario-btn-primary
):focus-visible {
  outline: 2px solid var(--xw-focus-ring, #0B57D0);
  outline-offset: 2px;
}
:is(.xw-scenario-card, .xw-scenario-pin-btn):focus-visible {
  outline-offset: -3px;
}
@media (prefers-reduced-motion: reduce) {
  .xw-scenario-card,
  .xw-scenario-art-bg,
  .xw-scenario-hover-sheet,
  .xw-scenario-resting-footer {
    transition: none;
  }
  .xw-scenario-card.is-interactive:hover,
  .xw-scenario-visual-card:hover .xw-scenario-art-bg,
  .xw-scenario-visual-card:focus-within .xw-scenario-art-bg {
    transform: none;
  }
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
.xw-session-terminal {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  min-width: 0;
  height: 28px;
  padding: 0 8px;
  border: none;
  border-radius: var(--xw-radius-control, 8px);
  outline: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary, var(--xw-text-secondary, #667085));
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease;
}
@media (hover: hover) {
  .xw-session-terminal:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover, var(--xw-hover-bg, #EAEEF6));
    color: var(--dsw-alias-label-primary, var(--xw-text-primary, #101828));
  }
}
.xw-session-terminal:focus-visible {
  box-shadow: 0 0 0 2px var(--xw-focus-ring, #0B57D0);
}
.xw-session-terminal-icon {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
}
.xw-session-terminal-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@container (max-width: 460px) {
  .xw-session-terminal {
    padding: 0 7px;
  }
  .xw-session-terminal-label {
    display: none;
  }
}
.xw-web-pane-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  min-height: 0;
  background: var(--xw-canvas-bg, #FFFFFF);
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-web-pane-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 14px;
  padding-top: calc(8px + var(--dsh-frame-top-clearance, 0px));
  border-bottom: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-primary, #FFFFFF);
  flex-shrink: 0;
}
.xw-web-pane-switcher,
.xw-web-pane-nav-controls {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.xw-web-pane-url-form {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1 1 260px;
  min-width: 0;
}
.xw-web-pane-url-input {
  flex: 1 1 auto;
  max-width: none;
  min-width: 140px;
}
.xw-web-pane-error {
  padding: 6px 14px;
  font-size: 12px;
  color: #B42318;
  background: rgba(239, 68, 68, 0.08);
  border-bottom: 1px solid rgba(239, 68, 68, 0.25);
}
.xw-web-pane-viewport {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.xw-web-pane-iframe {
  width: 100%;
  height: 100%;
  border: none;
  background: #FFFFFF;
}
.xw-web-pane-native-placeholder,
.xw-web-pane-fallback-card {
  margin: auto;
  max-width: 520px;
  padding: 24px;
  border-radius: var(--xw-radius-card, 14px);
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-primary, #FFFFFF);
  text-align: center;
}
.xw-web-pane-fallback-title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 6px;
}
.xw-web-pane-fallback-desc {
  margin: 0 0 16px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--xw-text-secondary, #667085);
  overflow-wrap: anywhere;
}
` + SCENARIO_CONFIG_DIMENSIONS_CSS
