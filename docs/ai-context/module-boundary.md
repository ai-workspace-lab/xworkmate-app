# AI Context: Module Boundaries

> Legacy OpenClaw Gateway and `openclaw-multi-session-plugins` boundaries have been removed with no backward compatibility.

## 1. Flutter Thin Shell (`lib/shell/`)
- `shell_app.dart`: Root `XWorkmateShellApp`; selects desktop `ShellWebViewPage` vs. mobile `MobileWorkspaceShell`.
- `dsh_runtime_supervisor.dart`: Desktop Node `dsh` lifecycle supervisor + mobile strict `https://` endpoint state machine (`connectMobileEndpoint` / `disconnectMobile`).
- `shell_webview_page.dart`: Same-origin guarded WebView container + loopback launch token header injection.
- `native_bridge.dart`: Allowlisted `window.xworkmateNative` dispatcher + `ShellSecureStore` (`FlutterSecureStorage`).

## 2. Flutter Mobile Shell (`lib/mobile/`)
- `mobile_host_catalog.dart`: `MobileHostCatalogController`, `MobilePermissionTier` (`readonly | approve | full`), strict `https://` validation, Xconnect-one pairing URI/JSON parser, token-scrubbed diagnostics.
- `mobile_session_models.dart`: Immutable models for `Needs You` items, active sessions, `Chat ↔ Terminal` mode, diff previews, and theme presets.
- `mobile_host_sheets.dart`: Host Catalog switcher, pairing dialog, and diagnostics sheet.
- `mobile_session_canvas.dart`: Single-session `Chat ↔ Terminal` toggle, mobile soft-key bar, and right-drawer Git Diff annotations.
- `mobile_workspace_shell.dart`: Top-level Orca-style mobile home + on-demand full DSH WebView toggle.

## 3. DSH Plugin Distro (`dsh-distro/packages/`)
- Upstream `@deepseek-ai/dsh*` packages are strictly unmodified.
- Custom plugins include `dsh-xconnect-one`, `dsh-agent-teams`, `dsh-bridge-connector`, `dsh-svcplus-account`, `xworkmate-ui-brand`, `xworkmate-ui-layout`, and planned `dsh-pty-process-host`.
