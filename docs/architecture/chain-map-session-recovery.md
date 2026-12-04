# Chain Map: Session Recovery

Repo chain: xworkmate-app → xworkmate-bridge

## Recovery Scenarios

### QMD history continuation (standalone or Accounts-backed Bridge)

QMD synchronized records are immutable history sources. Selecting a source loads
its briefing and retains the catalog title even when it becomes the current
selection. Submitting a message creates a new App-owned draft containing the
source key and briefing, then uses the normal authenticated Bridge task path.
The submitted prompt labels the briefing as historical data, not new execution
authorization. This reconstructs context; it does not resume a source tool's
native session or modify its QMD task record.

Bridge operates independently in self-hosted mode. Accounts session API and
Accounts identity are optional integrations selected explicitly by deployment
configuration. A configured Accounts upstream must not silently switch stores
when unavailable. Endpoint health, durable persistence and real model replies
remain separate acceptance gates.

The two integration choices are independent:

- Without Accounts, Bridge authenticates a private local operator and owns its
  durable session API; connecting an account is not a prerequisite for chatting.
- Optional Accounts identity changes authentication/identity mapping, not the
  selected session storage owner. Token rotation must not orphan stored sessions.
- Optional Accounts session API explicitly delegates session persistence to
  Accounts. Errors remain visible; they do not create a second local session.

QMD remains the history/document and retrieval integration in each mode, not a
second live execution authority. This initial standalone mode is single-user
private only; optional identity integration does not establish multi-tenant safety.

### Standalone conversation binding and acceptance gates

Immediate role conversations reuse the existing `TaskSessionBindingStore`, scoped
by local thread, selected connection source and canonical Bridge endpoint. The
binding is persisted before sending the first message. Later turns verify the
bound session rather than creating a new session on each send. A missing or
inconsistent binding fails visibly instead of silently forking conversation state.
Changing a bearer alone does not change the local binding key.

Authentication follows the selected source: manual Bridge uses its saved secure
credential; cloud uses the signed-in account credential. An explicit source with
missing credentials cannot fall through to another source or environment token.

The Bot team page resolves that credential asynchronously during load because
desktop credentials may come from secure storage. A successfully configured
standalone Bridge can list or create a task session and accept role tasks while
the user is signed out of Accounts. Missing configuration or credential errors
remain visible and keep sending disabled; they are not reported as an account
sign-in requirement.

Acceptance is staged: unit/widget contract tests, PostgreSQL integration tests,
review and PR checks, merged source, then separately authorized runtime delivery
and real two-turn/restart verification. Fixtures and a merged PR are not evidence
of a successful live model conversation. Ownership-loss safety and committed
credential hygiene must be resolved before final product acceptance.

### S0: Shared cloud-session attach (runtime contract, controller wiring pending)

The cloud-session MVP keeps the current TaskThread/UI identity local while a
small durable binding points at the Bridge-hosted authoritative session:

```
TaskThread.threadId / sessionKey (local)
  └─ TaskSessionBinding
     ├─ cloudSessionId
     ├─ namespaceId
     ├─ lastEventSeq
     └─ snapshotVersion
        └─ Bridge /api/v1
           ├─ GET /sessions/{sessionId}                 snapshot
           └─ GET /sessions/{sessionId}/events
                  ?after_seq={cursor}&limit={n}          ordered replay
```

`TaskSessionSyncService` always loads a server snapshot before replaying newer
events. If the event sequence has a gap, the partial replay is discarded and a
fresh snapshot + replay is attempted once. Session/namespace mismatches are
rejected before the local cursor is persisted. Server events remain the source
of truth; the binding is only an identity/cursor cache and contains no message,
artifact, endpoint, or credential data.

This slice does not switch `AppController` to the cloud path. The HTTP
transport and authorization adapter remain injected so the existing managed
Bridge endpoint/token resolver can be connected only after the Bridge routes
are deployed, without changing widgets, navigation, or local execution.

Key files:

- `lib/runtime/task_session_api_client.dart`
- `lib/runtime/task_session_binding.dart`
- `lib/runtime/task_session_sync_service.dart`
- `lib/runtime/session_sync_contract.dart`

