# AGENTS.md

This file contains rules and facts specific to the `dsh-aistudio-cloud-provider` plugin.

## Product / Purpose

- **Project**: `dsh-aistudio-cloud-provider`
- **Package**: `@ai-workspace-lab/dsh-aistudio-cloud-provider`
- **Repository**: `https://github.com/ai-workspace-lab/dsh-aistudio-cloud-provider`
- **Purpose**: Compliant LLM provider plugin for DeepSeek Harness integrating Google AI Studio (`aistudio.google.com` / `generativelanguage.googleapis.com/v1beta/openai`) with multi-account matrix pooling, per-account quota enforcement (`RPM`, `RPD`, `TPM`, `TPD`, `monthlyUsd`), cooldowns, dynamic model catalog discovery, and request analytics.
- **Target Users**: DeepSeek Harness users (Web and Desktop).
- **Status**: active

## Package Policy (DSH Plugin)
- Public plugin under `@ai-workspace-lab/dsh-aistudio-cloud-provider` with strict namespace isolation (`/dsh-aistudio/*`, `llm-google-aistudio`, `google-aistudio`, `storages/dsh-aistudio`) to coexist cleanly alongside `@ai-workspace-lab/dsh-nvidia-cloud-provider` and `@goodandready/dsh-ollama-cloud-provider`.
- Host packages `@deepseek-ai/*` are declared strictly in `peerDependencies`.
- Release `.tgz` artifacts are never committed or left in source root — only generated in `dist/` or `/tmp`.

## Codebase Rules
- No empty `.catch(() => {})`: use `bestEffortFailed(label, err)` with logging.
- Server library is built with `unbundle: true` to preserve domain modularity.
- Write routes require same-origin verification and loopback socket checks.
