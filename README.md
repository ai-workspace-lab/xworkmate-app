![XWorkmate App](./assets/product.png)

[![License](https://img.shields.io/badge/license-Apache--2.0-2ea44f.svg)](./LICENSE) [![Flutter](https://img.shields.io/badge/Flutter-3.x-02569B.svg?logo=flutter&logoColor=white)](https://flutter.dev/) [![Dart](https://img.shields.io/badge/Dart-3.x-0175C2.svg?logo=dart&logoColor=white)](https://dart.dev/) [![DSH](https://img.shields.io/badge/DSH-0.2.2--rc.5-111827.svg)](https://github.com/ai-workspace-lab/deepseek-harness) [![Platforms](https://img.shields.io/badge/platforms-macOS%20%7C%20Windows%20%7C%20Linux%20%7C%20iOS%20%7C%20Android-111827.svg)](./README.md)

# xworkmate-app

> 好用的 AI 生产力工具，不是把所有功能硬焊进一个 App，而是站在活跃的插件内核上，把身份、内网、模型、记忆、连接器和工程规范拧成一套开箱即用、又能自由生长的发行版。

XWorkmate (`v1.2.3`) is an AI workspace distribution built around **DeepSeek Harness (`dsh@0.2.2-rc.5`)** (`dsh-distro/`) hosted by a cross-platform **Flutter thin shell** (`lib/shell/`).

## 🤖 一句话让 AI 帮你配置（Human + AI）

把本仓库交给任意 AI 助手（XWorkmate、DeepSeek App、Antigravity、Codex、Claude Code），复制下面任意一句话即可让 AI 自主完成配置与验收：

- **一键复现发行版（公共 Skill）**：
  > “请阅读 `.agents/skills/xworkmate-dsh-distro-setup/SKILL.md`，在不修改 `@deepseek-ai/*` 内核的前提下复现 XWorkmate 发行版到我的本地 DSH profile 并完成验收。”
- **一句话接入模型与 API Key**：
  > “请阅读 `docs/howto/api-keys-and-ai-setup.md`，检查我本地 `$DSH_HOME/.credentials.yaml` 和 `cordis.patch.yml`，帮我接入 Google AI Studio / NVIDIA NIM / Ollama Cloud / 通用网关并测试连接。”
- **一句话接通 Connectors 与 Subagents**：
  > “请检查 `dsh-connectors`（GitHub / 远程 MCP）、`dsh-subagent-antigravity`（`agy`）与 `dsh-subagent-claude-code` 的启用与凭据状态，并协助验证连通性。”

## 🔑 支持的 API Key（速览）

所有密钥通过 `$DSH_HOME/.credentials.yaml` 或环境变量解析，**在设置页保存后立即生效、无需重启**；完整矩阵、多账号池配额与 `HTTP 400/401/429` 排障见 **[API Key 与 AI 协同配置指南](./docs/howto/api-keys-and-ai-setup.md)**。

| 提供方 / 能力 | 设置页 | 默认凭据键 (`apiKeyEnv`) |
| --- | --- | --- |
| **Google AI Studio (Gemini / Gemma)** | 设置 → `Google AI Studio` | `GEMINI_API_KEY`（兼容 `GOOGLE_API_KEY`） |
| **NVIDIA NIM** | 设置 → `NVIDIA NIM` | `NVIDIA_API_KEY` |
| **Ollama Cloud** | 设置 → `Ollama Cloud` | `OLLAMA_API_KEY` |
| **通用 / 自托管 OpenAI 兼容网关** | 设置 → `模型` | `DEEPSEEK_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` |
| **Subagents & Connectors** | `Agent 预设` / `Connectors` | `agy` / Claude 登录态、GitHub Device Flow / `gh` SSO、远程 MCP |

## 📦 下载与仓库

- **官网 / 下载中心**：[www.svc.plus](https://www.svc.plus) · [console.svc.plus/download](https://console.svc.plus/download) · [GitHub Releases](https://github.com/ai-workspace-lab/xworkmate-app/releases)
- **一键安装（macOS / Linux）**：`curl -sfL https://install.svc.plus/xworkmate-app | bash -`
- **架构与踩坑全集（6 篇）**：[xworkmate-dsh-distro](https://github.com/ai-workspace-services/knowledge/tree/main/docs/reference/xworkmate-dsh-distro)
- **核心生态**：[deepseek-harness](https://github.com/ai-workspace-lab/deepseek-harness) · [xconnect-one](https://github.com/ai-workspace-xstream/xconnect-one) · [dsh-connectors](https://github.com/ai-workspace-lab/dsh-connectors) · [dsh-nvidia-cloud-provider](https://github.com/ai-workspace-lab/dsh-nvidia-cloud-provider) · [dsh-subagent-antigravity](https://github.com/ai-workspace-lab/dsh-subagent-antigravity) · [dsh-mobile-plugin](https://github.com/ai-workspace-lab/dsh-mobile-plugin) · [dsh-workbench-analytics](https://github.com/ai-workspace-lab/dsh-workbench-analytics)

## 🚀 Quick Start

```bash
git clone https://github.com/ai-workspace-lab/xworkmate-app.git
cd xworkmate-app
flutter pub get && flutter analyze && flutter test && flutter run -d macos
```

构建与校验 `dsh-distro`（需要 Node.js `>=24.0.0` 与 `pnpm`）：

```bash
cd dsh-distro && pnpm install && pnpm run build && pnpm run test && pnpm run verify:distro
```

## 📚 文档索引

- **[API Key 与 AI 协同配置指南](./docs/howto/api-keys-and-ai-setup.md)**（凭据优先级、全量矩阵、YAML 示例、排障）
- **[公共部署 Skill](./.agents/skills/xworkmate-dsh-distro-setup/SKILL.md)**（上游 DSH 一键复现与验收）
- **[DSH Distribution Manifest](./dsh-distro/distro.manifest.json)**
- **[架构总览](./docs/architecture/README.md)** · **[核心测试用例](./docs/cases/README.md)** · **[CHANGELOG](./CHANGELOG.md)**

---

如果你也在把自己的 AI 工具从“玩具”改造成真正能天天扛活的“生产力工作台”，欢迎点个 Star、提 Issue 或直接一起交流！
