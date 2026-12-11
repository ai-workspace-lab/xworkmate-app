export const APPEARANCE_THEMES_CSS = `
[data-content-phase="hero"] [class$="_headline"]:has(.xw-hero-identity) > [class$="_titleGroup"],
[data-home-whale] { display: none; }
.xw-hero-identity { display: inline-flex; align-items: center; gap: 12px; }
.xw-hero-identity svg { flex: none; }
[data-slot="settings.general.item"] > :has(+ .xw-appearance-themes),
[data-slot="settings.general.item"] > :has(+ [data-slot-item] .xw-appearance-themes) {
  border-bottom: none !important;
  padding-bottom: 10px !important;
}
[data-xw-theme-catalog] {
  display: flex;
  min-inline-size: 0;
  flex-direction: column;
  gap: 12px;
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-appearance-themes {
  padding: 6px 0 20px;
  border-bottom: 1px solid var(--xw-border-subtle, #E4E8F0);
}
.xw-appearance-themes.is-collapsed { padding-block-end: 12px; }
.xw-theme-studio {
  padding: 16px;
  border-radius: var(--xw-radius-card, 14px);
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background-color: var(--xw-surface-primary, #FFFFFF);
}
.xw-theme-collapse-header,
.xw-theme-toolbar,
.xw-theme-io-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.xw-theme-collapse-trigger {
  flex: 1 1 240px;
  min-inline-size: 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  min-block-size: 36px;
  padding: 6px 8px;
  border: 0;
  border-radius: var(--xw-radius-control, 8px);
  background: transparent;
  color: inherit;
  text-align: start;
  font: inherit;
  cursor: pointer;
}
.xw-theme-gallery-title-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  min-inline-size: 0;
  gap: 6px 10px;
}
.xw-theme-section-label { font-size: 13px; font-weight: 650; }
.xw-theme-studio-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-inline-size: 0;
  overflow-wrap: anywhere;
  color: var(--xw-text-secondary, #535F73);
  font-size: 11px;
  font-weight: 550;
}
.xw-theme-chevron {
  flex: none;
  color: var(--xw-text-secondary, #535F73);
  font-size: 11px;
}
.xw-theme-body, .xw-theme-io-drawer, .xw-theme-io-section {
  display: flex;
  min-inline-size: 0;
  flex-direction: column;
  gap: 10px;
}
.xw-theme-io-drawer {
  padding: 12px;
  border: 1px solid var(--xw-border-strong, #CBD5E1);
  border-radius: var(--xw-radius-card, 14px);
  background-color: var(--xw-surface-secondary, #F4F6FA);
}
.xw-theme-io-help, .xw-theme-io-feedback, .xw-theme-import-error {
  overflow-wrap: anywhere;
  font-size: 12px;
  color: var(--xw-text-secondary, #535F73);
}
.xw-theme-import-error { color: var(--xw-danger, #A43936); }
.xw-theme-io-feedback { color: var(--xw-accent-text, #0842A0); }

[data-xw-theme-catalog] :is(input[type="search"], textarea) {
  box-sizing: border-box;
  min-inline-size: 0;
  min-block-size: 32px;
  border: 1px solid var(--xw-control-border, #748197);
  border-radius: var(--xw-radius-control, 8px);
  padding: 6px 9px;
  background-color: var(--xw-surface-primary, #FFFFFF);
  color: var(--xw-text-primary, #1C1B1F);
  font: inherit;
  font-size: 12px;
}
[data-xw-theme-catalog] :is(input[type="search"], textarea)::placeholder {
  color: var(--xw-text-muted, #586477);
  opacity: 1;
}
.xw-theme-search { flex: 1 1 146px; }
.xw-theme-import-textarea { inline-size: 100%; resize: vertical; }
[data-xw-theme-catalog] :is(.xw-theme-ghost-btn, .xw-theme-apply-btn, .xw-segmented-tab) {
  min-block-size: 32px;
  padding: 4px 10px;
  border: 1px solid transparent;
  border-radius: var(--xw-radius-control, 8px);
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 12px;
  font-weight: 550;
  cursor: pointer;
}
[data-xw-theme-catalog] .xw-theme-ghost-btn {
  border-color: var(--xw-border-subtle, #E4E8F0);
  background-color: var(--xw-surface-secondary, #F4F6FA);
}
[data-xw-theme-catalog] .xw-theme-apply-btn {
  background-color: var(--xw-button-fill, #0B57D0);
  color: var(--xw-accent-foreground, #FFFFFF);
}
[data-xw-theme-catalog] .xw-segmented-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 2px;
  padding: 3px;
  border-radius: min(var(--xw-radius-card, 14px), 12px);
  background: var(--xw-surface-secondary, #F4F6FA);
}
[data-xw-theme-catalog] .xw-segmented-tab.is-active {
  background-color: var(--xw-accent-muted, #E8F0FB);
  color: var(--xw-accent-text, #0842A0);
  font-weight: 650;
}
[data-xw-theme-catalog] :is(.xw-theme-collapse-trigger, .xw-theme-ghost-btn, .xw-segmented-tab:not(.is-active)):hover {
  background-color: var(--xw-hover-bg, #EAEEF6);
}
[data-xw-theme-catalog] .xw-theme-apply-btn:hover { background-color: var(--xw-button-hover, #0842A0); }
[data-xw-theme-catalog] :is(button, input, textarea):focus-visible {
  outline: 2px solid var(--xw-focus-ring, #0B57D0);
  outline-offset: 2px;
}

.xw-theme-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 155px), 1fr));
  gap: 12px;
  align-items: stretch;
}
.xw-theme-card {
  position: relative;
  display: flex;
  min-inline-size: 0;
  flex-direction: column;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  border-radius: var(--xw-radius-card, 14px);
  background-color: var(--xw-surface-primary, #FFFFFF);
  box-shadow: var(--xw-shadow-card, none);
  transition: border-color 140ms ease, box-shadow 140ms ease;
}
.xw-theme-card.is-active {
  border-color: var(--xw-focus-ring, #0B57D0);
  box-shadow: 0 0 0 1px var(--xw-focus-ring, #0B57D0);
}
.xw-theme-card-select {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-inline-size: 0;
  padding: 0;
  border: 0;
  border-radius: inherit;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;
}
.xw-theme-preview {
  position: relative;
  display: block;
  inline-size: 100%;
  aspect-ratio: 2 / 1;
  border-start-start-radius: inherit;
  border-start-end-radius: inherit;
  overflow: hidden;
  background-color: var(--xw-surface-secondary, #F4F6FA);
}
.xw-theme-art-bg {
  display: block;
  inline-size: 100%;
  block-size: 100%;
  object-fit: cover;
}
.xw-theme-active-chip {
  position: absolute;
  inset-block-start: 7px;
  inset-inline-end: 7px;
  display: grid;
  place-items: center;
  inline-size: 22px;
  block-size: 22px;
  border: 1px solid var(--xw-surface-primary, #FFFFFF);
  border-radius: 50%;
  background-color: var(--xw-button-fill, #0B57D0);
  color: var(--xw-accent-foreground, #FFFFFF);
  font-size: 13px;
  font-weight: 700;
}
.xw-theme-resting-footer {
  display: grid;
  gap: 2px;
  inline-size: 100%;
  box-sizing: border-box;
  padding: 9px 11px 3px;
  overflow-wrap: anywhere;
}
.xw-theme-card-title {
  color: var(--xw-text-primary, #1C1B1F);
  font-size: 13px;
  font-weight: 650;
  line-height: 1.25;
}
.xw-theme-subtitle, .xw-theme-auto-caption {
  color: var(--xw-text-secondary, #535F73);
  font-size: 11.5px;
  line-height: 1.35;
}
.xw-theme-auto-caption {
  margin-block-start: 4px;
  color: var(--xw-accent-text, #0842A0);
}
.xw-theme-card-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  justify-content: flex-end;
  padding: 0 7px 5px 11px;
}
.xw-theme-card-actions :is(.xw-theme-details-btn, .xw-theme-remove-btn) {
  display: grid;
  place-items: center;
  flex: none;
  inline-size: 28px;
  block-size: 28px;
  border: 0;
  border-radius: var(--xw-radius-control, 8px);
  background: transparent;
  color: var(--xw-text-secondary, #535F73);
  cursor: pointer;
}
.xw-theme-card-actions button:hover { background-color: var(--xw-hover-bg, #EAEEF6); }
.xw-theme-details-btn > span {
  display: grid;
  place-items: center;
  inline-size: 14px;
  block-size: 14px;
  border-radius: 50%;
  border: 1px solid currentColor;
  font: 650 10px/1 system-ui, sans-serif;
}
.xw-theme-swatches, .xw-theme-mini-swatches {
  display: inline-flex;
  flex: none;
  gap: 4px;
}
.xw-theme-swatches { margin-inline-end: auto; }
.xw-theme-swatches > span, .xw-theme-mini-swatches > span {
  display: block;
  inline-size: 11px;
  block-size: 11px;
  border: 1px solid var(--xw-control-border, #748197);
  border-radius: 50%;
}
.xw-theme-mini-swatches > span { inline-size: 8px; block-size: 8px; }
.xw-theme-hover-sheet {
  display: none;
  padding: 10px;
  border: 1px solid var(--xw-border-strong, #CBD5E1);
  border-radius: min(var(--xw-radius-card, 14px), 12px);
  background-color: var(--xw-surface-secondary, #F4F6FA);
  color: var(--xw-text-primary, #1C1B1F);
  box-shadow: var(--xw-shadow-raised, none);
  overflow-wrap: anywhere;
}
.xw-theme-hover-sheet[data-open="true"] {
  display: block;
  margin: 0 7px 7px;
  animation: xw-theme-details-in 140ms ease-out both;
}
@keyframes xw-theme-details-in {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
}
.xw-theme-hover-summary { margin: 0; font-size: 12px; line-height: 1.4; }
.xw-theme-highlights { display: flex; flex-wrap: wrap; gap: 4px; margin-block-start: 8px; }
.xw-theme-highlight-chip {
  border-radius: var(--xw-radius-chip, 8px);
  padding: 2px 6px;
  background-color: var(--xw-accent-muted, #E8F0FB);
  color: var(--xw-accent-text, #0842A0);
  font-size: 10.5px;
  line-height: 1.35;
}
.xw-theme-empty {
  grid-column: 1 / -1;
  margin: 4px 0;
  font-size: 12px;
  color: var(--xw-text-secondary, #535F73);
}
@media (hover: hover) and (pointer: fine) {
  .xw-theme-card:hover:not(.is-active) { border-color: var(--xw-control-border, #748197); }
  .xw-theme-card:has(.xw-theme-hover-sheet[data-open="true"]) { z-index: 1; }
  .xw-theme-hover-sheet[data-open="true"] {
    position: absolute;
    inset: 5px 5px auto;
    pointer-events: none;
    margin: 0;
  }
  .xw-theme-hover-sheet[data-pinned="true"] { pointer-events: auto; }
}
@media (hover: none), (pointer: coarse) {
  .xw-theme-card-actions :is(.xw-theme-details-btn, .xw-theme-remove-btn) {
    inline-size: 44px;
    block-size: 44px;
  }
  [data-xw-theme-catalog] :is(.xw-theme-ghost-btn, .xw-theme-apply-btn, .xw-segmented-tab, input[type="search"]) {
    min-block-size: 44px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .xw-theme-card { transition: none; }
  .xw-theme-hover-sheet[data-open="true"] { animation: none; }
}
`
