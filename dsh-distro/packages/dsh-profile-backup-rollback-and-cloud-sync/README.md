# @ai-workspace-lab/dsh-profile-backup-rollback-and-cloud-sync

XWorkmate DSH plugin for profile snapshot backup, plugin list/version import-export, state rollback, and multi-account cloud sync.

## Features

- **Zero-Secret Gate (`v1`)**: Strictly strips/redacts `apiKey`, `token`, `secret`, `password`, `authorization`, `cookie`, `privateKey`, and high-entropy secret patterns (`sk-`, `AIza`, `ghp_`, `xoxb-`, `Bearer `). Never captures `.credentials.yaml`, `sessions/`, cookies, or `node_modules/`.
- **Local Snapshots & LKG Retention**: Manages `$DSH_HOME/snapshots/` (`index.json` + per-snapshot `manifest.json` and tracked profile files) with deterministic SHA-256 checksums, Last Known Good (`lkg`) pinning, and rolling auto-snapshot retention (`maxAutoSnapshots`, default `10`).
- **Offline `.xworkmate-snapshot.zip` Export/Import**: Zero-dependency pure-Node (`node:zlib`) ZIP writer and reader with CRC32 and SHA-256 integrity verification.
- **5-Category Dry-Run Diff (`merge` & `mirror`)**: Previews `added`, `upgraded`, `downgraded`, `removed`, and `skippedIncompatible` (OS-filtered) plugins before changing the live profile.
- **Staging Dependency Validation**: Verifies npm registry and GitHub reachability for non-builtin plugins to reject 404 ghost dependencies before modifying the live profile.
- **Atomic Rollback**: Automatically creates a `pre-import` or `pre-rollback` safety snapshot before applying changes or restoring a prior snapshot.
- **Global & CN Cloud-Sync Contracts**: Ready for Phase 2–4 providers (`apple`, `google`, `microsoft`, `svcplus`).

## Configuration (`cordis.patch.yml`)

```yaml
- insert:
    - id: profile-backup-sync
      name: "@ai-workspace-lab/dsh-profile-backup-rollback-and-cloud-sync"
      config:
        edition: "global"
        maxAutoSnapshots: 10
```

## Host API Routes

All routes under `/api/profile-backup/v1/` enforce loopback/`verifyDesktop` host verification, request body size caps, and redacted error responses:

- `GET /api/profile-backup/v1/status`
- `GET /api/profile-backup/v1/snapshots`
- `POST /api/profile-backup/v1/snapshots`
- `POST /api/profile-backup/v1/snapshots/rollback`
- `GET /api/profile-backup/v1/export/json`
- `GET /api/profile-backup/v1/export/zip`
- `POST /api/profile-backup/v1/import/preview`
- `POST /api/profile-backup/v1/import/apply`

## Development

```bash
pnpm install
pnpm run typecheck
pnpm run build
pnpm test
```

## License

MIT
