# AI Context: Chain Map Index

> OpenClaw chains have been removed with no backward compatibility.

## Active Chains

1. **Chain 1 — Desktop Local DSH Loopback**:
   - `XWorkmateShellApp` → `DshRuntimeSupervisor` → local Node `dsh` host (`127.0.0.1:<port>` + per-launch `X-XWorkmate-Launch-Token`) → `ShellWebViewPage` + `dsh-distro/packages/`.
2. **Chain 2 — Mobile Xconnect-one & Orca-Style Takeover**:
   - `XWorkmateShellApp` (`isMobileMode`) → `MobileWorkspaceShell` + `MobileHostCatalogController` (`FlutterSecureStorage` per-host tokens) → strict `https://` / `wss://` over **Xconnect-one** → `xworkmate-bridge` (`/acp/rpc`) & DSH Mobile API (`/api/mobile/v1`, direct-only, third-party relay disabled).
3. **Chain 3 — Universal CLI PTY & Worktree Diff (Phase 2)**:
   - `/acp/rpc` (`pty.spawn`, `pty.input`, `pty.resize`, `pty.kill`, `pty.stream(afterSeq)`, `worktree.diff`, `worktree.annotate`) → `@ai-workspace-lab/dsh-pty-process-host` → detached process group + bounded ring buffer + isolated Git worktree.

See detailed maps under [docs/architecture/README.md](../architecture/README.md).
