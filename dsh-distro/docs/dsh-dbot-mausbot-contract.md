# `@ai-workspace-lab/dsh-dbot-mausbot` Integration Contract

**Status**: Draft v1.0 (Contract Specification)  
**Target Plugin**: `@ai-workspace-lab/dsh-dbot-mausbot` (extending `ds-bot` / `deepseek-bot` inside DSH Distro)  
**Remote Service**: `https://mausbot.svc.plus` (`OpenMausBot`, fronted by `accounts.svc.plus` auth boundary)  
**UI Surface**: XWorkmate **Bot 团队** panel

---

## 1. Purpose & Architectural Boundary

`@ai-workspace-lab/dsh-dbot-mausbot` bridges XWorkmate's **Bot 团队** panel (modeled on `ds-bot` Bots, Main Bots, Group Chats, `@mention` turns, and human-in-the-loop approvals) to the remote `mausbot.svc.plus` multi-bot runtime (`https://github.com/milind-soni/OpenMausBot`).

### Ownership Split

| Layer | Component | Responsibility |
| --- | --- | --- |
| Identity & Sync | `@ai-workspace-lab/dsh-xworkmate-account` (`ctx.svcplusAccount`) + `accounts.svc.plus` | User sign-in, session token lifecycle, `GET /api/auth/xworkmate/profile/sync` credential delivery, Cordis lifecycle events (`svcplus-account/state-changed`, `svcplus-account/signed-out`, `svcplus-account/session-expired`), edge `forward_auth` verification |
| DSH Plugin | `@ai-workspace-lab/dsh-dbot-mausbot` (extends `ds-bot`) | Translates `ds-bot` team state/events into `mausbot.svc.plus` REST + WebSocket calls; enforces signed-out fail-closed state |
| Edge Proxy | `mausbot.svc.plus` Caddy / Traefik | Enforces `accounts.svc.plus` auth boundary, strips spoofed `X-Account-*` headers, injects verified identity & `X-MausBot-Proxy-Token` |
| Remote Runtime | `OpenMausBot` (`:3100` internal) | Owns remote bot roster, group-chat round scheduling, `@mention` delegation, memory, and tool-approval pauses |

> **Hard Boundary**: `@ai-workspace-lab/dsh-dbot-mausbot` MUST NOT talk to `bridge.svc.plus` `/acp-server/*` or fall back to local `127.0.0.1:3080` / `13080` endpoints when `accounts.svc.plus` is signed out or `mausbot.svc.plus` is unreachable.

---

## 2. Auth Handshake (`accounts.svc.plus` + `profile/sync`)

### 2.1 Handshake Sequence

```mermaid
sequenceDiagram
    participant UI as "XWorkmate UI (Bot 团队)"
    participant Auth as "dsh-xworkmate-account"
    participant Plugin as "dsh-dbot-mausbot"
    participant Accounts as "accounts.svc.plus"
    participant Edge as "mausbot.svc.plus (Auth Proxy)"
    participant Bot as "OpenMausBot (:3100)"

    UI->>Auth: Sign in to accounts.svc.plus
    Auth->>Accounts: Authenticate & obtain sessionToken
    Auth->>Accounts: GET /api/auth/xworkmate/profile/sync (Bearer sessionToken)
    Accounts-->>Auth: 200 { MAUSBOT_SERVER_URL, MAUSBOT_AUTH_TOKEN, ... }
    Auth->>Auth: Store MAUSBOT_AUTH_TOKEN in secure storage only
    Auth-->>Plugin: Emit svcplus-account/state-changed (ready + scoped token)
    Plugin->>Edge: GET /api/v1/team/state (Authorization: Bearer <token>)
    Edge->>Accounts: forward_auth validate Bearer / Cookie
    Accounts-->>Edge: 200 (X-Account-User-Id, X-Account-Email, X-Account-Tenant-Id)
    Edge->>Bot: Proxy request + verified identity + X-MausBot-Proxy-Token
    Bot-->>Plugin: 200 TeamStateSnapshot
    Plugin->>Edge: WS Upgrade /ws (Authorization: Bearer <token>)
    Edge-->>Plugin: 101 Switching Protocols -> event: hello
```

