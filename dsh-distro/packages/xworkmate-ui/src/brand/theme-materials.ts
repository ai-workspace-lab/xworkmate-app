// DSH's sidebar has no stable data attribute on its column in 0.2.2-rc.5.
// Guard the CSS module suffix with the AppFrame's direct overlay child.
const frame = '[class$="_frame"]:has(> [data-shell-overlay])'
const sidebar = `${frame} > [class$="_sidebarCol"]`
const topbar = 'header[data-window-drag]:has([data-conversation-header-leading])'
const composer = '[data-composer-card]'
const selectedRow = '[role="treeitem"][data-row-key^="session:"][aria-selected="true"]'
const selectedButton = 'button[aria-current="page"]'
const mono = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
const glassCanvas = `:is(${frame} > [class$="_centerCol"], .xw-bot-team-panel)`
const glassCards = ':is(.xw-panel-card, .xw-starter-card, .xw-about-card)'
const glassPanels = ':is(.xw-home-manager, .xw-about-hero, .xw-starter-card:hover)'

export function curatedThemeCss(id: string): string {
  const scope = `html[data-xw-theme-style="${id}"]`
  const shell = `${scope} ${frame}`
  const nav = `${scope} ${sidebar} :is(${selectedRow}, ${selectedButton})`
  const materials: Readonly<Record<string, string>> = {
    'codex-style': `
${shell} {
  --ds-font-family-code: var(--dsh-font-family-code, ${mono}), ${mono};
}
${shell} :is([data-content-phase] pre, [data-content-phase] code, ${composer} kbd, .xw-scenario-badge, .xw-starter-card-badge, [class$="_newSessionShortcut"]) {
  font-family: var(--ds-font-family-code);
}
${nav} { box-shadow: inset 0 0 0 1px var(--xw-border-strong); }`,
    'google-material': `
${nav} { border-radius: 999px; }
${scope} ${composer} {
  --dsw-specific-input-major: var(--xw-surface-secondary);
}
${scope} ${composer} :is(button, select) {
  --dsw-radius-sm: var(--xw-radius-chip);
  --dsw-radius-md: var(--xw-radius-chip);
  --dsw-radius-lg: var(--xw-radius-chip);
}`,
    'windows-fluent': `
${scope} ${sidebar}, ${scope} ${topbar} {
  background-image: linear-gradient(120deg, color-mix(in srgb, var(--xw-accent-muted) 45%, transparent), transparent 65%);
  box-shadow: var(--xw-specular);
}
${nav} { box-shadow: inset 3px 0 0 var(--xw-focus-ring); }
${scope} ${composer} > [class$="_row"] {
  --dsw-radius-sm: var(--xw-radius-control);
  --dsw-radius-md: var(--xw-radius-control);
}
/* The native add and send/stop buttons use a fixed capsule radius. */
${scope} ${composer} > [class$="_row"] :is(button[class$="_add"], button[class$="_primary"]) {
  border-radius: var(--xw-radius-control);
}`,
    'macos-native': `
${scope} ${sidebar} {
  background: var(--xw-sidebar-bg);
  border-inline-end: 1px solid var(--xw-border-subtle);
  backdrop-filter: blur(20px) saturate(180%);
  --dsh-scrollbar-width: 7px;
  --dsh-scrollbar-thumb-border: 1px;
  --dsh-scrollbar-track-margin: 3px;
  --dsw-alias-scrollbar-bg-l2: var(--xw-control-border);
  --dsw-alias-scrollbar-hover-l2: var(--xw-focus-ring);
}
@media (prefers-reduced-transparency: reduce) {
  ${scope} ${sidebar} { background: var(--xw-surface-secondary); backdrop-filter: none; }
}`,
    'ios-glass': `
${scope} ${glassCanvas} {
  background: radial-gradient(ellipse at 18% 10%, color-mix(in srgb, var(--xw-accent-muted) 52%, transparent), transparent 68%), var(--xw-canvas-bg);
}
${scope} ${topbar} {
  background: color-mix(in srgb, var(--xw-canvas-bg) 86%, transparent);
  backdrop-filter: blur(24px) saturate(190%);
}
${scope} ${composer} {
  --dsw-specific-input-major: color-mix(in srgb, var(--xw-surface-primary) 88%, transparent);
  backdrop-filter: blur(24px) saturate(190%);
}
${scope} ${glassCards} {
  background-color: color-mix(in srgb, var(--xw-surface-primary) 86%, transparent);
}
${scope} ${glassPanels} {
  background-color: color-mix(in srgb, var(--xw-surface-secondary) 86%, transparent);
}
@media (prefers-reduced-transparency: reduce) {
  ${scope} ${glassCanvas} { background: var(--xw-canvas-bg); }
  ${scope} ${sidebar} { --dsw-specific-sidebar-fill: var(--xw-surface-secondary); }
  ${scope} ${topbar} { background: var(--xw-canvas-bg); backdrop-filter: none; }
  ${scope} ${composer} { --dsw-specific-input-major: var(--xw-surface-primary); backdrop-filter: none; }
  ${scope} ${glassCards} { background-color: var(--xw-surface-primary); backdrop-filter: none; }
  ${scope} ${glassPanels} { background-color: var(--xw-surface-secondary); backdrop-filter: none; }
}`,
    'android-material': `
${nav} { border-radius: 999px; }
${scope} ${composer} > [class$="_row"] {
  --dsw-specific-selector: var(--xw-surface-tertiary);
}
${scope} ${composer} > [class$="_row"] :is(button, select) {
  --dsw-radius-sm: var(--xw-radius-chip);
  --dsw-radius-md: var(--xw-radius-chip);
  --dsw-radius-lg: var(--xw-radius-chip);
}
@media (pointer: coarse) {
  ${scope} ${composer} > [class$="_row"] :is(button, select) {
    min-block-size: 44px;
    min-inline-size: 44px;
  }
}`,
  }
  return `
${scope} ${topbar} {
  color: var(--xw-text-primary);
  background-color: var(--xw-canvas-bg);
}
${scope} ${composer} {
  --dsw-radius-panel: var(--xw-radius-card);
  --dsw-elevation-soft: var(--xw-shadow-card);
}
${nav} {
  background-color: var(--xw-accent-muted);
  color: var(--xw-accent-text);
  border-radius: var(--xw-radius-control);
}
${materials[id] ?? ''}`
}