### S1: App restart with running task

```
App starts
  └─ AppController.restoreTaskThreads()
     └─ ThreadStorage.loadAllThreads() → TaskThread[]
        └─ For each thread with lifecycleStatus=running:
           └─ resolveGatewayThreadConnectionState()
              ├─ thread has pendingTurnId?
              │   ├─ Yes → pollBridgeTaskSnapshot(turnId)
              │   │   └─ xworkmate.tasks.get({ sessionId, threadId, turnId })
              │   │       ├─ Terminal snapshot found → apply result and mark ready
              │   │       ├─ Session not found → mark failed
              │   │       └─ No response → mark unrecovered
              │   └─ No → mark ready (no pending turn)
              │
              └─ thread lifecycleStatus=queued?
                 └─ drainOpenClawGatewayQueue() → re-send

Key files:
  lib/app/app_controller_desktop_thread_sessions.dart
  lib/runtime/external_code_agent_acp_desktop_transport.dart
```

### S1-storage: Thread store layout (TaskThreadStore providers)

`SettingsStore` delegates task-thread persistence to the platform's
`TaskThreadStore` (resolved via `TaskThreadStoreRegistry`). Both backends
share one contract: per-session records plus an ordering index — never a
single monolithic list, and (since 2026-07-20) never any legacy-format
reading or migration.

Desktop — `FileTaskThreadStore` under `tasks/`:

```
tasks/
  index.json                      { "version": 1, "threadIds": [ordered] }
  <base64url(threadId)>.json      one TaskThread per file
  *.invalid-<ts>.bak              pre-recovery byte backups (never read)
```

The separate Desktop cloud-binding cache is stored one record per local key:

```
tasks/
  session-bindings/
    <base64url(localTaskThreadKey)>.json
```

It does not alter the existing TaskThread JSON schema or ordering index.

Mobile — `PrefsTaskThreadStore` in SharedPreferences (iOS UserDefaults):

```
xworkmate.tasks.index                       ordered index JSON (same shape)
xworkmate.tasks.thread.<threadId>           one TaskThread JSON string
xworkmate.tasks.invalid.<threadId>-<ts>     corrupt-value backups (never read)
xworkmate.storage.schemaVersion             migration anchor (currently 1)
```

- save diffs against the last written state and rewrites only dirty sessions
  (O(dirty), not O(history)); the index is rewritten only when membership or
  order changes.
- A corrupt record loses exactly that session: its original bytes are backed
  up (file: `*.invalid-<ts>.bak`; prefs: `xworkmate.tasks.invalid.*` key),
  the record is reported via `lastSkippedInvalidTaskThreadRecords`, and the
  source is removed so the failure does not repeat every launch.
- A crash between record writes and the index write leaves orphans; load
  appends any decodable record missing from the index (sorted by threadId),
  so orphans are recovered, not dropped.
- No fallback across backends: an empty prefs store is a legitimate empty
  state and never triggers reading sandbox files (prevents deleted-session
  resurrection). Pre-2026-07-20 layouts (`tasks/threads.json`, mobile
  sandbox files) are not read at all.

Key files:
  lib/runtime/task_thread_store.dart (FileTaskThreadStore / PrefsTaskThreadStore)
  lib/runtime/settings_store.dart (loadTaskThreads / saveTaskThreads)
  lib/runtime/file_store_support.dart (StoreLayout.taskFileForSessionKey, taskIndexFile)

### S1a: App update / reinstall on iOS (container UUID moved)

iOS assigns the app data container a new UUID on every update or reinstall.
The thread store files move with the container, but each persisted
`workspaceBinding.workspacePath` is an absolute path that still names the old
container root, so every managed `localFs` binding goes stale at once.

```
App starts (new container UUID)
  └─ restoreAssistantThreadsInternal(records)
     └─ For each record with workspaceKind=localFs, app-owned sessionKey,
        and a managed-shape path (…/.xworkmate/threads/<name>):
        └─ localThreadWorkspacePathInternal(sessionKey)  → canonical path
           under the CURRENT base (iOS: app Documents; desktop: $HOME)
           ├─ differs from stored path → rebase binding to canonical
           │   (workspacePath + displayPath), count the migration
           └─ equal → keep as-is
  └─ rebased count > 0 → saveTaskThreads(all records) once, so the next
     launch (and any on-disk inspection) no longer sees old-container paths
```