### 2.2 `profile/sync` Payload Extension

`GET https://accounts.svc.plus/api/auth/xworkmate/profile/sync` (`Authorization: Bearer <accounts_session_token>`) returns bridge metadata alongside optional MausBot metadata:

```json
{
  "BRIDGE_SERVER_URL": "https://bridge.svc.plus",
  "BRIDGE_AUTH_TOKEN": "<managed-bridge-token>",
  "MAUSBOT_SERVER_URL": "https://mausbot.svc.plus",
  "MAUSBOT_AUTH_TOKEN": "<scoped-mausbot-token>",
  "MAUSBOT_AUTH_MODE": "scoped_bearer_or_accounts_session"
}
```

Rules:
1. `MAUSBOT_SERVER_URL` is treated as **metadata only** (the runtime endpoint defaults to `distro.manifest.json` -> `remoteServices.mausbot`, `https://mausbot.svc.plus`, unless explicitly configured by user override).
2. `MAUSBOT_AUTH_TOKEN` MUST be stored exclusively in OS/DSH secure storage (`secrets` store), never in `SharedPreferences`, `localStorage`, plaintext `state.json`, or logs.
3. If `MAUSBOT_AUTH_TOKEN` is omitted by `profile/sync`, the plugin uses the active `accounts.svc.plus` session token (`Authorization: Bearer <accounts_session_token>`), which `mausbot.svc.plus` `forward_auth` validates directly.
4. **Never pass tokens in URL query strings** (`?token=` or `#token=`). WebSocket connections (`wss://mausbot.svc.plus/ws`) MUST authenticate via `Authorization: Bearer <token>` during the HTTP upgrade handshake.
5. On `401` or `403` from `mausbot.svc.plus`, the plugin triggers one bounded token re-sync via `profile/sync`; if re-sync fails or returns `401`, the plugin transitions to `SIGNED_OUT_LOCKED` (fail-closed).

---

## 3. Bot & Group-Chat Discovery Schema

### 3.1 Discovery Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/team/state` | Fetch full snapshot: `revision`, `bots[]`, `rooms[]`, `approvals[]`, `models[]`, `readOnly` |
| `GET` | `/api/v1/bots` | List accessible Bots for the authenticated account |
| `GET` | `/api/v1/bots/{botId}/messages?after_seq=0&limit=50` | Fetch paginated 1:1 chat history with a Bot |
| `GET` | `/api/v1/rooms` | List accessible Group Chats (`rooms`) |
| `GET` | `/api/v1/rooms/{roomId}/events?after_seq=0&limit=100` | Replay ordered group-chat events after reconnect (`seq` monotonic) |

### 3.2 Canonical TypeScript / JSON Data Contracts

