# AI Context: Refactor Notes

- Enforce **no-`part`** closure-owned Dart organization (`docs/architecture/refactor-style-no-part-adr.md`).
- Keep upstream `@deepseek-ai/dsh*` packages untouched; implement custom UI/runtime behavior in `dsh-distro/packages/` and `lib/mobile/` / `lib/shell/`.
- OpenClaw (`openclaw.svc.plus`, `openclaw-multi-session-plugins`) is removed; do not reintroduce OpenClaw adapters, legacy session keys, or fallback routes.
- All mobile remote connections must use strict `https://` / `wss://` over Xconnect-one with per-host credentials stored strictly in `FlutterSecureStorage`.
