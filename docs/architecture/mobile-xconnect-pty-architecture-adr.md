# ADR: XWorkmate Unified Mobile & Remote Architecture (Flutter Thin Shell + DSH Plugins + Xconnect-one + `dsh-mobile-plugin` Patterns + Orca PTY Engine & Mobile UI)

- **Status**: Accepted (Phase 1 In Progress)
- **Date**: 2026-12-04
- **Owner**: XWorkmate maintainers
- **Scope / Participating Repos**: `xworkmate-app`, `dsh-distro` (`xworkmate-app/dsh-distro`), `xworkmate-bridge`, `xconnect-one`
- **Reference Evaluations**:
  - [`haitaopanhq/orca`](https://github.com/haitaopanhq/orca) (`stablyai/orca` fork, MIT License)
  - [`WNLUO/dsh-mobile-plugin`](https://github.com/WNLUO/dsh-mobile-plugin) (`dsh-mobile-plugin@0.5.160`, MIT License, `engines.dsh >= 0.2.0-0`)

---

## 1. Context & Architectural Reset

XWorkmate.app has migrated its desktop shell to **Flutter Thin Shell (`lib/shell/`) + DeepSeek Harness (`@deepseek-ai/dsh@0.2.2-rc.5`) plugin distro (`dsh-distro/packages/`)**, with private cross-device connectivity owned by **`Xconnect-one` (`@ai-workspace-lab/dsh-xconnect-one`)**.

At the same time:
- Legacy **OpenClaw** components (`openclaw.svc.plus`, `openclaw-multi-session-plugins`, `~/.openclaw/`) are **decommissioned with zero backward compatibility**.
- We evaluated two external open-source ecosystems — **`haitaopanhq/orca`** and **`WNLUO/dsh-mobile-plugin`** — to synthesize a single, clean, React-Native-free mobile and remote execution architecture.

### 1.1 Evaluation of `haitaopanhq/orca` (MIT)

- **Rejected as Mobile Kernel**: `orca/mobile` is a React Native + Expo (`expo ~58`, `react-native 0.88.1`) companion app hard-wired to Orca's proprietary WebSocket RPC (`ws://<host>:6768`). Adopting it would split XWorkmate into two UI/native stacks (Flutter + RN) and discard all existing DSH plugins (`dsh-agent-teams`, `dsh-sre-agent-loop`, `dsh-xconnect-one`, `xworkmate-ui-brand`).
- **Adopted — Server-Side PTY Engine (`@orca/process-host`)**: Zero-Electron, pure-Node (`Node 18+`) process management owning `process-spec`, `bounded-output-sink` (bounded byte ring buffer), cancellation, and POSIX/Windows `process-tree-termination`. This enables running *any* terminal CLI agent (Claude Code, Codex, Grok, Antigravity, Gemini, OpenCode, Qwen, etc.) safely on desktop/remote hosts.
- **Adopted — Mobile UI Ergonomics (`mobile/app/`, `mobile/src/`)**: Host-First multi-node switching (`host-catalog`, `pair-scan`, `connection-log`), `Needs You` priority inbox, single-session `Chat ↔ Terminal` toggle with mobile soft-key accessory bar (`Esc`, `Tab`, `Ctrl+C`, arrows), and right-drawer Git Diff review with line-level annotations.

### 1.2 Evaluation of `WNLUO/dsh-mobile-plugin` (MIT, `dsh >= 0.2.0-0`)

- **Strong Complementary Fit for DSH-Native Mobile APIs**:
  - Native `dsh 0.2.x` plugin requiring **zero upstream `@deepseek-ai/dsh*` modifications**.
  - Exposes a clean, documented `/api/mobile/v1` REST + SSE (`/api/mobile/v1/events/stream`) contract covering DSH sessions, workspaces, streaming tool calls, approval prompts, queued interjections, Git status/diff/commit, files, models, plugins, schedules, and subagents.
  - Provides **Protocol v2 QR Pairing** (32-byte one-time ticket → `HKDF-SHA256` → `AES-256-GCM` sealed pairing handshake) and a **3-tier least-privilege device permission model**:
    - `readonly` — read sessions and files only; no sends, approvals, or writes.
    - `approve` — view sessions/files + approve/answer agent prompts; no direct file writes or config changes.
    - `full` — full workspace read/write, plugin/model management, and PTY control.
- **Explicit Guardrails When Adopting / Referencing `dsh-mobile-plugin`**:
  - **Disable third-party cloud relay (`wnluo.com`) & npm auto-update**: All mobile-to-host traffic rides exclusively over **Xconnect-one** (`https://` / `wss://`), never touching third-party relay servers.
  - **Scope boundary**: `dsh-mobile-plugin` intentionally excludes raw shell/PTY takeover to limit lost-device blast radius; universal CLI PTY sessions are therefore isolated in `@ai-workspace-lab/dsh-pty-process-host` and gated by explicit host permission tier (`full` or approved session).

### 1.3 Decommissioning of OpenClaw (No Backward Compatibility)

Per `AGENTS.md` (**Backward Compatibility Policy**):
- `openclaw.svc.plus` (port `18789`), `~/.openclaw/`, and `openclaw-multi-session-plugins` are **removed** from XWorkmate's architecture, chain maps, and active plans.
- No OpenClaw gateway routes, compatibility adapters, legacy `openclawSessionKey` mappings, or fallback paths are retained.

---

## 2. Unified Architecture Blueprint

```mermaid
flowchart TB
    subgraph Mobile["XWorkmate Mobile (Flutter Single Codebase: iOS / Android)"]
        HostHub["Host Hub (Xconnect-one Multi-Node Catalog, QR Pair, Diagnose Log)"]
        NeedsYou["Needs You Inbox (SRE 4-Bot Gates, Agent Prompts, PR Approvals)"]
        Canvas["Session Canvas (Chat UI <-> WebView xterm.js + Soft-Key Bar)"]
        DiffDrawer["Right Drawer (Git Worktree Diff + Line-Level Annotations)"]
        FullWeb["On-Demand Full DSH WebView (100% Existing DSH Plugins & 8 Themes)"]
        Shell["Flutter Thin Shell (DshRuntimeSupervisor, ShellSecureStore, Push, Xconnect-one VPN)"]
    end

    subgraph Overlay["Xconnect-one Private Overlay (Zero Third-Party Relay)"]
        Tunnel["Strict HTTPS / WSS Tunnel (No Embedded UserInfo, No TLS Downgrade)"]
    end

    subgraph Remote["Remote Execution Plane (macOS / Linux Desktop / Cloud Node)"]
        Bridge["xworkmate-bridge (Unified /acp/rpc + WS/SSE + after_seq Replay)"]
        DshHost["DSH Host (Unmodified Upstream @deepseek-ai/dsh@0.2.x Kernel)"]
        MobileApi["DSH Mobile API Layer (/api/mobile/v1 + readonly/approve/full Tiers)"]
        DshPlugins["XWorkmate DSH Plugins (dsh-xconnect-one, dsh-agent-teams, dsh-sre-agent-loop, xworkmate-ui-brand)"]
        PtyHost["dsh-pty-process-host (Orca-Inspired: process-spec, bounded ring buffer, process-tree kill)"]
        CliAgents["Universal CLI Agents (Claude Code, Codex, Grok, Antigravity, Gemini, OpenCode, Any CLI)"]
    end

    HostHub --> Shell
    NeedsYou --> Shell
    Canvas --> Shell
    DiffDrawer --> Shell
    FullWeb --> Shell

    Shell -->|"Strict HTTPS / WSS"| Tunnel
    Tunnel --> Bridge
    Tunnel --> MobileApi
    Bridge --> DshHost
    MobileApi --> DshHost
    DshHost --> DshPlugins
    Bridge --> PtyHost
    DshHost --> PtyHost
    PtyHost -->|"Detached Process Group + Worktree"| CliAgents
```

---

## 3. Component Breakdown

### 3.1 Flutter Mobile Thin Shell & Orca-Style UI (`lib/mobile/` + `lib/shell/`)

Strictly follows **no-`part`** closure organization (`docs/architecture/refactor-style-no-part-adr.md`):

- `lib/mobile/mobile_host_catalog.dart`:
  - `MobilePermissionTier` (`readonly` / `approve` / `full`)
  - `validateMobileHostEndpoint(Uri?)` (strict `https://`, non-empty host, zero `userInfo`)
  - `parseXConnectPairingUri(String)` (supports `xworkmate://pair?...` and JSON pairing payloads)
  - `MobileHostCatalogController` backed by `ShellSecureStore` (`FlutterSecureStorage`), separating non-secret host metadata from per-host bearer tokens (`xworkmate.mobile.host_token.<hostId>`), with zero cross-host token fallback and scrubbed diagnostic logs.
- `lib/mobile/mobile_session_models.dart`: Pure immutable models for `Needs You` items, active sessions/AgentTeams, `Chat ↔ Terminal` mode, diff previews, and XWorkmate mobile theme presets (`Auto` → `iOS 玻璃主题` / `Android 系统主题`).
- `lib/mobile/mobile_host_sheets.dart`: Host Catalog switcher bottom sheet, Xconnect-one QR/manual pairing dialog, and scrubbed connection diagnostics sheet.
- `lib/mobile/mobile_session_canvas.dart`: Single-session `[对话 | PTY 终端]` switcher, mobile soft-key bar (`Esc`, `Tab`, `Ctrl+C`, `↑`, `↓`, `Enter`), and right-drawer Git Diff viewer with line-level annotation submission.
- `lib/mobile/mobile_workspace_shell.dart`: Integrates `DshRuntimeSupervisor` (`connectMobileEndpoint` / `disconnectMobile`) + `MobileHostCatalogController` + Orca-style Home + on-demand `ShellWebViewPage` for full DSH Web UI access.

### 3.2 Server-Side Universal CLI PTY Engine (`@ai-workspace-lab/dsh-pty-process-host`)

Pure Node (Node 18+ floor, zero Electron dependency, zero upstream `@deepseek-ai/dsh*` changes):
1. **`process-spec`**: Unified launch contract for any terminal CLI agent inside an isolated Git worktree.
2. **`bounded-output-sink` + monotonic `seq`**: Bounded byte ring buffer preventing OOM + lossless `after_seq` catch-up across mobile network handoffs.
3. **`process-tree-termination`**: Detached POSIX process groups (`-pgid` `SIGTERM` → bounded grace → `SIGKILL`) preventing orphan CLI agents.
4. **Unified `/acp/rpc` surface**: `pty.spawn`, `pty.input`, `pty.resize`, `pty.kill`, `pty.stream` (`afterSeq`), `worktree.diff`, `worktree.annotate`.

### 3.3 Security & Trust Boundaries

- Signed-out or missing-token state is strictly **disconnected** (`shell_disconnected_view`); never reuse stale credentials or fall back across hosts.
- Remote Xconnect-one endpoints require explicit `https://` / `wss://` without embedded credentials; zero silent TLS downgrade.
- All tokens and pairing keys reside solely in `FlutterSecureStorage` (never `SharedPreferences`, never logged or rendered in screenshots).
- File/image uploads are strictly user-initiated; never implicitly read workspace files.
- Minimal entitlements: iOS `NetworkExtension` + Camera (QR) + Push; Android `VpnService` + Camera (QR) + `POST_NOTIFICATIONS`.

---

## 4. Phased Delivery Roadmap

1. **Phase 1 (Current — Implemented in Flutter Shell)**:
   - Multi-host Xconnect-one `MobileHostCatalogController` + per-host `ShellSecureStore` token isolation + strict `https://` validation + scrubbed diagnostics.
   - Orca-style Flutter Mobile UI Skeleton: Host Switcher, `Needs You` inbox, Active Sessions/AgentTeams, `Chat ↔ Terminal` canvas with soft-key bar, Right-Drawer Git Diff annotations, and on-demand full DSH WebView toggle.
2. **Phase 2 (Next — Server-Side PTY & DSH Mobile API Wiring)**:
   - Implement `@ai-workspace-lab/dsh-pty-process-host` and `/acp/rpc` `pty.*` / `worktree.*` handlers.
   - Wire Flutter mobile views to live `/acp/rpc` + `/api/mobile/v1` (direct over Xconnect-one; third-party relay disabled) and bundled `xterm.js` streaming in `ShellWebViewPage`.
3. **Phase 3 (Push Wake-Up & Live E2E Acceptance)**:
   - Opaque APNs/FCM push notifications for `Needs You` gates that wake Xconnect-one and deep-link to the exact session.
   - Cross-device 5G/Wi-Fi handoff acceptance with `after_seq` ring-buffer replay and full security regression.