```ts
export type BotWorkStatus =
  | 'idle'
  | 'thinking'
  | 'working'
  | 'waiting-approval'
  | 'failed'
  | 'offline';

export type PermissionPreset = 'read-only' | 'workspace' | 'full-access';

export interface MausBotProfile {
  id: string;
  name: string;
  role: string;
  brief?: string;
  instructions?: string;
  model: string | null;
  isMainBot: boolean;
  avatar?: {
    shape?: string;
    color?: string;
    imageUrl?: string;
  };
  permissionPreset: PermissionPreset;
  capabilities: string[];
  status: BotWorkStatus;
  activeTool?: string | null;
  waitingApprovalId?: string | null;
  sessionId: string;
  updatedAt: string; // RFC 3339
}

export type RoomReplyMode = 'admin' | 'round-robin' | 'mention-only';

export interface MausGroupRoom {
  id: string;
  name: string;
  notice?: string;
  adminBotId: string;
  memberBotIds: string[];
  replyMode: RoomReplyMode;
  samePermissionForAll: boolean;
  permissionPreset?: PermissionPreset;
  seq: number; // Monotonic room log sequence
  unreadCount: number;
  preview?: string;
  activeSpeakers: Array<{
    botId: string;
    status: 'speaking' | 'posted' | 'passed' | 'working' | 'waiting-approval' | 'failed';
  }>;
  updatedAt: string; // RFC 3339
}

export interface MausGroupMessage {
  seq: number;
  id: string;
  roomId: string;
  authorKind: 'user' | 'bot' | 'system';
  botId?: string;
  authorName: string;
  kind: 'message' | 'done' | 'stopped' | 'pass' | 'approval-wait' | 'error';
  text: string;
  mentions: string[]; // Target botIds parsed from @Name
  replyToSeq?: number;
  roundId?: string;
  createdAt: string; // RFC 3339
}

export interface MausTeamStateSnapshot {
  schemaVersion: 1;
  revision: number;
  accountUserId: string;
  mainBotId: string | null;
  bots: MausBotProfile[];
  rooms: MausGroupRoom[];
  pendingApprovals: MausApprovalRequest[];
  readOnly: string | null; // Non-null reason if current viewer cannot mutate team state
}
```

### 3.3 Mapping Between `ds-bot` and `OpenMausBot`

| `ds-bot` Concept (`state.json` / `channel.js`) | `OpenMausBot` / `mausbot.svc.plus` Field | XWorkmate **Bot 团队** UI Behavior |
| --- | --- | --- |
| `mainBotIds[0]` (Chief) | `mainBotId` / `isMainBot: true` | Pinned at top of **Bot 团队** sidebar |
| `bots[id]` + `chatOf(bot.id)` | `MausBotProfile` (`id`, `sessionId`) | Individual Bot card + 1:1 chat view |
| `rooms[id]` + `room.log` + `room.seq` | `MausGroupRoom` + `MausGroupMessage` | Group chat channel with ordered speaker badges |
| `[PASS]` silent turn (`isPass`) | `kind: 'pass'` / `bot.turn.pass` | Collapsed or hidden turn indicator; does not pollute transcript |
| `rt.approvalsView()` | `pendingApprovals` (`MausApprovalRequest`) | Renders interactive **Approve / Reject** card in Bot/Room view |

---

## 4. Streaming Message & `@mention` Delegation Events

### 4.1 Transport & Outbound Commands

Primary live channel: `wss://mausbot.svc.plus/ws`  
HTTP fallback (when WS is reconnecting):
- `POST /api/v1/bots/{botId}/messages` -> `{ "clientRequestId": "<uuid>", "text": "...", "attachments": [...] }`
- `POST /api/v1/rooms/{roomId}/messages` -> `{ "clientRequestId": "<uuid>", "text": "...", "mentions": ["<botId>"], "referencedChatIds": [...] }`
- `POST /api/v1/rooms/{roomId}/stop` -> `{ "clientRequestId": "<uuid>", "botId"?: "<optional-target>" }`

All mutating POST calls MUST include an idempotent `clientRequestId` (UUID v4) so retries after transient drops never duplicate messages or bot turns.

### 4.2 Server-to-Client Event Envelope

Every WebSocket frame (and `/api/v1/rooms/{roomId}/events` replay record) uses a single envelope:

```json
{
  "schemaVersion": 1,
  "eventId": "evt_01J...",
  "seq": 42,
  "ts": "2026-12-01T08:00:00.123Z",
  "type": "<event-type>",
  "roomId": "room_eng",
  "botId": "bot_coder",
  "payload": {}
}
```

### 4.3 Event Catalog

