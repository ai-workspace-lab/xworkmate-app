# `svc.plus` Remote Services Deployment Guide

Decoupled deployment packages for the three XWorkmate / DSH Distro remote services under `*.svc.plus`:

| Service | Domain | Upstream Repository | Primary Role | Default Container Port |
| --- | --- | --- | --- | --- |
| **Bridge** | `bridge.svc.plus` | `xworkmate-bridge` | APP-facing ACP WebSocket/JSON-RPC control plane, stateless Accounts session proxy (`/api/v1/*`), QMD context proxy (`/api/v1/agent/*`) | `8787/tcp` |
| **AI Desktop** | `ai-desktop.svc.plus` | `xworkmate-remote-desktop` | Xvfb + GStreamer H.264 WebRTC remote desktop & CUA actuation API (`/api/v1/desktop/*`, `/api/v1/devices/register`) | `8090/tcp` + UDP media range |
| **MausBot** | `mausbot.svc.plus` | `OpenMausBot` (`milind-soni/OpenMausBot`) | Multi-bot group chat & `@mention` orchestration backend protected behind `accounts.svc.plus` auth-proxy | `3100/tcp` (internal behind proxy) |

---

## 1. Architecture & Independent Lifecycle

```text
                    +------------------------+
                    |  accounts.svc.plus     |
                    |  (SSO / OIDC / Sync /  |
                    |   Introspection)       |
                    +-----------+------------+
                                |
         +----------------------+----------------------+
         |                      |                      |
         v                      v                      v
+--------+--------+   +---------+---------+   +--------+--------+
| bridge.svc.plus |   |ai-desktop.svc.plus|   |mausbot.svc.plus |
| Caddy / Traefik |   | Caddy / Traefik   |   | Caddy / Traefik |
|   + /healthz    |   |  + WebRTC UDP     |   |  + forward_auth |
+--------+--------+   +---------+---------+   +--------+--------+
         |                      |                      |
         v                      v                      v
  xworkmate-bridge    xworkmate-remote-desktop     OpenMausBot
     (:8787)                  (:8090)                (:3100)
```

### Decoupling Principles

1. **Independent deployables**: Each service owns its own `docker-compose.yml`, `.env.example`, edge proxy config, Kubernetes manifests (`k8s/`), and Vault secret path. Never merge all three into a single Compose file or single K8s Deployment.
2. **Independent release cadence**: Upgrading `xworkmate-bridge`, `xworkmate-remote-desktop`, or `OpenMausBot` must not restart or redeploy the other two services.
3. **No hardcoded secrets**: All Compose and K8s manifests use `${VAR}` placeholders, `env_file` / mounted `0600` token files, or HashiCorp Vault + External Secrets Operator (`ExternalSecret`).
4. **Fail-closed authentication**: Missing or expired `accounts.svc.plus` credentials must return `401`/`403` and never fall back to unauthenticated access or local loopback endpoints.

### Lifecycle Operations (Per Service)

- **Single-node Docker Compose (VPS / edge host)**:
  ```bash
  cd deploy/svc-plus/<service>.svc.plus
  cp .env.example .env
  # Populate required secrets in .env (and token file for ai-desktop), never commit .env
  docker compose pull
  docker compose up -d
  ```
- **Kubernetes / K3s (GitOps / Flux + External Secrets Operator)**:
  - Apply via Kustomize (`kubectl apply -k deploy/svc-plus/<service>.svc.plus/k8s` in staging, or sync via Flux in GitOps).
  - Verify `ExternalSecret` objects report `SecretSynced` before routing production traffic.
  - Rollback independently per Deployment (`kubectl rollout undo deployment/<name> -n <namespace>`).

---

## 2. DNS & TLS Checklist

| Hostname | DNS Record | Ports / Protocols | TLS Source (K8s) | TLS Source (Compose) |
| --- | --- | --- | --- | --- |
| `bridge.svc.plus` | `A` / `AAAA` (or `CNAME` to ingress VIP) | `443/tcp` (HTTPS + WSS `/acp`) | Vault KV `CICD/domains/svc.plus` -> `bridge-svc-plus-tls` | Caddy ACME (`{$ACME_EMAIL}`) |
| `ai-desktop.svc.plus` | `A` / `AAAA` directly to desktop host/LB (WebRTC ICE requires UDP reachability; **disable** HTTP-only orange-cloud proxy if it blocks UDP) | `443/tcp` (HTTPS signaling) + `50000-50050/udp` (WebRTC media, matching `XRD_UDP_PORT_MIN`-`MAX`) | Vault KV `CICD/domains/svc.plus` -> `ai-desktop-svc-plus-tls` | Caddy ACME (`{$ACME_EMAIL}`) |
| `mausbot.svc.plus` | `A` / `AAAA` (or `CNAME` to ingress VIP) | `443/tcp` (HTTPS + WSS `/ws`) | Vault KV `CICD/domains/svc.plus` -> `mausbot-svc-plus-tls` | Caddy ACME (`{$ACME_EMAIL}`) |

