# Architecture Map (XWorkmate Flutter Thin Shell + DSH Distro + Xconnect-one)

> OpenClaw (`openclaw.svc.plus`, `openclaw-multi-session-plugins`, `~/.openclaw/`) has been decommissioned with no backward compatibility.

## System Topology

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ xworkmate-app (Flutter Single Codebase: macOS / Linux / Windows / iOS / Android) │
│  ├─ Desktop: lib/shell/ (DshRuntimeSupervisor -> local Node dsh host)   │
│  ├─ Mobile:  lib/mobile/ (MobileHostCatalog + Orca-style UI + WebView)  │
│  └─ Distro:  dsh-distro/packages/ (zero upstream @deepseek-ai/dsh edits)│
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ Desktop: loopback http://127.0.0.1:<port>
                                │ Mobile:  strict https:// / wss:// via Xconnect-one
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Remote / Local Execution Plane                                          │
│  ├─ xworkmate-bridge (/acp/rpc + WS/SSE + after_seq cursor replay)      │
│  ├─ DSH Host (@deepseek-ai/dsh@0.2.x + dsh-xconnect-one + AgentTeams)   │
│  ├─ DSH Mobile API (/api/mobile/v1 direct-only + readonly/approve/full) │
│  └─ dsh-pty-process-host (Universal CLI PTY engine + worktree.diff)     │
└─────────────────────────────────────────────────────────────────────────┘
```

## Key Architecture References

- Canonical ADR: [mobile-xconnect-pty-architecture-adr.md](../architecture/mobile-xconnect-pty-architecture-adr.md)
- Task execution chain: [chain-map-task-execution.md](../architecture/chain-map-task-execution.md)
- Artifact lifecycle: [chain-map-artifact-lifecycle.md](../architecture/chain-map-artifact-lifecycle.md)
- Session recovery: [chain-map-session-recovery.md](../architecture/chain-map-session-recovery.md)
- Distributed bridge & Xconnect-one: [chain-map-bridge-distributed.md](../architecture/chain-map-bridge-distributed.md)