Non-managed custom `localFs` paths are never touched — only the managed
layout is derivable from the sessionKey. Active sessions would also self-heal
via `ensureDesktopTaskThreadBindingInternal` on activation; the restore-time
rebase exists for historical threads that are never activated but whose
paths are still read directly (artifact sync guards, workspace reveal).

Key files:
  lib/app/app_controller_desktop_thread_storage.dart (restoreAssistantThreadsInternal)
  lib/app/app_controller_desktop_thread_binding.dart (isManagedLocalThreadWorkspacePathInternal, localThreadWorkspacePathInternal)
  lib/app/app_controller_desktop_settings_runtime.dart (persist-once after rebase)

### S2: Bridge restart (all sessions lost)

```
Bridge sends SSE close / WebSocket disconnects
  └─ App: ExternalCodeAgentAcpDesktopTransport detects disconnect
     └─ Enter recovery mode
        ├─ Attempt reconnection to bridge /acp
        ├─ If reconnected:
        │   └─ Call xworkmate.tasks.get for each pending task
        │       ├─ Task found → continue with snapshot
        │       └─ Session not found (all sessions lost)
        │          → Mark task as failed with ACP_BRIDGE_RESTART
        └─ If cannot reconnect:
           └─ Exponential backoff, max retries
              → Eventually mark as ACP_UNREACHABLE

Key files:
  lib/runtime/gateway_runtime_core.dart (reconnection logic)
  lib/runtime/external_code_agent_acp_desktop_transport.dart (recovery)
```

### S3: Network interruption mid-task

```
SSE stream interrupted (network flap)
  └─ App: Transport detects stream close without terminal
     └─ Enter polling mode
        └─ Every N seconds: xworkmate.tasks.get({ sessionId, threadId, turnId })
           ├─ Terminal snapshot → apply result, mark ready, stop polling
           ├─ Still running → continue polling
           ├─ Session not found → mark failed
           └─ Max poll attempts reached → mark unrecovered

Critical parameters (check actual values in code):
  - poll interval: ? seconds
  - max poll attempts: ?
  - total poll timeout: ?

Key files:
  lib/runtime/external_code_agent_acp_desktop_transport.dart
```

### S4: OpenClaw gateway unreachable

```
Bridge side:
  └─ Gateway client: gatewayruntime/runtime.go
     └─ scheduleReconnect() with 2s delay
        └─ Suppressed for auth errors
        └─ openClawSilentFailureExceeded() → 10 min timeout
           └─ Mark task as OPENCLAW_GATEWAY_LOST

App side:
  └─ Receives SSE session.update with status=failed
     └─ applyGatewayChatResult() → lastResultCode=OPENCLAW_GATEWAY_LOST
     └─ TaskThread lifecycleStatus → ready
```

### S4a: Agent fails before producing output

```
OpenClaw agent_end(success=false, runId, error)
  └─ openclaw-multi-session-plugins persists xworkmate.taskRuns[runId]
     └─ App polls xworkmate.tasks.get
        └─ Native detached-task record absent
           └─ Plugin returns durable status=failed + sanitized error
              └─ Bridge preserves terminal failure (no artifact wait)
                 └─ App clears pending and shows the model/provider error

expectedArtifactDirs remain scan hints. An empty reports/ or artifacts/
directory cannot convert this terminal failure back to running.
```

### S5: App resend on OpenClaw lane busy