| Event `type` | Payload Fields | Semantics |
| --- | --- | --- |
| `hello` | `{ revision, heartbeatIntervalMs, serverVersion }` | Sent immediately after WS auth succeeds; client compares `revision` and calls `/api/v1/team/state` if stale |
| `team.state.revision` | `{ revision }` | Roster/room metadata mutated; client refreshes `/api/v1/team/state` |
| `bot.turn.start` | `{ attemptId, roundId?, sessionId, turn }` | Bot begins generating a reply |
| `bot.stream.delta` | `{ attemptId, delta }` | Incremental UTF-8 text chunk for live streaming bubble |
| `bot.turn.end` | `{ attemptId, messageId, finalText, mentions[] }` | Generation finished; commits final message |
| `bot.turn.pass` | `{ roundId, reason: "nothing_to_add" }` | Bot replied `[PASS]` and yields turn silently (`ds-bot` parity) |
| `room.message.created` | `{ message: MausGroupMessage }` | Authoritative committed room message with monotonic `seq` |
| `room.mention.delegated` | `{ roundId, fromAuthorKind, fromId, targetBotIds[], hopCount, maxHops, turnOrder[], contextRef? }` | Triggered when user or Bot `@mentions` another Bot; updates **Bot 团队** speaker queue UI |
| `bot.work.status` | `{ status: BotWorkStatus, activeTool?: string, error?: string }` | Real-time status badge update (`thinking`, `working`, `waiting-approval`, `idle`) |
| `approval.requested` | `MausApprovalRequest` (see Section 5) | Pauses tool execution and renders approval card |
| `approval.resolved` | `{ approvalId, outcome, resolvedBy, resolvedAt }` | Dismisses or updates approval card across all open clients |

### 4.4 `@mention` Delegation & Loop Guardrails

To mirror `ds-bot`'s cost and round safety (`src/host/groups.js`):
1. **Self-mention suppression**: `@Name` written by Bot A mentioning itself MUST NOT trigger a recursive turn on Bot A.
2. **Bounded hop count**: Every `room.mention.delegated` event tracks `hopCount` and `maxHops` (server-enforced default `<= 4` per round; admin bot configurable up to cap). Once `hopCount >= maxHops`, further `@mentions` are recorded as plain text and not dispatched.
3. **Non-blocking parallel work**: When a delegated Bot runs long-lived tools (`status: 'working'`), the room round yields so the user and other Bots are not deadlocked; final completion posts a `room.message.created` with `kind: 'done'`.
4. **Immediate cancellation**: Clicking **Stop** in XWorkmate invokes `POST /api/v1/rooms/{roomId}/stop`, canceling active LLM/tool execution and emitting `kind: 'stopped'`.

---

## 5. Permission / Approval Card Forwarding (Human-in-the-Loop)

Mirroring `ds-bot/src/host/approvals.js`, a Bot in either a 1:1 session or a hidden group session pauses before executing gated tools (shell command, file write outside workspace, external MCP tool, secret request) and forwards an approval card to XWorkmate.

### 5.1 `approval.requested` Payload Schema

```ts
export interface MausApprovalRequest {
  approvalId: string;
  botId: string;
  botName: string;
  roomId?: string; // Present when triggered inside a group chat
  sessionId: string;
  tool: string;
  reason: string; // Truncated <= 500 chars
  detail: {
    command?: string;
    path?: string;
    code?: string;
    diffPreview?: string;
  };
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  answerable: boolean;
  createdAt: string; // RFC 3339
  expiresAt: string; // RFC 3339
}
```

### 5.2 Approval Answer Endpoint

XWorkmate **Bot 团队** renders an interactive card with **Allow Once** and **Reject** actions. Selecting an option calls:

- **HTTP**: `POST /api/v1/approvals/{approvalId}/answer`
- **WS**: `{ "type": "approval.answer", "payload": { ... } }`

Request body:

```json
{
  "decision": "allow",
  "scope": "once",
  "clientRequestId": "8f2f5a68-6a79-4d4a-8d70-3b8d97c601aa"
}
```