### Pre-Flight Checklist

- [ ] DNS records resolve to the intended ingress IP with `TTL <= 300s` before cutover.
- [ ] Wildcard or SAN certificate in Vault (`CICD/domains/svc.plus`, keys `tls_fullchain_pem_b64` and `tls_key_pem_b64`) covers `*.svc.plus`.
- [ ] For `ai-desktop.svc.plus`, firewall/security group allows inbound UDP `XRD_UDP_PORT_MIN`–`XRD_UDP_PORT_MAX`, and `XRD_NAT1TO1_IP` matches the reachable public IPv4 address.
- [ ] Edge proxy preserves `Upgrade` / `Connection` headers for WebSockets (`/acp` on Bridge, `/ws` on MausBot) and disables response buffering for streaming/SSE.
- [ ] `ACP_ALLOWED_ORIGINS` includes `https://xworkmate.svc.plus` (and `https://console.svc.plus` if used by web console).

---

## 3. `accounts.svc.plus` SSO & Auth Integration Matrix

| Service | Human / Browser UI Auth | Programmatic / Agent / Plugin Auth | Accounts Upstream Endpoint | Unauthenticated Behavior |
| --- | --- | --- | --- | --- |
| `bridge.svc.plus` | Bearer token obtained via `GET /api/auth/xworkmate/profile/sync` | `Authorization: Bearer <token>` validated via `BRIDGE_ACCOUNTS_INTROSPECTION_URL` (prod) or `AI_WORKSPACE_AUTH_TOKEN` (dev fallback) | `https://accounts.svc.plus/api/internal/bridge/credentials/introspect` and `BRIDGE_ACCOUNTS_SESSION_API_URL=https://accounts.svc.plus` | `GET /healthz` (edge) & `GET /` (container) return `200`; `/acp`, `/acp/rpc`, `/api/ping`, `/api/v1/*` return `401` |
| `ai-desktop.svc.plus` | `xc_session` cookie (set by `accounts.svc.plus` SSO) or Bearer token on `POST /api/v1/session`, `DELETE /api/v1/session/{id}`, `/api/v1/turn/credentials`, `/api/v1/auth/*` | `Authorization: Bearer <token>` (static `XRD_TOKEN_FILE` or Accounts session token) on `/api/v1/desktop/*` and `/api/v1/devices/register`. **Cookie-only requests are rejected on agent APIs.** | `XRD_ACCOUNTS_URL=https://accounts.svc.plus` (`XRD_ALLOWED_EMAILS`, `XRD_ALLOWED_ROLES`) | `GET /healthz` and `GET /api/v1/openapi.json` return `200`; `/api/v1/desktop/*`, `/api/v1/devices/register`, `/api/v1/session` return `401` |
| `mausbot.svc.plus` | Edge `forward_auth` validates `xc_session` cookie or Bearer token against `accounts.svc.plus` | Edge `forward_auth` validates `Authorization: Bearer <token>` (Accounts session token or scoped token synced via `profile/sync`), strips spoofed headers, injects `X-Account-*` + internal proxy secret | `https://accounts.svc.plus/api/auth/xworkmate/profile/sync` (external) or `http://web-saas-accounts.web-saas-prod.svc.cluster.local:80/api/internal/bridge/credentials/introspect` (in-cluster) | `GET /healthz` returns `200`; all `/api/*`, `/ws`, `/` requests without valid session/token return `401` |

### Vault KV Paths (External Secrets Operator)

Follow the `prod-k3s-v6` Vault JWT auth convention (`https://vault.svc.plus`, `kv` v2):