```
App: sendChatMessage() with executionTarget=gateway
  └─ isOpenClawLaneIdle() → false (5 active tasks)
     └─ queueOpenClawGatewayWork()
        ├─ lifecycleStatus = queued
        ├─ Position in queue: N (max 20)
        ├─ Queue timeout: 10 min
        └─ drainOpenClawGatewayQueue()
           ├─ Poll for lane idle + position=0
           ├─ Lane becomes idle:
           │   └─ Dequeue → send normally
           └─ Queue timeout:
              └─ lifecycleStatus = ready
              └─ lastResultCode = OPENCLAW_GATEWAY_BUSY

Note: The app-side queue is SEPARATE from bridge-side admission gate.
Bridge also has its own 5/20/10min admission control.

Double queue scenario:
  App queue (5/20) → waits → sends to bridge
  Bridge queue (5/20) → waits → sends to OpenClaw

Potential issue: App queue drains after lane idle, but bridge gate
might also be busy → further delay not visible to app UI.
```

## Recovery State Machine

```mermaid
stateDiagram-v2
  [*] --> Running: task submitted
  Running --> Running: SSE streaming
  Running --> Lost_Connection: socket close / network flap

  Lost_Connection --> Polling: xworkmate.tasks.get
  Polling --> Recovered: terminal snapshot
  Polling --> Polling: still running
  Polling --> Session_Not_Found: bridge restarted
  Polling --> Max_Retries: exceeded

  Recovered --> Ready: result applied; artifact sync status records missing outputs
  Session_Not_Found --> Failed: ACP_BRIDGE_RESTART
  Max_Retries --> Failed: ACP_UNRECOVERABLE

  Running --> Failed: task error / gateway lost
  Failed --> Ready: error recorded
```

## Bridge Session Store (Memory-Only)

```
xworkmate-bridge: internal/acp/types.go
  Server struct {
    sessions map[string]*session  // ← IN-MEMORY ONLY
  }

session struct {
  id           string
  threadId     string
  turnId       string
  runId        string
  sessionKey   string
  openclaw     *OpenClawTaskRecord  // nil for non-gateway sessions
  history      []message
  ...
}

No persistence:
  - Bridge restart → all sessions lost
  - xworkmate.tasks.get returns "session not found"
  - App must detect and mark as failed
```

## Key Bridge RPC Methods for Recovery

| Method | Params | Returns |
|--------|--------|---------|
| `xworkmate.tasks.get` | appThreadKey, openclawSessionKey, runId/taskId | Native task snapshot, durable agent_end run snapshot, or structured lookup error |
| `xworkmate.tasks.cancel` | appThreadKey, openclawSessionKey, runId/taskId | Cancel confirmation |
| Removed: Bridge task reassociation | artifactScope/runId-derived taskHandle | No longer supported; route through native task registry |

## App Recovery Flow (Detailed)

```
resolveGatewayThreadConnectionState(thread)
  ├─ thread.lifecycleStatus == "queued"
  │   └─ drainOpenClawGatewayQueue()
  │
  ├─ thread.lifecycleStatus == "running"
  │   ├─ thread.lastTurnId exists?
  │   │   ├─ Yes → transport.pollBridgeTaskSnapshot(turnId)
  │   │   │   └─ xworkmate.tasks.get:
  │   │   │       ├─ completed/failed → applyGatewayChatResult() and mark ready
  │   │   │       ├─ running → leave as running, continue SSE
  │   │   │       └─ not found / error:
  │   │   │          ├─ isBridgeAvailable()
  │   │   │          │   ├─ Yes → bridge restarted, mark failed
  │   │   │          │   └─ No  → network issue, retry later
  │   │   │          └─ set lifecycleStatus = ready
  │   │   │             set lastResultCode = ACP_SESSION_NOT_FOUND
  │   │   │
  │   │   └─ No → set lifecycleStatus = ready (no pending turn)
  │   │
  │   └─ no lastTurnId → ready
  │
  └─ thread.lifecycleStatus == "ready" || "archived"
     └─ No recovery needed
```

## Fragile Points for Recovery

1. **R1: Bridge restart detection**: App must distinguish "bridge restarted, sessions lost" from "network temporarily down". Currently relies on `xworkmate.tasks.get` returning "not found" while bridge is reachable.

2. **R2: Double queuing**: App has its own queue, bridge has admission gate. If both are congested, total wait time can exceed user expectations.

3. **R3: Stale running state**: If app crashes mid-task, on restart the thread shows lifecycleStatus=running. The xworkmate.tasks.get probe is the only way to resolve.

