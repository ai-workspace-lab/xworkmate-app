![XWorkmate App promotional poster](./assets/product.png)

[![License](https://img.shields.io/badge/license-Apache--2.0-2ea44f.svg)](./LICENSE) [![Flutter](https://img.shields.io/badge/Flutter-3.x-02569B.svg?logo=flutter&logoColor=white)](https://flutter.dev/) [![Dart](https://img.shields.io/badge/Dart-3.x-0175C2.svg?logo=dart&logoColor=white)](https://dart.dev/) [![DSH](https://img.shields.io/badge/DSH-0.2.2--rc.5-111827.svg)](https://github.com/ai-workspace-lab/deepseek-harness) [![Platforms](https://img.shields.io/badge/platforms-macOS%20%7C%20Windows%20%7C%20Linux%20%7C%20iOS-111827.svg)](./README.md)

# xworkmate-app

> 好用的 AI 生产力工具，不是把所有功能硬焊进一个 App，而是站在活跃的插件内核上，把身份、内网、模型、记忆、连接器和工程规范拧成一套开箱即用、又能自由生长的发行版。

XWorkmate is an AI workspace distribution built around the **DeepSeek Harness (`dsh@0.2.2-rc.5`) Distribution** (`dsh-distro/`) hosted by a cross-platform **Flutter thin shell** (`lib/shell/`).

## 📦 项目主仓库与下载地址

- XWorkmate 主仓库：https://github.com/ai-workspace-lab/xworkmate-app
- DSH 发行版重构分支：https://github.com/ai-workspace-lab/xworkmate-app/tree/feat/dsh-distro-fusion
- GitHub Releases 下载页：https://github.com/ai-workspace-lab/xworkmate-app/releases
- 官方下载中心：https://console.svc.plus/download
- 官网入口：https://www.svc.plus

## 🧩 核心内核与生态插件仓库

- DeepSeek Harness 内核镜像（0.2.2-rc.5）：https://github.com/ai-workspace-lab/deepseek-harness
- 独立可选插件 · 工作台数据统计看板：https://github.com/ai-workspace-lab/dsh-workbench-analytics
- 内置零信任远程互联 · XConnect-One：https://github.com/ai-workspace-xstream/xconnect-one
- 远端 MCP & Cloud/DevOps 连接器：https://github.com/ai-workspace-lab/dsh-connectors
- NVIDIA NIM 云模型插件：https://github.com/ai-workspace-lab/dsh-nvidia-cloud-provider
- Antigravity ACP 子代理插件：https://github.com/ai-workspace-lab/dsh-subagent-antigravity
- 移动端控制面与 XConnect Gateway 插件：https://github.com/ai-workspace-lab/dsh-mobile-plugin
- 更多镜像插件组织主页：https://github.com/ai-workspace-lab

## 📚 完整架构与踩坑参考文档（6 篇）

- XWorkmate DSH 发行版工程参考全集：https://github.com/ai-workspace-services/knowledge/tree/main/docs/reference/xworkmate-dsh-distro

## 🤖 在上游 DeepSeek App 中复现（公共 Skill）

如需在不修改 `@deepseek-ai/*` 内核的前提下，将 XWorkmate 发行版（v1.2.0）的全部 23 个插件、`compatibility.json` 与 `cordis.patch.yml` 定制一键复现到上游 DeepSeek Harness（DSH）profile，可直接调用本仓库公共 Skill：

- **Skill 文件**：[`xworkmate-dsh-distro-setup`](./.agents/skills/xworkmate-dsh-distro-setup/SKILL.md)
- **适用客户端**：DeepSeek App（DSH）、Antigravity App、Codex App、Claude Code（克隆仓库后自动发现 `.agents/skills/xworkmate-dsh-distro-setup/SKILL.md`，或直接 C+V 其正文内容执行全链路安装与验收）。

## Architecture

XWorkmate separates the native desktop/mobile container from the AI workspace runtime:

**Flutter Thin Shell (`lib/shell/`) → DSH Runtime Supervisor (`dsh_runtime_supervisor.dart`) → XWorkmate DSH Distribution (`dsh-distro/`, `dsh@0.2.2-rc.5` + Cordis `~4.1.0`) → Built-in & Optional Ecosystem Plugins**

- **Flutter Thin Shell (`lib/main.dart`, `lib/shell/`)**:
  - `XWorkmateShellApp` (`shell_app.dart`) and `shell_webview_page.dart` host the web workspace UI inside a native shell with `native_bridge.dart` and enterprise HTTP overrides (`lib/runtime/enterprise_http_overrides.dart`).
  - `dsh_runtime_supervisor.dart` supervises the local Node.js (`>=24.0.0`) DSH runtime lifecycle, profile bootstrapping, and health/port coordination while preserving user-installed plugins.
- **XWorkmate DSH Distribution (`dsh-distro/`)**:
  - Manifest-driven distribution defined in [`dsh-distro/distro.manifest.json`](./dsh-distro/distro.manifest.json) on top of DeepSeek Harness (`dsh@0.2.2-rc.5`).
  - **Distro Layer (`distroPlugins`)**: `dsh-svcplus-account` (unified account/auth via `accounts.svc.plus`), `dsh-bridge-connector` (`bridge.svc.plus`), `xworkmate-ui-brand`, `xworkmate-ui-layout`, and `xworkmate-ui-home`.
  - **Built-in & Bundle Ecosystem (`defaultPlugins`)**: `dsh-xconnect-one` (zero-trust networking), `dsh-mobile-plugin` (Mobile API + XConnect Gateway adapter), `dsh-connectors` (remote MCP & Cloud/DevOps connectors), `dsh-nvidia-cloud-provider`, `dsh-ollama-cloud-provider`, `dsh-subagent-antigravity`, `dsh-subagent-claude-code`, `dsh-browser-use-bundle`, `dsh-cua-bundle`, `dsh-client-ui-task-board`, `dsh-agent-teams`, `ds-harness-remote`, `dsh-better-sidebar`, `dsh-chat-import`, `dsh-deja`, and `dsh-market`.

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
- [Architecture Overview](./docs/architecture/README.md)
- [Core Integration Test Cases](./docs/cases/README.md)
- [Cross-Repo Task State Workflow](./docs/architecture/cross-repo-task-state-workflow.md)
- [CHANGELOG](./CHANGELOG.md)

---

如果你也在把自己的 AI 工具从“玩具”改造成真正能天天扛活的“生产力工作台”，欢迎点个 Star、提 Issue 或直接一起交流！