- `kv/data/CICD/domains/svc.plus` -> `tls_fullchain_pem_b64`, `tls_key_pem_b64`
- `kv/data/prod/xworkmate/bridge` -> `BRIDGE_ACCOUNTS_SERVICE_TOKEN`, `INTERNAL_SERVICE_TOKEN`, `BRIDGE_QMD_INGEST_TOKEN`, `BRIDGE_QMD_MCP_TOKEN`
- `kv/data/prod/xworkmate/ai-desktop` -> `XRD_TOKEN`, `XRD_ICE_SERVERS`
- `kv/data/prod/xworkmate/mausbot` -> `MAUSBOT_INTERNAL_API_TOKEN`, `OPENAI_API_KEY` / provider key, `MAUSBOT_SESSION_SIGNING_SECRET`

---

## 4. Post-Deploy Verification Commands

Run these read-only verification commands after deploying or updating any service (never log real tokens in CI output):

### 4.1 `/healthz` Liveness Checks

```bash
curl -fsS https://bridge.svc.plus/healthz
curl -fsS https://ai-desktop.svc.plus/healthz
curl -fsS https://mausbot.svc.plus/healthz
```

Expected: HTTP `200` on all three endpoints with no sensitive config or secret fields in the body.

### 4.2 TLS Certificate & Protocol Verification

```bash
for host in bridge.svc.plus ai-desktop.svc.plus mausbot.svc.plus; do
  echo "=== $host ==="
  echo | openssl s_client -servername "$host" -connect "$host:443" 2>/dev/null \
    | openssl x509 -noout -subject -issuer -dates -ext subjectAltName
done
```

Expected: Valid unexpired leaf/wildcard certificate covering `*.svc.plus` or the exact hostname, TLS 1.2/1.3 handshake succeeds, verify return code `0`.

### 4.3 Unauthenticated Auth-Reject Tests (Must Fail Closed with `401`)

```bash
# 1. bridge.svc.plus: /acp/rpc and /api/ping must reject unauthenticated callers
curl -s -o /dev/null -w "bridge /acp/rpc -> %{http_code}\n" \
  -X POST https://bridge.svc.plus/acp/rpc \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":"probe","method":"ping"}'
curl -s -o /dev/null -w "bridge /api/ping -> %{http_code}\n" \
  https://bridge.svc.plus/api/ping
# Also verify disabled direct provider path never routes upstream
curl -s -o /dev/null -w "bridge /acp-server/test -> %{http_code}\n" \
  https://bridge.svc.plus/acp-server/test

# 2. ai-desktop.svc.plus: CUA desktop & device registration APIs must reject unauthenticated callers
curl -s -o /dev/null -w "ai-desktop /api/v1/desktop/info -> %{http_code}\n" \
  https://ai-desktop.svc.plus/api/v1/desktop/info
curl -s -o /dev/null -w "ai-desktop /api/v1/devices/register -> %{http_code}\n" \
  -X POST https://ai-desktop.svc.plus/api/v1/devices/register \
  -H "Content-Type: application/json" -d '{}'

# 3. mausbot.svc.plus: Bot discovery & WS endpoints must reject unauthenticated callers
curl -s -o /dev/null -w "mausbot /api/v1/team/state -> %{http_code}\n" \
  https://mausbot.svc.plus/api/v1/team/state
```

Expected:
- `bridge /acp/rpc` -> `401`
- `bridge /api/ping` -> `401`
- `bridge /acp-server/test` -> `401` or `404`/`410` (never `200`)
- `ai-desktop /api/v1/desktop/info` -> `401`
- `ai-desktop /api/v1/devices/register` -> `401`
- `mausbot /api/v1/team/state` -> `401`

### 4.4 Authenticated Smoke Checks (Using Ephemeral Shell Variables)

```bash
# Bridge authenticated ping (token obtained from accounts profile/sync)
curl -fsS -H "Authorization: Bearer ${BRIDGE_TEST_TOKEN}" https://bridge.svc.plus/api/ping

# AI Desktop authenticated info + cookie-only rejection check
curl -fsS -H "Authorization: Bearer ${XRD_TEST_TOKEN}" https://ai-desktop.svc.plus/api/v1/desktop/info
curl -s -o /dev/null -w "cookie-only desktop/info -> %{http_code}\n" \
  --cookie "xc_session=dummy" https://ai-desktop.svc.plus/api/v1/desktop/info  # Expect 401

# MausBot authenticated team discovery
curl -fsS -H "Authorization: Bearer ${MAUSBOT_TEST_TOKEN}" https://mausbot.svc.plus/api/v1/team/state
```
