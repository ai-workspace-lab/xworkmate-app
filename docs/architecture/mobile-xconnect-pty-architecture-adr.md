# ADR: XWorkmate Mobile Kernel Architecture (Flutter Thin Shell + Xconnect-one + Server-Side PTY Engine + Orca-Inspired Mobile UI)

- **Status**: Proposed
- **Date**: 2026-12-04
- **Owner**: XWorkmate maintainers
- **Scope / Participating Repos**: `xworkmate-app`, `dsh-distro` (embedded in `xworkmate-app/dsh-distro`), `xworkmate-bridge`, `xconnect-one`
- **Reference Evaluation Target**: `https://github.com/haitaopanhq/orca` (`stablyai/orca` fork, MIT License)

---

## 1. Context

XWorkmate.app needs a production-grade mobile experience (iOS & Android) that allows users to monitor and steer remote AI coding agents, AgentTeams workflows, and SRE 4-Bot closed-loop approvals while away from their desktop — over the user's private **Xconnect-one** zero-trust overlay network.

We evaluated [`haitaopanhq/orca`](https://github.com/haitaopanhq/orca) to determine whether its mobile application (`mobile/`) or runtime should be adopted as the mobile kernel for XWorkmate.app.

### 1.1 Observed Facts: `haitaopanhq/orca`

- **Desktop**: Electron + Vite + TypeScript (`electron.vite.config.ts`), hosting a local mobile WebSocket RPC server on port `6768`.
- **Mobile (`mobile/`)**: React Native + Expo (`expo ~58`, `react-native 0.88.1`, `expo-router`, `react-native-libsodium`, `react-native-webview` embedding `@xterm/xterm`). It is a **companion thin client**, not an on-device agent runtime.
- **Server-Side Execution (`src/packages/process-host`)**: A zero-Electron, pure-Node (`Node 18+`) process management package owning subprocess/PTY spawning, bounded byte output sinks, cancellation, and POSIX/Windows process-tree termination. This layer — not `mobile/` — is what enables Orca to run arbitrary CLI agents (Claude Code, Codex, Grok, Antigravity, Gemini, OpenCode, etc.).
- **Mobile UI Ergonomics (`mobile/app/`, `mobile/src/`)**: Strong mobile-first patterns including Host-First multi-machine navigation (`host-catalog`, `pair-scan`, `connection-log`), `Needs You` priority notifications, single-session `Chat ↔ Terminal` switching with mobile terminal soft-keys (`terminal-keys.tsx`), and right-drawer Git diff review with line-level annotations (`right-drawer`, `source-control`).

### 1.2 Observed Facts: Current `xworkmate-app`

- **Thin Flutter Shell (`lib/shell/`)**:
  - `lib/shell/shell_app.dart` (`XWorkmateShellApp`) and `lib/shell/shell_webview_page.dart` (`ShellWebViewPage` + `NativeBridgeDispatcher`) already provide a clean Flutter cross-platform container.
  - `lib/shell/dsh_runtime_supervisor.dart` already distinguishes desktop mode (local Node DSH host) vs. mobile mode (`_startMobileMode()`, enforcing strict `https://` remote endpoints without embedded credentials).
- **DSH Plugin Ecosystem (`dsh-distro/packages/`)**:
  - Upstream `@deepseek-ai/dsh*` kernel remains **strictly unmodified**.
  - Built-in XWorkmate plugins already include `@ai-workspace-lab/dsh-xconnect-one`, `dsh-agent-teams`, `dsh-bridge-connector`, `dsh-subagent-antigravity`, `dsh-subagent-claude-code`, `xworkmate-ui-brand` (8 Theme Style Templates including `iOS 玻璃主题` and `Android 系统主题`), and `xworkmate-ui-layout` (Visual AgentTeams Scenario Catalog + SRE 4-Bot Closed-Loop view).
- **Unified Control Plane**: All managed remote execution routes through `xworkmate-bridge` over `/acp/rpc` with explicit security and session-recovery contracts (see [chain-map-task-execution.md](./chain-map-task-execution.md) and [chain-map-session-recovery.md](./chain-map-session-recovery.md)).

### 1.3 Options Considered

| Option | Summary | Verdict | Rationale |
| :--- | :--- | :--- | :--- |
| **Option 1: Adopt `orca/mobile` as mobile kernel** | Embed or ship Orca's React Native/Expo app talking to `ws://<xconnect-ip>:6768` | **Rejected** | Introduces a second UI/native build stack (React Native/Expo alongside Flutter); locks mobile to Orca's proprietary `:6768` RPC protocol; cannot render or reuse existing DSH plugins (`dsh-agent-teams`, `dsh-sre-agent-loop`, `xworkmate-ui-brand`). |
| **Option 2: Flutter + Xconnect-one direct to DSH/Bridge only (Plan A)** | Extend existing Flutter shell to connect over Xconnect-one to `xworkmate-bridge` & DSH | **Partial** | Preserves 100% DSH ecosystem and single Flutter stack, but lacks universal CLI PTY management, lossless mobile terminal replay, and mobile-first ergonomics. |
| **Option 3: Fused Plan A + Plan B + Orca Mobile UI** | Keep **Flutter + Xconnect-one** direct to **DSH / Bridge (`/acp/rpc`)**, borrow **Orca's `process-host` PTY engine** on the server side, and implement **Orca-inspired mobile UI ergonomics** natively in Flutter | **Selected** | Zero upstream DSH modification; zero protocol translation layer; 100% reuse of existing plugins/auth/themes; gains universal CLI agent PTY streaming and best-in-class mobile takeover UX. |

---

## 2. Decision

We adopt **Option 3 (Fused Plan A + Plan B + Orca-Inspired Mobile UI)** as the canonical architecture for XWorkmate Mobile:

1. **Mobile Client Kernel stays Flutter (`lib/shell/`)**: XWorkmate iOS and Android ship as a single Flutter application managing the **Xconnect-one** overlay tunnel, APNs/FCM push notifications, `FlutterSecureStorage` credentials, native Orca-inspired mobile UX, and a scoped `ShellWebViewPage` for `xterm.js` terminal streams and complex DSH plugin views.
2. **Remote Transport uses Xconnect-one with Strict TLS**: Mobile devices reach desktop/remote XWorkmate hosts over the user's **Xconnect-one** overlay network, keeping `https://` / `wss://` explicit end-to-end with zero silent TLS downgrade.
3. **Server-Side Universal CLI PTY Engine (`@ai-workspace-lab/dsh-pty-process-host`)**: A pure-Node (zero Electron dependency) DSH/Bridge execution package modeled after `@orca/process-host` provides managed PTY sessions, bounded ring buffers with monotonic `seq` cursors, POSIX/Windows process-tree cleanup, and Git worktree diff/annotation primitives — exposed exclusively through the unified managed `/acp/rpc` and streaming WS/SSE surface.
4. **Zero Upstream Kernel Modification**: Upstream `@deepseek-ai/dsh*` packages remain untouched; all extensions live in `lib/`, `dsh-distro/packages/`, and `xworkmate-bridge`.

---

## 3. System Architecture

```mermaid
flowchart TB
    subgraph Mobile["XWorkmate Mobile (Flutter: iOS / Android)"]
        UI["Orca-Inspired Mobile UI (Flutter Native + 8 Theme Templates)"]
        HostHub["Host Hub (Xconnect-one Nodes, QR Pairing, Connection Log)"]
        NeedsYou["Needs You Inbox (SRE Gates, Agent Prompts, PR Approvals)"]
        SessionView["Session Canvas (Chat UI <-> WebView xterm.js + Soft-Key Bar)"]
        DiffDrawer["Right Drawer (Git Worktree Diff + Line-Level Annotations)"]
        Shell["Flutter Thin Shell (DshRuntimeSupervisor, SecureStorage, Push, Xconnect-one VPN)"]
    end

    subgraph Overlay["Xconnect-one Private Overlay Network"]
        Tunnel["Encrypted Overlay Tunnel (Strict HTTPS / WSS, No Credential-in-URL)"]
    end

    subgraph Remote["Remote Execution Plane (macOS / Linux Desktop / Cloud Host)"]
        Bridge["xworkmate-bridge (Unified /acp/rpc + WS/SSE + after_seq Replay)"]
        DshHost["DSH Host (Unmodified Upstream @deepseek-ai/dsh Kernel)"]
        Plugins["Existing DSH Plugins (dsh-xconnect-one, dsh-agent-teams, dsh-sre-agent-loop, xworkmate-ui-brand)"]
        PtyHost["dsh-pty-process-host (Managed PTY, Bounded Ring Buffer, Process-Tree Kill, Worktree Diff)"]
        Agents["Universal CLI Agents (Claude Code, Codex, Grok, Antigravity, Gemini, OpenCode, Any CLI)"]
    end

    UI --> HostHub
    UI --> NeedsYou
    UI --> SessionView
    UI --> DiffDrawer
    HostHub --> Shell
    NeedsYou --> Shell
    SessionView --> Shell
    DiffDrawer --> Shell

    Shell -->|"HTTPS / WSS over Xconnect-one"| Tunnel
    Tunnel --> Bridge
    Bridge --> DshHost
    DshHost --> Plugins
    Bridge --> PtyHost
    DshHost --> PtyHost
    PtyHost -->|"Detached Process Group + Isolated Worktree"| Agents
```

---

## 4. Detailed Component Design

### 4.1 Layer 1: Flutter Mobile Shell & Orca-Inspired UI (`lib/shell/` + Mobile Feature Modules)

All mobile UI follows the repo's **no-`part`** closure convention (`docs/architecture/refactor-style-no-part-adr.md`) and inherits XWorkmate's **8 Theme Style Templates** (defaulting `Auto` to `iOS 玻璃主题` on iOS and `Android 系统主题` on Android):

1. **Host-First Multi-Node Catalog** (inspired by Orca `host-catalog`, `pair-scan`, `connection-log`):
   - Upgrade `DshRuntimeSupervisor._startMobileMode()` in `lib/shell/dsh_runtime_supervisor.dart` from a single static `remoteEndpointUri` to a persistent `MobileHostCatalog` backed by `dsh-xconnect-one` overlay node descriptors (e.g., Mac Studio, Linux Dev Box, Cloud VM).
   - Provide QR/invite-token pairing compatible with `XConnectOneJoinInput` (`dsh-distro/packages/dsh-xconnect-one/src/types.ts`) and an in-app **Connection Log / Diagnose** sheet mapping to `XConnectOneDiagnoseResult`.
   - Switching active host disconnects previous live streams cleanly before re-attaching; no cross-host credential bleed.
2. **"Needs You" Priority Home** (inspired by Orca `home`, `notifications`):
   - Replace desktop left-rail navigation with a mobile-first home layout prioritizing actionable items:
     - **Needs You Queue**: SRE 4-Bot human approval gates (`待人审`), blocked CLI agent questions, and Draft PR review prompts — tappable for one-tap approve/reject or inline reply.
     - **Active Sessions & AgentTeams**: Grouped by Xconnect-one host and workspace with live status badges (`running`, `needs_input`, `idle`, `error`).
     - **Quick Launch**: Launch pinned AgentTeams scenario templates or spawn a new CLI agent worktree session.
   - APNs / FCM push payloads carry only opaque `{ hostId, sessionId, eventId }` identifiers (never secrets or prompt contents); tapping wakes the Xconnect-one tunnel and deep-links directly into the target session.
3. **Single-Session `Chat ↔ Terminal` Toggle** (inspired by Orca `session`, `terminal`, `terminal-keys`):
   - Top segmented control toggles seamlessly between **Structured Chat View** (Flutter native Markdown, tool-call cards, AgentTeams progress) and **Raw PTY Terminal View** (`ShellWebViewPage` hosting local bundled `xterm.js` fed via `NativeBridgeDispatcher`) for the **same underlying session** without losing context.
   - Terminal mode displays a sticky **Mobile Soft-Key Accessory Bar** (`Esc`, `Tab`, `Ctrl+C`, `Ctrl+D`, `↑`, `↓`, `←`, `→`, `Enter`, customizable presets).
4. **Right-Drawer Git Diff & Line-Level Annotation** (inspired by Orca `right-drawer`, `source-control`):
   - Swiping from the right edge inside a session opens a drawer listing modified files, unified diffs, and connector/worktree health.
   - Tapping any diff hunk or changed line opens an inline annotation composer that submits structured `{ filePath, lineStart, lineEnd, comment }` back to the active session via `worktree.annotate`.
5. **Sticky Mobile Composer** (inspired by Orca `composer-input`, `dictation`):
   - Supports voice dictation, quick `/` commands, and strictly user-initiated file/image attachments (`docs/security/secure-development-rules.md` Section 4).

### 4.2 Layer 2: Xconnect-one Transport & Security Boundary

This layer strictly enforces `AGENTS.md` and `docs/security/secure-development-rules.md`:

- **Explicit Transport Security**:
  - Mobile remote connections over Xconnect-one MUST use `https://` / `wss://` (e.g. Caddy/TLS termination on the overlay node hostname with Vault/ACME or private overlay CA trusted via `enterprise_http_overrides.dart`).
  - Remote mode MUST NOT silently downgrade to plaintext `http://` or `ws://`, and URLs MUST NOT embed `userInfo` credentials (preserving the existing guard in `dsh_runtime_supervisor.dart`).
- **Auth & Secret Isolation**:
  - Signed-out state (`svc.plus` / manual Bridge) is strictly **disconnected**: no background requests, no stale cached bridge tokens, no fallback to local ACP or default managed endpoints.
  - Missing `BRIDGE_AUTH_TOKEN` means disconnected; never fall back to gateway profile tokens.
  - All persisted tokens, pairing keys, and Xconnect-one credentials are stored strictly in `FlutterSecureStorage` (never `SharedPreferences`, never logged, never exposed in error banners or screenshots).
- **Minimal Native Entitlements**:
  - iOS: `NetworkExtension` (Packet Tunnel for Xconnect-one), Camera (QR pairing only), Push Notifications.
  - Android: `VpnService` (Xconnect-one), Camera (QR pairing only), `POST_NOTIFICATIONS`.
  - Every entitlement added to `ios/Runner/*.entitlements` or `android/app/src/main/AndroidManifest.xml` must be justified in its implementing PR and covered by regression verification.

### 4.3 Layer 3: Server-Side Universal CLI PTY Engine (`@ai-workspace-lab/dsh-pty-process-host`)

To deliver Orca's *"if it runs in a terminal, it runs here"* capability across desktop and mobile without adopting Orca's desktop/mobile shells, we introduce a standalone pure-Node package (`dsh-distro/packages/dsh-pty-process-host`, Node 18+ floor, zero Electron imports) consumed by `xworkmate-bridge` and `dsh-host`:

| Core Primitive (Adapted from `@orca/process-host`) | Responsibility in XWorkmate |
| :--- | :--- |
| **`process-spec`** | Strongly-typed launch specification for arbitrary CLI agents (`claude`, `codex`, `agy`, `grok`, `gemini`, `opencode`, `qwen`, custom shell commands), explicit `cwd` (worktree root), sanitized `env` allowlist, and PTY dimensions (`cols`, `rows`). |
| **`bounded-output-sink` + Monotonic `seq`** | Fixed-capacity byte ring buffer (e.g., 4 MiB per live session) paired with monotonically increasing event sequence numbers (`seq`). Prevents OOM from runaway build logs and guarantees lossless incremental replay (`after_seq`) across mobile 5G/Wi-Fi/Xconnect-one handoffs. |
| **`process-tree-termination`** | Spawns CLI agents in isolated POSIX process groups (`detached: true`, killing `-pgid`) or Windows job trees. Shutdown uses explicit `SIGTERM` → bounded grace timer → `SIGKILL` escalation so cancelled/timed-out tasks never leave orphan CLI processes. |
| **`spawn-observer` & Secret Scrubber** | Emits structured lifecycle telemetry (`spawned`, `needs_input`, `exited`, `killed`) while scrubbing credential patterns before persistence or streaming. |

#### Unified `/acp/rpc` Protocol Extension (Planned — Pending Implementation)

All mobile and desktop clients communicate through the single managed `/acp/rpc` endpoint (no `/acp-server/*`, `/gateway/*`, or Orca `:6768` bypasses):

- `pty.spawn({ sessionId, worktreePath, agentCommand, cols, rows, envProfile })` → `{ ptyId, seq, pid }`
- `pty.input({ ptyId, data })` → `{ accepted: true }`
- `pty.resize({ ptyId, cols, rows })` → `{ cols, rows }`
- `pty.kill({ ptyId, signal })` → `{ terminated: true, exitCode }`
- `pty.stream({ ptyId, afterSeq, limit })` (WS/SSE subscription + HTTP catch-up) → ordered `{ seq, ts, stream: 'pty' | 'event', chunk, truncatedFromSeq? }`
- `worktree.diff({ sessionId, worktreePath })` → `{ baseRef, files: [{ path, status, unifiedDiff }] }`
- `worktree.annotate({ sessionId, filePath, lineStart, lineEnd, comment })` → appends structured review feedback into the active session turn.

#### Artifact Path Invariant

PTY CLI executions often produce build logs, test reports, or media outside the worktree (e.g., `/tmp/` or `~/.openclaw/media/`). Per [chain-map-artifact-lifecycle.md](./chain-map-artifact-lifecycle.md), any persisted task deliverable exported from `dsh-pty-process-host` MUST be collected into the task-scoped directory `tasks/<safeSessionKey>/<safeRunId>/` (including `code.diff` and `tests.log`) so mobile/desktop artifact sync remains consistent.

---

## 5. Non-Goals & Backward Compatibility Policy

Per `AGENTS.md` (**Backward Compatibility Policy** & **Fallback and Dead Code Elimination Policy**):

- **No Orca `:6768` RPC Compatibility Shim**: XWorkmate will not emulate or proxy Orca's WebSocket protocol.
- **No React Native Runtime**: No Expo / React Native bridge will be added to `xworkmate-app`.
- **No Upstream DSH Kernel Forks**: `@deepseek-ai/dsh*` remains unmodified; all UI/runtime extensions stay in `dsh-distro/packages/` and `lib/shell/`.
- **No Silent Protocol / Transport Fallbacks**: No fallback from `/acp/rpc` to provider-specific routes, and no silent fallback from HTTPS/WSS to plaintext HTTP/WS on remote Xconnect-one hosts.

---

## 6. Chain Map Impact Assessment

Evaluating all five cross-repo architecture maps under `docs/architecture/`:

| Chain Map | Impact Level | Action in This ADR PR | Action Required in Future Implementation PRs |
| :--- | :--- | :--- | :--- |
| [chain-map-task-execution.md](./chain-map-task-execution.md) | **High** (New PTY execution & `worktree.annotate` RPC lane behind `/acp/rpc`) | Add clearly labeled **Planned Extension (ADR)** cross-reference section without altering existing live call flows. | Update live call-flow diagrams and file links in the Phase 2 PR when `pty.*` and `worktree.*` handlers land in `xworkmate-bridge` and `dsh-pty-process-host`. |
| [chain-map-session-recovery.md](./chain-map-session-recovery.md) | **High** (Mobile network handoff & `after_seq` ring-buffer replay + snapshot gap resync) | Add clearly labeled **Planned Scenario (`S-Mobile-PTY`, ADR)** aligning with `S0` shared-session cursor semantics. | Update state machine and verified file paths in Phase 1/2 PRs once mobile reconnect & ring-buffer catch-up tests pass. |
| [chain-map-bridge-distributed.md](./chain-map-bridge-distributed.md) | **Medium** (Xconnect-one overlay extends private transport from server-to-server WG to Mobile ↔ Personal Desktop/Remote Node) | Add clearly labeled **Planned Topology Extension (ADR)** preserving TLS, hop limits, and session stickiness for PTY sessions. | Document concrete Xconnect-one node registration & forwarding config fields in Phase 1/2 PRs. |
| [chain-map-artifact-lifecycle.md](./chain-map-artifact-lifecycle.md) | **Low** (Existing `tasks/<session>/<run>/` contract remains authoritative; no new artifact state) | Add short invariant note requiring `dsh-pty-process-host` exports (`code.diff`, `tests.log`, CLI outputs) to land inside `tasks/<session>/<run>/`. | Verify artifact export collector tests when Phase 2/3 PTY runs export diffs/logs. |
| [cross-repo-call-analysis-2026-06-05.md](./cross-repo-call-analysis-2026-06-05.md) | **Snapshot Document** (Historical 2026-06-05 point-in-time analysis) | No retroactive rewrite; superseded incrementally by this ADR and live chain maps. | Optional new dated cross-repo analysis after Phase 3 acceptance. |

---

## 7. Phased Delivery Plan & Verification Gates

### Phase 1 — Mobile Multi-Host Xconnect-one Shell & Orca-Style Home (Flutter)
- **Deliverables**:
  - Upgrade `DshRuntimeSupervisor` mobile mode to support `MobileHostCatalog` (multiple Xconnect-one overlay hosts, QR/invite pairing, connection diagnostics log, strict `https://` validation, `FlutterSecureStorage` token store).
  - Implement Flutter mobile shell navigation: Host Switcher, **Needs You** inbox, Active Sessions/AgentTeams list, and sticky Composer respecting XWorkmate's 8 Theme Style Templates (`Auto` → `iOS 玻璃主题` / `Android 系统主题`).
- **Verification**: `flutter analyze`, focused `Key`-based widget & golden tests under `test/`, security baseline `rg` checks from `docs/security/secure-development-rules.md`.

### Phase 2 — Server-Side Universal CLI PTY Engine (`dsh-pty-process-host` + `/acp/rpc`)
- **Deliverables**:
  - Create `dsh-distro/packages/dsh-pty-process-host` (`process-spec`, `bounded-output-sink`, `process-tree-termination`, `spawn-observer`) and wire `pty.*` methods into `xworkmate-bridge` `/acp/rpc` + streaming WS/SSE.
  - Implement mobile **Chat ↔ Terminal** single-session toggle (`ShellWebViewPage` + bundled `xterm.js` + mobile soft-key bar) and lossless `after_seq` reconnect replay.
- **Verification**: Vitest suite for `dsh-pty-process-host` (output bounds, cancellation, POSIX process-group kill, `after_seq` gap resync), `pnpm run verify:distro`, Flutter integration/widget tests.

### Phase 3 — Mobile Right-Drawer Diff Annotations & Push Wake-Up Loop
- **Deliverables**:
  - Implement `worktree.diff` / `worktree.annotate` and Flutter right-drawer Diff Viewer with line-level annotation submission.
  - Integrate APNs/FCM opaque push notifications for `Needs You` events (SRE approval gate, agent prompt) that wake Xconnect-one and deep-link to the exact session.
- **Verification**: End-to-end live acceptance across iOS/Android ↔ Xconnect-one ↔ macOS/Linux host (switching Wi-Fi/5G mid-stream without losing terminal output or approval state), plus full chain-map reconciliation.
