export const SCENARIO_CONFIG_DIMENSIONS_CSS = `
.xw-config-dims-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 4px;
  border-top: 1px dashed var(--xw-border-subtle, #E4E8F0);
}
.xw-config-dims-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-config-dims-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-config-dims-subtitle {
  font-size: 11px;
  color: var(--xw-text-muted, #667085);
}
.xw-config-dims-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 10px;
}
.xw-config-dim-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border-radius: var(--xw-radius-control, 10px);
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-secondary, #F4F6FA);
}
.xw-config-dim-card.is-wide {
  grid-column: 1 / -1;
}
.xw-config-dim-title {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--xw-text-secondary, #667085);
}
.xw-config-dim-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.xw-config-dim-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 8px;
  border-radius: var(--xw-radius-chip, 6px);
  background: var(--xw-surface-primary, #FFFFFF);
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  font-size: 12px;
}
.xw-config-dim-row-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
}
.xw-config-dim-name {
  font-weight: 500;
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-config-dim-meta {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  color: var(--xw-text-secondary, #667085);
  overflow-wrap: anywhere;
}
.xw-config-dim-badges {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.xw-config-dim-badge {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 999px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-secondary, #F4F6FA);
  color: var(--xw-text-secondary, #667085);
}
.xw-config-dim-badge.is-accent {
  background: var(--xw-accent-muted, #E8F0FB);
  color: var(--xw-accent-text, #0B57D0);
  border-color: var(--xw-focus-ring, #0B57D0);
}
.xw-scenario-mcps,
.xw-scenario-channels {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.xw-scenario-mcp-chip,
.xw-scenario-channel-chip {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: var(--xw-radius-chip, 6px);
  background: var(--xw-surface-secondary, #F4F6FA);
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  color: var(--xw-text-secondary, #667085);
}
.xw-scenario-mcp-chip.is-required {
  background: var(--xw-accent-muted, #E8F0FB);
  color: var(--xw-accent-text, #0B57D0);
  border-color: var(--xw-focus-ring, #0B57D0);
}
`
