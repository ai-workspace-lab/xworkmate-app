// DSH's sidebar has no stable data attribute on its column in 0.2.2-rc.5.
// Guard the CSS module suffix with the AppFrame's direct overlay child.
const frame = '[class$="_frame"]:has(> [data-shell-overlay])'
const sidebar = `${frame} > [class$="_sidebarCol"]`
const topbar = 'header[data-window-drag]:has([data-conversation-header-leading])'
const composer = '[data-composer-card]'
const selectedRow = '[role="treeitem"][data-row-key^="session:"][aria-selected="true"]'
const selectedButton = 'button[aria-current="page"]'
const mono = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

export function curatedThemeCss(id: string): string {
  const scope = `html[data-xw-theme-style="${id}"]`
  const shell = `${scope} ${frame}`
  const nav = `${scope} ${sidebar} :is(${selectedRow}, ${selectedButton})`
  const materials: Readonly<Record<string, string>> = {
    'codex-style': `
${shell} :is([data-content-phase] pre, [data-content-phase] code, ${composer} kbd, .xw-scenario-badge) {
  font-family: ${mono};
}
${nav} { box-shadow: inset 0 0 0 1px var(--xw-border-strong); }`,
    'google-material': `
${nav} { border-radius: 999px; }
${scope} ${composer} button { --dsw-radius-md: 999px; --dsw-radius-lg: 999px; }
${scope} ${composer} { border-color: transparent; }`,
    'windows-fluent': `
${scope} ${sidebar}, ${scope} ${topbar} {
  background-image: linear-gradient(120deg, color-mix(in srgb, var(--xw-accent-muted) 45%, transparent), transparent 65%);
  box-shadow: var(--xw-specular);
}
${nav} { box-shadow: inset 3px 0 0 var(--xw-focus-ring); }`,
    'macos-native': `
${scope} ${sidebar} {
  background: var(--xw-sidebar-bg);
  border-inline-end: 1px solid var(--xw-border-subtle);
  backdrop-filter: blur(20px) saturate(180%);
}
${scope} ${sidebar} [data-sidebar-scrollport] { scrollbar-width: thin; }
@media (prefers-reduced-transparency: reduce) {
  ${scope} ${sidebar} { background: var(--xw-surface-secondary); backdrop-filter: none; }
}`,
    'ios-glass': `
${scope} ${frame} > [class$="_centerCol"] {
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
@media (prefers-reduced-transparency: reduce) {
  ${scope} ${topbar} { background: var(--xw-canvas-bg); }
  ${scope} ${composer} { --dsw-specific-input-major: var(--xw-surface-primary); }
  ${scope} :is(${topbar}, ${composer}, .xw-panel-card, .xw-starter-card, .xw-about-card, .xw-about-hero) { backdrop-filter: none; }
}`,
    'android-material': `
${nav} { border-radius: 999px; }
${scope} ${composer} button { --dsw-radius-md: 999px; --dsw-radius-lg: 999px; }
@media (pointer: coarse) {
  ${scope} ${composer} button:where(:not([disabled])) { min-block-size: 44px; }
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
