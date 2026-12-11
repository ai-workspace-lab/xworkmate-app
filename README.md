![XWorkmate App promotional poster](./assets/product.png)

[![License](https://img.shields.io/badge/license-Apache--2.0-2ea44f.svg)](./LICENSE) [![Flutter](https://img.shields.io/badge/Flutter-3.x-02569B.svg?logo=flutter&logoColor=white)](https://flutter.dev/) [![Dart](https://img.shields.io/badge/Dart-3.x-0175C2.svg?logo=dart&logoColor=white)](https://dart.dev/) [![DSH](https://img.shields.io/badge/DSH-0.2.2--rc.5-111827.svg)](https://github.com/ai-workspace-lab/deepseek-harness) [![Platforms](https://img.shields.io/badge/platforms-macOS%20%7C%20Windows%20%7C%20Linux%20%7C%20iOS%20%7C%20Android-111827.svg)](./README.md)

# xworkmate-app

> 好用的 AI 生产力工具，不是把所有功能硬焊进一个 App，而是站在活跃的插件内核上，把身份、内网、模型、记忆、连接器和工程规范拧成一套开箱即用、又能自由生长的发行版。

XWorkmate (`v1.2.0`) is an AI workspace distribution built around the **DeepSeek Harness (`dsh@0.2.2-rc.5`) Distribution** (`dsh-distro/`) hosted by a cross-platform **Flutter thin shell** (`lib/shell/`).

---

## 🤖 一句话让 AI 帮你配置与部署（Human + AI 协作入口）

把这个仓库或任意子目录交给你的 AI 助手（XWorkmate、DeepSeek App、Antigravity、Codex、Claude Code），直接复制下面任意一句话即可让 AI 自主查明环境、检查配置文件并带你完成接入或复现。

### 给人类：直接复制给 AI 的一句话指令

- **一键复现 XWorkmate 发行版（公共 Skill）**：
  > “请阅读本仓库的 `.agents/skills/xworkmate-dsh-distro-setup/SKILL.md`，在不修改 `@deepseek-ai/*` 内核的前提下，将 XWorkmate 发行版的全部插件、`compatibility.json` 与 `cordis.patch.yml` 复现到我的本地 DSH profile，并逐项完成验收。”
- **一句话配置模型提供方与 API Key**：
  > “请结合 `README.md` 与 `dsh-distro/profile/cordis.patch.yml`，检查我本地 `$DSH_HOME/.credentials.yaml` 和 profile 配置，帮我接入 Google AI Studio / NVIDIA NIM / Ollama Cloud（或通用 OpenAI 兼容网关）；不要把真实密钥写进 git 跟踪文件，配置后带我完成连接测试。”
- **一句话接通 Connectors 与 Subagents**：
  > “请帮我检查 `dsh-connectors`（GitHub Device Flow / `gh auth token` / 自定义远程 MCP）、`dsh-subagent-antigravity`（`agy`）和 `dsh-subagent-claude-code` 的启用与凭据状态，并协助完成连通性验证。”
- **一句话本地构建与发行版校验**：
  > “请检查本机 Flutter 与 Node.js (`>=24.0.0`) 环境，在 `dsh-distro/` 执行构建与 `pnpm run verify:distro`，并启动 XWorkmate 桌面端做基础运行检查。”

### 给 AI Agent 的权威上下文契约（Machine-Readable Quick Map）

| 维度 | 真相源路径 / 规则 | 说明 |
| --- | --- | --- |
| 发行版清单 | [`dsh-distro/distro.manifest.json`](./dsh-distro/distro.manifest.json) | 内核版本（`dsh@0.2.2-rc.5`）、远程服务地址、内置/发行版插件列表 |
| Profile 插件与补丁 | [`dsh-distro/profile/package.json`](./dsh-distro/profile/package.json)、[`dsh-distro/profile/cordis.patch.yml`](./dsh-distro/profile/cordis.patch.yml) | 默认启用的 Bundle 列表与顶层叠加补丁 |
| 公共部署 Skill | [`.agents/skills/xworkmate-dsh-distro-setup/SKILL.md`](./.agents/skills/xworkmate-dsh-distro-setup/SKILL.md) | 复现全部插件、兼容性白名单、`cordis.patch.yml` 与 5 项全链路验收标准 |
| 运行时主目录 `$DSH_HOME` | XWorkmate 桌面端：系统 Application Support 下的 `dsh-home`（macOS 为 `~/Library/Application Support/plus.svc.xworkmate/dsh-home`）<br/>上游 DSH CLI / Desktop：`$DSH_HOME` 或 `~/.dsh` | 运行时 `.credentials.yaml`、会话日志与本地 profile 存放位置 |
| 凭据真源与安全红线 | `$DSH_HOME/.credentials.yaml` > 启动环境变量 > 项目 `.env` > `$DSH_HOME/.env` | **严禁**将真实密钥写入 `cordis.patch.yml`、代码、日志或截图；AI 应引导用户在设置 UI 保存，或仅使用 `apiKeyEnv` 引用写入本地凭据存储 |

---

## 🔑 支持的 API Key 与模型接入指南

### 1. 凭据解析优先级与免重启热生效

XWorkmate 依托 DSH 内置的 `@deepseek-ai/dsh-credentials-local` 管理密钥。**每次发起请求时动态解析凭据，在设置页点击「保存密钥」或更新本地凭据文件后立即生效，无需重启应用**：

1. **`$DSH_HOME/.credentials.yaml`**（最高优先级）：在客户端设置 UI 中点击「保存密钥」会直接写入此文件（仅当前 OS 用户可读）。
2. **启动进程环境变量**：如 `GEMINI_API_KEY=... dsh`。
3. **当前工作目录 `.env`**：`<cwd>/.env`。
4. **`$DSH_HOME/.env`**（最低优先级）。

本地 `$DSH_HOME/.credentials.yaml` 的标准结构示例（仅作字段名参考，切勿把真实文件提交到仓库）：

```yaml
version: 1

refs:
  GEMINI_API_KEY: AIza...
  NVIDIA_API_KEY: nvapi-...
  OLLAMA_API_KEY: sk-...
  DEEPSEEK_API_KEY: sk-...
  OPENAI_API_KEY: sk-...
  ANTHROPIC_API_KEY: sk-ant-...
```

### 2. 全量支持矩阵（模型提供方 / 子智能体 / 连接器 / 托管网桥）

| 能力类别 | 入口 / 插件 | 设置页路径 | 默认凭据键 (`apiKeyEnv`) | 密钥获取与格式 | 默认端点 & 核心能力 |
| --- | --- | --- | --- | --- | --- |
| **Google AI Studio** | [`@ai-workspace-lab/dsh-aistudio-cloud-provider`](./dsh-distro/packages/dsh-aistudio-cloud-provider/README.md) | 设置 → `Google AI Studio` | `GEMINI_API_KEY`（兼容 `GOOGLE_API_KEY`） | [aistudio.google.com/apikey](https://aistudio.google.com/apikey)<br/>前缀 `AIza...` / `AQ....` | `https://generativelanguage.googleapis.com/v1beta/openai`；官方 OpenAI 兼容 API、Gemini / Gemma 自动发现、多账号池与 RPM/RPD/TPM/月预算限额 |
| **NVIDIA NIM** | [`@ai-workspace-lab/dsh-nvidia-cloud-provider`](./dsh-distro/packages/dsh-nvidia-cloud-provider/README.md) | 设置 → `NVIDIA NIM` | `NVIDIA_API_KEY` | [build.nvidia.com](https://build.nvidia.com)<br/>前缀 `nvapi-...` | `https://integrate.api.nvidia.com/v1`；自动模型发现、工具调用与思考流、多账号轮换与 429 自动冷却 |
| **Ollama Cloud** | `@goodandready/dsh-ollama-cloud-provider` | 设置 → `Ollama Cloud` | `OLLAMA_API_KEY` | [ollama.com/settings/keys](https://ollama.com/settings/keys) | `https://ollama.com`；Native `/api/chat` 与 OpenAI 兼容双传输、余额/用量统计、多账号粘性会话与 `/ollama` 快捷指令 |
| **通用多模型 / 自托管网关** | `@deepseek-ai/dsh-llm-pi-ai`（DSH 内置） | 设置 → `模型` | `DEEPSEEK_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` 或自定义 `*API_KEY` | 对应官方控制台或自托管网关签发 | 支持官方厂商目录与任意 OpenAI 兼容网关（`openai-completions`） |
| **子智能体（Subagents）** | [`@ai-workspace-lab/dsh-subagent-antigravity`](./dsh-distro/packages/dsh-subagent-antigravity/README.md) / `@deepseek-ai/dsh-subagent-claude-code` | Agent 预设 / 对话调用 | `GEMINI_API_KEY`（`agy`）/ `ANTHROPIC_API_KEY`（Claude） | 宿主机完成 `agy` 或 Claude CLI 登录，或在子智能体配置注入 `env` | 分别以无头单次子智能体驱动 Google Antigravity (`agy`) 与 Claude Code |
| **连接器与远程 MCP** | [`@ai-workspace-lab/dsh-connectors`](./dsh-distro/packages/dsh-connectors/README.md) | 设置 → `Connectors` | 加密存于 DSH Credential Store（`connectors/<id>`） | GitHub Device Flow / `gh auth token` 本地 SSO / PAT；自定义 MCP Bearer / OAuth / Header | 支持 GitHub 内置 MCP 工具与任意 Streamable HTTP / SSE 远程 MCP；支持 `/connectors` 与 `/connector test <id>` |
| **XWorkmate 账号与托管网桥** | `@ai-workspace-lab/dsh-xworkmate-account` + `@ai-workspace-lab/dsh-bridge-connector` | 账号登录 / 网桥状态 | `accounts.svc.plus` 登录态 + `BRIDGE_AUTH_TOKEN` | [accounts.svc.plus](https://accounts.svc.plus) | 统一路由至 `https://bridge.svc.plus/acp/rpc`；未登录或缺失 `BRIDGE_AUTH_TOKEN` 视为断开，不做静默回退 |

### 3. 两种配置路径

#### 路径 A：UI 一分钟完成（推荐人类用户）

1. 打开 XWorkmate **设置**，在左侧栏选择对应提供方（例如 **Google AI Studio**、**NVIDIA NIM** 或 **Ollama Cloud**）。
2. 在 API 密钥输入框粘贴官方密钥，点击 **保存密钥**（写入本地 `$DSH_HOME/.credentials.yaml`，不经由仓库配置文件）。
3. 在下方模型下拉框选择一个常用模型，点击 **测试连接** 确认服务状态变为可用。
4. 回到对话输入框的模型选择器，切换到已配置的提供方与模型即可使用。

#### 路径 B：声明式 `cordis.patch.yml`（推荐交给 AI 批量配置多账号池、配额与自托管网关）

在 profile 的 `cordis.patch.yml` 中始终使用 **`apiKeyEnv` 引用凭据名**（不要把真实密钥硬编码到 YAML）：

```yaml
# 1. Google AI Studio（支持多账号与 RPM/RPD/TPM/月预算限额）
- id: llm-google-aistudio
  name: "@ai-workspace-lab/dsh-aistudio-cloud-provider"
  config:
    apiKeyEnv: GEMINI_API_KEY
    defaultAccountTier: free
    defaultAccountQuota:
      rpm: 15
      rpd: 250
      tpm: 250000
    accounts:
      - label: tier1-backup
        apiKeyEnv: GEMINI_API_KEY_2
        enabled: true
        tier: tier1
        priority: 1

# 2. NVIDIA NIM
- id: llm-nvidia-nim
  name: "@ai-workspace-lab/dsh-nvidia-cloud-provider"
  config:
    apiKeyEnv: NVIDIA_API_KEY

# 3. Ollama Cloud
- id: llm-ollama-cloud
  name: "@goodandready/dsh-ollama-cloud-provider"
  config:
    apiKeyEnv: OLLAMA_API_KEY
    transport: native # native | openai-chat

# 4. 通用 OpenAI 兼容 / 自托管网关（DSH 内置 llm-pi-ai）
- id: llm-pi-ai
  name: "@deepseek-ai/dsh-llm-pi-ai"
  config:
    providers:
      custom-gateway:
        displayName: Custom OpenAI Gateway
        apiKeyEnv: CUSTOM_GATEWAY_API_KEY
        api: openai-completions
        baseURL: https://gateway.example.com/v1
        models:
          - id: deepseek-chat
            name: DeepSeek Chat
            contextWindow: 131072
```

### 4. 连接测试排障速查（HTTP 400 / 401 / 429）

- **测试连接返回 `HTTP 400`（如 Google AI Studio `不可访问 · HTTP 400`）**：
  1. 先确认已点击 **保存密钥** 且密钥来自 [aistudio.google.com/apikey](https://aistudio.google.com/apikey)（`AIza...` 或 `AQ....`）；
  2. 检查当前网络出口地区（Google AI Studio 在受限地区会直接返回 `HTTP 400: User location is not supported`）；
  3. 先切换通用模型（如 `gemini-2.5-flash`）做基础连通性探活，再验证预览版或 Gemma 模型（如 `gemma-4-26b-a4b-it`）是否受账号层级或特定请求参数限制。
- **`HTTP 401 / 403`**：密钥无效、已吊销或无权访问目标端点；在设置页重新保存新密钥即可热生效，多账号池可通过设置页「重置冷却」恢复状态。
- **`HTTP 429`**：触发官方 RPM/TPM/RPD 限流；等待冷却或配置多个 `accounts`（绑定不同 `apiKeyEnv`）实现自动轮换。
- **托管网桥不可用**：检查是否已完成 `accounts.svc.plus` 登录并同步有效的 `BRIDGE_AUTH_TOKEN`。

---

## 📦 项目主仓库与下载地址

- XWorkmate 主仓库：https://github.com/ai-workspace-lab/xworkmate-app
- DSH 发行版重构分支：https://github.com/ai-workspace-lab/xworkmate-app/tree/feat/dsh-distro-fusion
- GitHub Releases 下载页：https://github.com/ai-workspace-lab/xworkmate-app/releases
- 官方下载中心：https://console.svc.plus/download
- 官网入口：https://www.svc.plus

## 🧩 核心内核与生态插件仓库

- DeepSeek Harness 内核镜像（0.2.2-rc.5）：https://github.com/ai-workspace-lab/deepseek-harness
- Google AI Studio 云模型内置插件：[`dsh-aistudio-cloud-provider`](./dsh-distro/packages/dsh-aistudio-cloud-provider/README.md)
- NVIDIA NIM 云模型插件：https://github.com/ai-workspace-lab/dsh-nvidia-cloud-provider
- Ollama Cloud 模型插件：https://github.com/ai-workspace-lab/dsh-ollama-cloud-provider
- 远端 MCP & Cloud/DevOps 连接器：https://github.com/ai-workspace-lab/dsh-connectors
- Antigravity ACP 子代理插件：https://github.com/ai-workspace-lab/dsh-subagent-antigravity
- 内置零信任远程互联 · XConnect-One：https://github.com/ai-workspace-xstream/xconnect-one
- 移动端控制面与 XConnect Gateway 插件：https://github.com/ai-workspace-lab/dsh-mobile-plugin
- 独立可选插件 · 工作台数据统计看板：https://github.com/ai-workspace-lab/dsh-workbench-analytics
- 更多镜像插件组织主页：https://github.com/ai-workspace-lab

## 📚 完整架构与踩坑参考文档（6 篇）

- XWorkmate DSH 发行版工程参考全集：https://github.com/ai-workspace-services/knowledge/tree/main/docs/reference/xworkmate-dsh-distro

## 🤖 在上游 DeepSeek App 中复现（公共 Skill）

如需在不修改 `@deepseek-ai/*` 内核的前提下，将 XWorkmate 发行版（`v1.2.0`）的插件组合、`compatibility.json` 与 `cordis.patch.yml` 定制一键复现到上游 DeepSeek Harness（DSH）profile，可直接调用本仓库公共 Skill（或使用上方「一句话让 AI 帮你配置与部署」中的指令）：

- **Skill 文件**：[`xworkmate-dsh-distro-setup`](./.agents/skills/xworkmate-dsh-distro-setup/SKILL.md)
- **适用客户端**：DeepSeek App（DSH）、Antigravity App、Codex App、Claude Code（克隆仓库后自动发现 `.agents/skills/xworkmate-dsh-distro-setup/SKILL.md`，或直接复制其正文内容执行全链路安装与验收）。

## Architecture

XWorkmate separates the native desktop/mobile container from the AI workspace runtime:

**Flutter Thin Shell (`lib/shell/`) → DSH Runtime Supervisor (`dsh_runtime_supervisor.dart`) → XWorkmate DSH Distribution (`dsh-distro/`, `dsh@0.2.2-rc.5` + Cordis `~4.1.0`) → Built-in & Optional Ecosystem Plugins**

- **Flutter Thin Shell (`lib/main.dart`, `lib/shell/`)**:
  - `XWorkmateShellApp` (`shell_app.dart`) and `shell_webview_page.dart` host the web workspace UI inside a native shell with `native_bridge.dart` and enterprise HTTP overrides (`lib/runtime/enterprise_http_overrides.dart`).
  - `dsh_runtime_supervisor.dart` supervises the local Node.js (`>=24.0.0`) DSH runtime lifecycle, profile bootstrapping, and health/port coordination while preserving user-installed plugins.
- **XWorkmate DSH Distribution (`dsh-distro/`)**:
  - Manifest-driven distribution defined in [`dsh-distro/distro.manifest.json`](./dsh-distro/distro.manifest.json) on top of DeepSeek Harness (`dsh@0.2.2-rc.5`).
  - **Distro Layer (`distroPlugins`)**: `@ai-workspace-lab/dsh-xworkmate-account` (unified account/auth via `accounts.svc.plus`), `@ai-workspace-lab/dsh-bridge-connector` (`bridge.svc.plus`), and `@ai-workspace-lab/xworkmate-ui` (brand, layout, and home inspiration carousel).
  - **Built-in & Bundle Ecosystem (`defaultPlugins`)**: `dsh-xconnect-one` (zero-trust networking), `dsh-mobile-plugin` (Mobile API + XConnect Gateway adapter), `dsh-connectors` (remote MCP & Cloud/DevOps connectors), `dsh-aistudio-cloud-provider` (Google AI Studio / Gemini), `dsh-nvidia-cloud-provider`, `dsh-ollama-cloud-provider`, `dsh-subagent-antigravity`, `dsh-subagent-claude-code`, `dsh-browser-use-bundle`, `dsh-cua-bundle`, `dsh-client-ui-task-board`, `dsh-agent-teams`, `ds-harness-remote`, `dsh-better-sidebar`, `dsh-chat-import`, `dsh-deja`, and `dsh-market`.

See [docs/architecture/](./docs/architecture/) for additional architecture and protocol documentation.

## Development TL;DR

- `main` is the time axis.
- `tag` marks a release snapshot.
- `release/*` is the LTS maintenance line.
- Short-lived branches only: `feature/*`, `bugfix/*`, `hotfix/*`, `backport/*`, `cherry-pick/*`.
- `feature/*` and `bugfix/*` land in `main`.
- `hotfix/*` lands in `release/*`.
- `backport/*` goes from `main` to `release/*`.
- `cherry-pick/*` goes from `release/*` to `main`.
- Secret leaks: revoke first, then rewrite history.

## Quick Start

```bash
git clone https://github.com/ai-workspace-lab/xworkmate-app.git
cd xworkmate-app
flutter pub get
flutter analyze
flutter test
flutter run -d macos
```

To build and verify the `dsh-distro` workspace (requires Node.js `>=24.0.0` and `pnpm`):

```bash
cd dsh-distro
pnpm install
pnpm run build
pnpm run typecheck
pnpm run test
pnpm run verify:distro
```

## macOS (Xcode)

```bash
open macos/Runner.xcworkspace
# or
make open-macos-xcode
```

In Xcode:
- Select the shared `Runner` scheme
- Select `My Mac` as the destination
- Configure signing only on the `Runner` target
- Leave CocoaPods plugin targets under `Pods` alone

For release builds:

```bash
flutter build macos
make build-macos
```

For a one-line install from the latest GitHub release:

```bash
curl -sfL https://install.svc.plus/xworkmate-app | bash -
```

## Downloads

| Platform | Download |
| --- | --- |
| macOS | [Latest Release](https://github.com/ai-workspace-lab/xworkmate-app/releases/latest) |
| Windows | [Latest Release](https://github.com/ai-workspace-lab/xworkmate-app/releases/latest) |
| Linux | [Latest Release](https://github.com/ai-workspace-lab/xworkmate-app/releases/latest) |
| iOS | [Latest Release](https://github.com/ai-workspace-lab/xworkmate-app/releases/latest) |
| Android | [Latest Release](https://github.com/ai-workspace-lab/xworkmate-app/releases/latest) |
| Official Download Center | [console.svc.plus/download](https://console.svc.plus/download) |

## Local Verification & Platform Notes

For local verification, use the repository Flutter toolchain:

```sh
flutter pub get
flutter analyze
flutter test
flutter build macos --debug
flutter build apk --debug
flutter build ios --debug --no-codesign
flutter build ios --simulator --debug
python3 test/scripts/android_release_signing_test.py
```

The iOS project includes a CocoaPods fallback for plugins that do not yet use Swift Package Manager. Its deployment target stays 15.5. Release APK/AAB builds require a complete upload-keystore contract; the release script and Gradle reject missing signing rather than emitting a debug-signed release. Use a debug APK for local checks. Apple signing, Play signing, privacy/review submissions and deployed worker/model integration are separate acceptance gates. This local implementation is not evidence of App Store or Google Play approval.

## Learn More

- [DSH Distribution Manifest](./dsh-distro/distro.manifest.json)
- [XWorkmate DSH Distro Setup Skill](./.agents/skills/xworkmate-dsh-distro-setup/SKILL.md)
- [Google AI Studio Provider README](./dsh-distro/packages/dsh-aistudio-cloud-provider/README.md)
- [NVIDIA NIM Provider README](./dsh-distro/packages/dsh-nvidia-cloud-provider/README.md)
- [Connectors Plugin README](./dsh-distro/packages/dsh-connectors/README.md)
- [Antigravity Subagent README](./dsh-distro/packages/dsh-subagent-antigravity/README.md)
- [Architecture Overview](./docs/architecture/README.md)
- [Core Integration Test Cases](./docs/cases/README.md)
- [Cross-Repo Task State Workflow](./docs/architecture/cross-repo-task-state-workflow.md)
- [CHANGELOG](./CHANGELOG.md)

---

如果你也在把自己的 AI 工具从“玩具”改造成真正能天天扛活的“生产力工作台”，欢迎点个 Star、提 Issue 或直接一起交流！
