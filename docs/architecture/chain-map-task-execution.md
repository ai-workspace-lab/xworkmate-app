# Chain Map: Task Execution (Flutter Shell → Xconnect-one / Bridge → DSH Host & PTY Engine)

Repo chain: `xworkmate-app` (Flutter Shell + `dsh-distro`) ↔ `xworkmate-bridge` ↔ `DSH Host` (`@deepseek-ai/dsh@0.2.x` + plugins + `dsh-pty-process-host`)

> OpenClaw (`openclaw.svc.plus`, `openclaw-multi-session-plugins`, `~/.openclaw/`) has been decommissioned with no backward compatibility. See [mobile-xconnect-pty-architecture-adr.md](./mobile-xconnect-pty-architecture-adr.md).

## 1. Entry Points (`xworkmate-app`)

### Desktop Mode (macOS / Linux / Windows)
- `lib/shell/shell_app.dart` (`XWorkmateShellApp`) → `lib/shell/dsh_runtime_supervisor.dart` (`DshRuntimeSupervisor`) spawns the bundled local Node `dsh` host (`http://127.0.0.1:<port>` with per-launch `X-XWorkmate-Launch-Token`).
- `lib/shell/shell_webview_page.dart` (`ShellWebViewPage`) renders the DSH Web UI with `dsh-distro/packages/` plugins (`xworkmate-ui-brand`, `xworkmate-ui-layout`, `dsh-agent-teams`, `dsh-xconnect-one`, `dsh-bridge-connector`, `dsh-svcplus-account`).

### Mobile Mode (iOS / Android)
- `lib/shell/shell_app.dart` routes mobile (`_supervisor.isMobileMode`) to `lib/mobile/mobile_workspace_shell.dart` (`MobileWorkspaceShell`).
- `lib/mobile/mobile_host_catalog.dart` (`MobileHostCatalogController`) manages user-paired **Xconnect-one** remote hosts (`https://` strict TLS, zero embedded credentials, per-host tokens isolated in `ShellSecureStore` / `FlutterSecureStorage`).
- Mobile surfaces:
  - **Orca-Style Native Home**: Host Switcher (`mobile_host_switcher`), `Needs You` inbox (`mobile_needs_you_section`), Active Sessions & AgentTeams (`mobile_sessions_section`), and `MobileSessionCanvas` (`Chat ↔ PTY Terminal` + soft-key bar + Right-Drawer Git Diff).
  - **On-Demand Full DSH WebView**: Opens `ShellWebViewPage` pointed at the active Xconnect-one HTTPS host, reusing 100% of desktop DSH plugins.

## 2. Unified Control Plane & Protocol Boundaries

```text
xworkmate-app (Desktop WebView or Mobile Flutter Shell)
  │  Desktop: http://127.0.0.1:<port> (loopback launch token)
  │  Mobile:  https://<node>.xconnect.internal (strict TLS over Xconnect-one)
  ▼
xworkmate-bridge (/acp/rpc + WS/SSE) & DSH Mobile API (/api/mobile/v1, direct-only)
  ├─ Auth: Bearer <host-or-tenant-scoped token> (FlutterSecureStorage only)
  ├─ Device Permission Tier: readonly | approve | full
  └─ Execution Lanes:
       ├─ 1. DSH Native Runtime (Unmodified @deepseek-ai/dsh@0.2.x)
       │    ├─ AgentTeams & SRE 4-Bot Closed-Loop (dsh-agent-teams / dsh-sre-agent-loop)
       │    ├─ Connectors (dsh-connectors / dsh-bridge-connector / dsh-xconnect-one)
       │    └─ Mobile API (/api/mobile/v1: sessions, workspaces, approvals, git, schedules)
       └─ 2. Universal CLI PTY Engine (@ai-workspace-lab/dsh-pty-process-host — Phase 2)
            ├─ pty.spawn / pty.input / pty.resize / pty.kill / pty.stream(afterSeq)
            ├─ worktree.diff / worktree.annotate
            └─ Runs any terminal CLI agent (Claude Code, Codex, Grok, Antigravity, Gemini, OpenCode)
```

## 3. Shared Session API Contract

```text
POST /api/v1/namespaces/{namespaceId}/sessions
GET  /api/v1/sessions/{sessionId}
GET  /api/v1/sessions/{sessionId}/events?after_seq={cursor}&limit={n}
POST /api/v1/sessions/{sessionId}/messages
```

## 4. Hard Invariants

1. **Unified Endpoint**: Managed remote execution routes through `/acp/rpc` (and DSH-native `/api/mobile/v1` over Xconnect-one). No provider-specific URLs, no `/acp-server/*` bypasses, and no Orca `:6768` RPC shim.
2. **Signed-Out = Disconnected**: Missing credentials or signed-out state keeps the shell strictly in `DshRuntimePhase.disconnected` (`shell_disconnected_view`) with zero automatic fallback.
3. **Zero Third-Party Relay**: Mobile traffic travels directly over Xconnect-one; third-party cloud relays and plugin auto-updaters are disabled.
4. **Zero Upstream DSH Kernel Modification**: All custom plugins and execution adapters live under `dsh-distro/packages/` or `xworkmate-bridge`.
