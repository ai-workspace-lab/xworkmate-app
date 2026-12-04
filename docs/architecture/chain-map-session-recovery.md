# Chain Map: Session Recovery (Desktop, Mobile Xconnect-one, Bridge & PTY)

Repo chain: `xworkmate-app` ↔ `xworkmate-bridge` ↔ `DSH Host` (`dsh-pty-process-host`)

> Legacy OpenClaw gateway recovery paths have been removed with no backward compatibility. See [mobile-xconnect-pty-architecture-adr.md](./mobile-xconnect-pty-architecture-adr.md).

## 1. Recovery Scenarios

### S0: Shared Session Cursor Attach (`after_seq`)
- Server-hosted sessions remain the single source of truth; local bindings store only `{ sessionId, namespaceId, lastEventSeq, snapshotVersion }` and never store credentials.
- Catch-up protocol:
  1. `GET /api/v1/sessions/{sessionId}` (authoritative snapshot)
  2. `GET /api/v1/sessions/{sessionId}/events?after_seq={cursor}&limit={n}` (ordered replay)
- If a sequence gap is detected, partial deltas are discarded and a single fresh snapshot + replay is attempted.

### S1: Desktop Shell Restart (`DshRuntimeSupervisor`)
- `lib/shell/dsh_runtime_supervisor.dart` spawns the bundled Node `dsh` host on loopback (`127.0.0.1:<port>`), probes `/healthz` with the per-launch token, and transitions `starting → ready`.
- Unexpected child exit triggers bounded exponential backoff up to `maxRestarts` (`3`); `stop()` escalates `SIGTERM → SIGKILL` after `shutdownGracePeriod` (`3s`).
- User session data in `~/.xworkmate/dsh-home` is preserved across distro upgrades without wiping user history or memory.

### S2: Mobile Xconnect-one Network Handoff & PTY Cursor Replay (`S-Mobile-PTY`)
- `MobileHostCatalogController` stores non-secret host metadata separately from per-host tokens (`xworkmate.mobile.host_token.<hostId>` in `FlutterSecureStorage`).
- Switching hosts or signing out calls `DshRuntimeSupervisor.disconnectMobile()` immediately; missing token or signed-out state keeps the client strictly in `DshRuntimePhase.disconnected` (`shell_disconnected_view`) with zero cross-host token fallback.
- On 5G ↔ Wi-Fi switch or Xconnect-one tunnel reconnect (Phase 2):
  1. Mobile re-subscribes via `pty.stream({ ptyId, afterSeq })` on `/acp/rpc`.
  2. `@ai-workspace-lab/dsh-pty-process-host` replays missed chunks from its bounded byte ring buffer.
  3. If `afterSeq` predates ring-buffer eviction (`truncatedFromSeq`), the client discards partial deltas, fetches the latest session + `worktree.diff` snapshot, and resumes streaming from head.

### S3: QMD Historical Context Continuation
- QMD synchronized task records are immutable historical sources. Selecting a QMD record loads its briefing as historical context for a new session draft; it does not mutate the QMD archive or resurrect an unrelated process.
