# Chain Map: Artifact Lifecycle (Prepare → Execute → Collect/Diff → Export → Download → Sync)

Repo chain: `DSH Host` (`dsh-distro` + `dsh-pty-process-host`) ↔ `xworkmate-bridge` ↔ `xworkmate-app`

> OpenClaw (`openclaw.svc.plus`, `~/.openclaw/media/`, `openclaw-multi-session-plugins`) has been removed with no backward compatibility. See [mobile-xconnect-pty-architecture-adr.md](./mobile-xconnect-pty-architecture-adr.md).

## 1. Lifecycle States

```text
[prepare] → [execute] → [collect / diff] → [export] → [download] → [sync]

  prepare:  create isolated worktree / task scope tasks/<safeSessionKey>/<safeRunId>/
  execute:  DSH tools, AgentTeams, or dsh-pty-process-host CLI agents run inside scope
  collect:  gather worktree diffs (code.diff), test logs (tests.log), and generated files
  export:   validate paths within scopeRoot (isWithinRoot), build manifest & signed ref
  download: authenticated Bridge / DSH HTTPS endpoint over Xconnect-one or loopback
  sync:     render in Desktop DSH WebView or Mobile Right-Drawer Diff / Attachment preview
```

## 2. Terminal & Attachment Rules

- Terminal snapshots (`completed`, `failed`, `cancelled`) end execution immediately; artifact sync state never keeps a finished run stuck in `running`.
- Interactive code reviews during a live PTY session read live diffs via `worktree.diff` and inject line-level notes via `worktree.annotate`.
- Any persisted deliverable exported from `dsh-pty-process-host` or DSH plugins (`code.diff`, `tests.log`, reports, generated images) MUST be placed inside the task-scoped directory `tasks/<safeSessionKey>/<safeRunId>/` with `isWithinRoot(workspaceRoot, scopeRoot)` verification.
- File and image uploads from Desktop or Mobile MUST be strictly user-initiated (`docs/security/secure-development-rules.md` Section 4); never scan or upload workspace files implicitly.