4. **R4: Polling parameters**: Hardcoded poll interval/retry values in `ExternalCodeAgentAcpDesktopTransport` need to align with bridge's task deadlines (10/30/60 min). If polling stops before deadline, app marks failed while task is still running.

5. **R5: OpenClaw handle expiration**: The bridge's in-memory `OpenClawTaskRecord` is not authoritative after restart. The plugin's SessionEntry-backed agent_end record preserves known terminal states; runs that ended before this record was written still fall back to the bounded deadline path.

## Product worker extension

The product mode is stored on the App thread and captured per turn in
`metadata.xworkmateProductCapability` (`schemaVersion: 1`, Chat/Work/Coding).
Bridge validates this contract, resolves the real OpenClaw session and passes
`productCapability` to `xworkmate.session.prepare`. The Gateway tool host binds
the current trusted session/run/tool-call context to that prepared artifact
scope before running Work (DSH ACP) or Coding (OpenCode v2). Neither the App nor
model chooses a filesystem execution scope. Cancellation/recovery continues
to use the existing mapped App/OpenClaw/run identity; mode changes affect
subsequent turns and do not reclassify an active run.

Coding exports `code.diff` and `tests.log` into the current task artifact scope.
The existing file list and text preview render these actual outputs; successful
file export alone does not establish passing tests. Runtime progress and
terminal state use the existing Gateway task event/snapshot contract.

Explicit model selections are complete `xworkmate/<model>` refs from the live
Gateway catalog. Other providers and offline/local preset lists are not offered
for product Gateway execution. Empty catalog blocks product execution; a turn
must capture an available central ref. `sessions.patch` must apply that model to the
mapped Gateway session before `chat.send`; patch failure blocks submission.

These changes have local contract/widget/build evidence only. Worker execution,
remote cancellation, tenant isolation, artifacts and reconnect continuity still
require deployed end-to-end acceptance. Scheduled AutoBot worker execution also
requires a trusted hook to prepare its server-created cron session/run scope.

### Product name and transport ownership

`ThreadContextState.productMode` persists `coding` and `autoBot`. Only decoding
old persisted thread data maps `code` to Coding. The deployed schemaVersion 1
Bridge/plugin contract still transports Coding as `mode: "code"`; this is one
route with a wire-name mapping, not a second product mode. The Bridge/plugin
contract owners must define a new schema version, deploy compatible consumers,
and verify mixed-version rollout before changing that value. No calendar date
or automatic migration is assumed.

AutoBot selection opens native scheduled-task management. Composer management
copies the draft into its prompt field and retains the original draft and
attachments; it never calls chat.send/session.start. The controller rejects
ordinary turns on AutoBot threads before binding, prepare or task submission.
Its native cron methods continue through the authenticated Bridge runtime RPC.

The desktop/mobile composer has no Provider or Gateway/Agent route choice.
OpenClaw is the fixed execution provider behind Bridge. Central model selection
remains in existing settings/catalog controls; removing Provider does not remove
model configuration or introduce a direct vendor/OAuth route.

### S-Mobile-PTY (Planned — ADR, Pending Implementation): Mobile Xconnect-one Handoff & PTY Cursor Replay

See [mobile-xconnect-pty-architecture-adr.md](./mobile-xconnect-pty-architecture-adr.md) (Status: Proposed).
Extends `S0` shared-session cursor semantics to mobile CLI PTY takeover over Xconnect-one:

- Each live PTY managed by `@ai-workspace-lab/dsh-pty-process-host` retains a bounded byte ring buffer tagged with monotonically increasing `seq` cursors.
- When a mobile client switches networks (5G ↔ Wi-Fi) or re-establishes its Xconnect-one tunnel, it re-subscribes via `pty.stream({ ptyId, afterSeq })` on `/acp/rpc`.
- If `afterSeq` falls behind the ring-buffer eviction floor (`truncatedFromSeq` present), the client discards partial deltas, fetches the latest session/worktree snapshot, and resumes streaming from the new head cursor — matching `S0`'s gap-recovery invariant.
- Signed-out or missing-token state remains strictly disconnected (`FlutterSecureStorage` only; no stale credential reuse).
