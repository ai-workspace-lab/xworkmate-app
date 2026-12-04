# AI Context: Repository Summary

`xworkmate-app` is a cross-platform Flutter thin shell + DeepSeek Harness (`@deepseek-ai/dsh@0.2.x`) plugin distribution connected across devices via **Xconnect-one** and managed **`xworkmate-bridge`** (`/acp/rpc`).

- **Desktop**: Flutter shell supervises a bundled local Node DSH runtime and renders the DSH Web UI with `dsh-distro/packages/` plugins.
- **Mobile**: Flutter shell hosts `MobileWorkspaceShell` (Orca-inspired Host Hub, `Needs You` inbox, `Chat ↔ Terminal` canvas, Right-Drawer Diff review, and on-demand full DSH WebView) over strict `https://` / `wss://` **Xconnect-one** overlay endpoints with `readonly | approve | full` device permission tiers.
- **Decommissioned**: OpenClaw (`openclaw.svc.plus`, `openclaw-multi-session-plugins`, `~/.openclaw/`) has been removed with no backward compatibility.
