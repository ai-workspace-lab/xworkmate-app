export const HOME_INJECTED_CSS = `
.xw-inspiration-host {
  width: 100%;
  max-width: var(--dsh-composer-card-max-width, 760px);
  margin: 8px auto 0;
  box-sizing: border-box;
}

.xw-home-root {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.xw-home-root.is-collapsed {
  gap: 0;
}

.xw-inspiration-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  min-height: 28px;
}

.xw-inspiration-header-left,
.xw-inspiration-header-right,
.xw-carousel-tabs,
.xw-carousel-nav,
.xw-carousel-dots {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.xw-inspiration-title-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border: none;
  border-radius: var(--xw-radius-control, 8px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, var(--xw-text-secondary, #667085));
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.xw-inspiration-title-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, var(--xw-hover-bg, #EAEEF6));
  color: var(--dsw-alias-label-primary, var(--xw-text-primary, #1C1B1F));
}

.xw-inspiration-spark {
  color: var(--dsw-alias-state-business-primary, var(--xw-accent-primary, #0B57D0));
}

.xw-carousel-tab,
.xw-carousel-nav-btn,
.xw-inspiration-toggle-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border-radius: var(--xw-radius-chip, 999px);
  border: 1px solid var(--dsw-alias-border-l2, var(--xw-border-subtle, #E4E8F0));
  background: var(--dsw-specific-surface-primary, var(--xw-surface-primary, #FFFFFF));
  color: var(--dsw-alias-label-secondary, var(--xw-text-secondary, #667085));
  font: inherit;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease, color 120ms ease;
}

.xw-carousel-nav-btn {
  width: 24px;
  padding: 0;
}

.xw-carousel-tab:hover,
.xw-carousel-nav-btn:hover,
.xw-inspiration-toggle-btn:hover {
  border-color: var(--dsw-alias-state-business-primary, var(--xw-accent-primary, #0B57D0));
  background: var(--dsw-alias-interactive-bg-hover, var(--xw-hover-bg, #EAEEF6));
  color: var(--dsw-alias-label-primary, var(--xw-text-primary, #1C1B1F));
}

.xw-carousel-tab.is-active,
.xw-carousel-nav-btn.is-active {
  background: var(--xw-accent-muted, #E8F0FB);
  border-color: var(--dsw-alias-state-business-primary, var(--xw-accent-primary, #0B57D0));
  color: var(--xw-accent-text, #0B57D0);
  font-weight: 600;
}

.xw-carousel-counter {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-caption, var(--xw-text-secondary, #667085));
  padding: 0 2px;
}

.xw-inspiration-viewport {
  width: 100%;
  animation: xw-inspiration-fade 180ms ease;
}

@keyframes xw-inspiration-fade {
  from {
    opacity: 0;
    transform: translateY(3px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.xw-starter-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  width: 100%;
  margin: 0 auto;
}

.xw-starter-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  padding: 9px 12px;
  min-width: 0;
  border-radius: var(--xw-radius-card, 14px);
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-primary, #FFFFFF);
  color: var(--xw-text-primary, #1C1B1F);
  backdrop-filter: var(--xw-panel-material, none);
  box-shadow: var(--xw-shadow-card, none);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;
}

.xw-starter-card:hover {
  border-color: var(--xw-accent-primary, #0B57D0);
  background: var(--xw-surface-secondary, #F4F6FA);
  transform: translateY(-1px);
  box-shadow: var(--xw-shadow-raised, 0 6px 18px rgba(11, 87, 208, 0.08));
}

.xw-starter-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: 8px;
}

.xw-starter-card-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--xw-text-primary, #1C1B1F);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.xw-starter-card-badge {
  flex: 0 0 auto;
  font-size: 11px;
  font-weight: 500;
  padding: 2px 8px;
  overflow-wrap: anywhere;
  border-radius: var(--xw-radius-chip, 999px);
  background: var(--xw-accent-muted, #E8F0FB);
  color: var(--xw-accent-text, #0B57D0);
}

.xw-starter-card-desc {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--xw-text-secondary, #667085);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.xw-starter-card:focus-visible,
.xw-inspiration-title-btn:focus-visible,
.xw-home-mini-btn:focus-visible,
.xw-home-tab-btn:focus-visible,
.xw-home-primary-btn:focus-visible,
.xw-home-select:focus-visible,
.xw-home-input:focus-visible,
.xw-home-textarea:focus-visible,
.xw-carousel-tab:focus-visible,
.xw-carousel-nav-btn:focus-visible,
.xw-inspiration-toggle-btn:focus-visible,
.xw-carousel-dot:focus-visible {
  outline: 2px solid var(--xw-focus-ring, #0B57D0);
  outline-offset: 2px;
}

.xw-inspiration-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.xw-carousel-dot {
  width: 6px;
  height: 6px;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: var(--xw-control-border, #CBD5E1);
  cursor: pointer;
  transition: width 140ms ease, background-color 140ms ease;
}

.xw-carousel-dot.is-active {
  width: 16px;
  background: var(--dsw-alias-state-business-primary, var(--xw-accent-primary, #0B57D0));
}

@media (max-width: 600px) {
  .xw-starter-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (prefers-reduced-motion: reduce) {
  .xw-starter-card,
  .xw-inspiration-viewport,
  .xw-carousel-dot {
    animation: none;
    transition: none;
  }
  .xw-starter-card:hover {
    transform: none;
  }
}

.xw-attached-scenario-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  width: 100%;
  max-width: var(--dsh-composer-card-max-width, 760px);
  margin: 0 auto;
  box-sizing: border-box;
  padding: 6px 10px;
  border-radius: var(--xw-radius-card, 10px);
  border: 1px solid var(--xw-accent-primary, #0B57D0);
  background: var(--xw-accent-muted, #E8F0FB);
  color: var(--xw-text-primary, #1C1B1F);
  font-size: 12px;
}
.xw-attached-scenario-info {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-attached-scenario-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--xw-accent-primary, #0B57D0);
}
.xw-attached-scenario-label {
  font-weight: 600;
}
.xw-attached-scenario-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.xw-home-hero-controls {
  margin-left: auto;
}

.xw-home-microbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  flex-wrap: wrap;
}
.xw-home-mini-btn,
.xw-home-tab-btn,
.xw-home-primary-btn {
  padding: 4px 9px;
  border-radius: var(--xw-radius-control, 8px);
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-primary, #FFFFFF);
  color: var(--xw-text-secondary, #667085);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}
.xw-home-mini-btn:hover,
.xw-home-tab-btn:hover {
  border-color: var(--xw-accent-primary, #0B57D0);
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-home-tab-btn.is-active {
  background: var(--xw-accent-muted, #E8F0FB);
  border-color: var(--xw-accent-primary, #0B57D0);
  color: var(--xw-accent-text, #0B57D0);
  font-weight: 600;
}
.xw-home-primary-btn {
  background: var(--xw-button-fill, #0B57D0);
  border-color: transparent;
  color: var(--xw-accent-foreground, #FFFFFF);
  font-weight: 600;
}
.xw-home-primary-btn:hover {
  background: var(--xw-button-hover, #0842A0);
}
.xw-home-manager {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 2px;
  padding: 12px;
  border-radius: var(--xw-radius-card, 12px);
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-secondary, #F4F6FA);
  color: var(--xw-text-primary, #1C1B1F);
  backdrop-filter: var(--xw-panel-material, none);
}
.xw-home-manager-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-home-manager-tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.xw-home-slots-body,
.xw-home-section-col {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.xw-home-slot-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border-radius: var(--xw-radius-card, 10px);
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-primary, #FFFFFF);
}
.xw-home-slot-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-home-slot-index {
  font-size: 11px;
  font-weight: 600;
  color: var(--xw-text-secondary, #667085);
}
.xw-home-slot-name {
  font-size: 13px;
  font-weight: 600;
}
.xw-home-slot-controls,
.xw-home-edit-row,
.xw-home-actions-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}
.xw-home-edit-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 6px;
  border-top: 1px dashed var(--xw-border-subtle, #E4E8F0);
}
.xw-home-select,
.xw-home-input,
.xw-home-textarea {
  padding: 6px 9px;
  border-radius: var(--xw-radius-control, 8px);
  border: 1px solid var(--xw-control-border, #CBD5E1);
  background: var(--xw-surface-primary, #FFFFFF);
  color: inherit;
  font: inherit;
  font-size: 12px;
}
.xw-home-input {
  flex: 1 1 160px;
}
.xw-home-textarea {
  width: 100%;
  box-sizing: border-box;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  resize: vertical;
}
.xw-home-help {
  font-size: 12px;
  color: var(--xw-text-secondary, #667085);
}
.xw-home-checkbox-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-home-error {
  font-size: 12px;
  color: var(--xw-danger, #B42318);
}
`
