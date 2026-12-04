# Chain Map: Distributed Bridge & Xconnect-one Overlay Topology

Repo chain: `xworkmate-app` (Desktop / Mobile) ↔ `Xconnect-one Overlay` / `xworkmate-bridge` (`primary` ↔ `edge`) ↔ `DSH Host` & `dsh-pty-process-host`

> Legacy OpenClaw gateway forwarding targets have been removed with no backward compatibility. See [mobile-xconnect-pty-architecture-adr.md](./mobile-xconnect-pty-architecture-adr.md).

## 1. Topology

```text
┌─────────────────────────────────────────────┐
│ xworkmate-app (Mobile: iOS / Android)       │
│ Flutter Thin Shell + MobileHostCatalog      │
│ Strict HTTPS / WSS (no credential-in-URL)   │
└──────────────────┬──────────────────────────┘
                   │ Xconnect-one Private Overlay (Zero Third-Party Relay)
                   ▼
┌─────────────────────────────────────────────┐     WireGuard (wg-xwm)     ┌───────────────────────────────────┐
│ User Host / Primary Bridge                  │ ◄────────────────────────► │ Edge Bridge / Remote Worker Node  │
│ - DSH Host (@deepseek-ai/dsh@0.2.x)         │   X-XWorkmate-Forward-Hop  │ - DSH Host + dsh-pty-process-host │
│ - dsh-xconnect-one / dsh-agent-teams        │   (< 3 max hops)           │ - Isolated Git Worktrees          │
│ - dsh-pty-process-host (Universal CLI PTY)  │                            └───────────────────────────────────┘
└─────────────────────────────────────────────┘
```

## 2. Routing & Forwarding Rules

- **Strict TLS Boundary**: All remote connections (both Mobile ↔ Personal Host over Xconnect-one and Primary ↔ Edge bridge forwarding) MUST use explicit `https://` / `wss://` with zero silent downgrade to plaintext HTTP/WS.
- **Unified Endpoint**: Managed RPC calls flow through `/acp/rpc` (and DSH-native `/api/mobile/v1` directly over Xconnect-one).
- **Forwarding Headers & Hop Limit**:
  - `X-XWorkmate-Bridge-Forwarded: 1`
  - `X-XWorkmate-Forward-Source` / `X-XWorkmate-Forward-Target` / `X-XWorkmate-Forward-Trace`
  - `X-XWorkmate-Forward-Hop` strictly enforced `< 3`.
- **Session Stickiness**: Long-lived sessions (`session.start`, `pty.spawn`, `pty.input`, `pty.resize`, `worktree.diff`) remain pinned to the host owning the live process tree and Git worktree.
- **Permission Enforcement**: Mobile hosts carry explicit `readonly | approve | full` device permission tiers enforced before mutating actions (`pty.input`, `worktree.annotate`, plugin/config writes).