- `decision`: `"allow" | "reject"`
- `scope`: `"once" | "session"` (servers MUST reject `"session"` for `riskLevel: "critical"` or when room policy locks `read-only`)
- **Responses**:
  - `200 OK`: `{ "approvalId": "...", "outcome": "allowed-once" | "rejected" }`
  - `409 Conflict`: `{ "error": { "code": "mausbot/approval_stale", "message": "This approval is no longer open" } }` (mirrors `ds-bot`'s `bot/stale`)
  - `403 Forbidden`: Caller is not the owning `accounts.svc.plus` user of the Bot/room

### 5.3 Human-in-the-Loop Safety Invariants

1. **No bot self-approval**: Neither `OpenMausBot` nor another Bot (including Main Bot) may call `/api/v1/approvals/*/answer`; the edge proxy and runtime enforce user-session ownership.
2. **No secret leakage in cards**: `request_secret` style prompts must never echo secret values in `approval.requested` or `room.message.created` payloads; secret entry stays isolated in dedicated masked secret inputs.
3. **Timeout fail-closed**: If `expiresAt` passes or the user signs out, pending approvals resolve as `cancelled` / `expired` (never `allow`).

---

## 6. Disconnect / Signed-Out Fail-Closed Behavior

### 6.1 Connection State Machine

```mermaid
stateDiagram-v2
    [*] --> SIGNED_OUT_LOCKED
    SIGNED_OUT_LOCKED --> AUTHENTICATING: "accounts.svc.plus sign-in"
    AUTHENTICATING --> CONNECTED: "profile/sync + /api/v1/team/state + WS hello"
    AUTHENTICATING --> SIGNED_OUT_LOCKED: "401 / missing token / sign-out"
    CONNECTED --> DEGRADED_RECONNECTING: "WS transport drop (still signed in)"
    DEGRADED_RECONNECTING --> CONNECTED: "WS reconnected + after_seq replay"
    DEGRADED_RECONNECTING --> SIGNED_OUT_LOCKED: "401/403 or user sign-out"
    CONNECTED --> SIGNED_OUT_LOCKED: "User signs out or token revoked"
```

### 6.2 Mandatory Fail-Closed Rules

When the user is **signed out** of `accounts.svc.plus` (Cordis events `svcplus-account/signed-out` or `svcplus-account/session-expired`), or when `MAUSBOT_AUTH_TOKEN` is missing / revoked (`401`):

1. **Zero outbound requests**: `@ai-workspace-lab/dsh-dbot-mausbot` MUST immediately abort all HTTP requests and close the `wss://mausbot.svc.plus/ws` socket (close code `1000` on sign-out, `4001` on auth rejection).
2. **Purge credentials & sensitive state**:
   - Clear `MAUSBOT_AUTH_TOKEN` from memory and managed secure storage.
   - Purge cached room transcripts, bot instructions, and pending approval cards from runtime memory so another user signing in on the same device never sees stale data.
3. **No fallback to local or sibling tokens**:
   - **MUST NOT** fall back to `http://127.0.0.1:3080`, `http://127.0.0.1:13080`, or `ds-bot` local filesystem state (`~/.dsh/bot`) as a silent substitute for remote `mausbot.svc.plus`.
   - **MUST NOT** reuse `BRIDGE_AUTH_TOKEN`, `XRD_TOKEN`, or stale managed tokens from prior sessions.
4. **UI state in **Bot 团队** panel**:
   - Disable message composer, bot creation, and approval buttons.
   - Display explicit disconnected / sign-in-required banner with CTA to sign in via `accounts.svc.plus`.

### 6.3 Transient Disconnect Recovery (Signed-In Only)

When the user remains validly signed in to `accounts.svc.plus` and the WebSocket drops due to network interruption:
1. Retry WS connection with jittered exponential backoff (`1s`, `2s`, `4s`, `8s`, capped at `30s`, max 5 attempts before surfacing manual **Reconnect**).
2. During reconnect, show **Reconnecting** status in the **Bot 团队** header and keep outbound sends queued or explicitly disabled until `hello` completes (never silently drop user messages).
3. On reconnect, call `GET /api/v1/rooms/{roomId}/events?after_seq=<lastSeenSeq>` and `GET /api/v1/team/state` to recover missed messages and re-render any open `approval.requested` cards.
