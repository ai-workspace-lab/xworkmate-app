# API Key 与 AI 协同配置指南

本文档面向人类用户与 AI 助手（XWorkmate、DeepSeek App、Antigravity、Codex、Claude Code），提供 XWorkmate (`v1.2.0` / `dsh@0.2.2-rc.5`) 的凭据解析规则、全量模型/连接器支持矩阵、声明式配置示例与常见排障方法。

---

## 1. 给 AI Agent 的权威上下文契约

| 维度 | 真相源路径 / 规则 | 说明 |
| --- | --- | --- |
| 发行版清单 | [`dsh-distro/distro.manifest.json`](../../dsh-distro/distro.manifest.json) | 内核版本（`dsh@0.2.2-rc.5`）、远程服务地址、内置/发行版插件列表 |
| Profile 插件与补丁 | [`dsh-distro/profile/package.json`](../../dsh-distro/profile/package.json)、[`dsh-distro/profile/cordis.patch.yml`](../../dsh-distro/profile/cordis.patch.yml) | 默认启用的 Bundle 列表与顶层叠加补丁 |
| 公共部署 Skill | [`.agents/skills/xworkmate-dsh-distro-setup/SKILL.md`](../../.agents/skills/xworkmate-dsh-distro-setup/SKILL.md) | 在不修改 `@deepseek-ai/*` 内核的前提下复现全部插件、白名单与 5 项全链路验收 |
| 运行时主目录 `$DSH_HOME` | XWorkmate 桌面端：系统 Application Support 下的 `dsh-home`（macOS 为 `~/Library/Application Support/plus.svc.xworkmate/dsh-home`）<br/>上游 DSH CLI / Desktop：`$DSH_HOME` 或 `~/.dsh` | 运行时 `.credentials.yaml`、会话日志与本地 profile 存放位置 |
| 凭据真源与安全红线 | `$DSH_HOME/.credentials.yaml` > 启动环境变量 > 项目 `.env` > `$DSH_HOME/.env` | **严禁**将真实密钥写入 `cordis.patch.yml`、代码、日志或截图；AI 应引导用户在设置 UI 保存，或仅使用 `apiKeyEnv` 引用 |

---

## 2. 凭据解析优先级与免重启热生效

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

---

## 3. 全量支持矩阵（模型提供方 / 子智能体 / 连接器 / 托管网桥）

| 能力类别 | 入口 / 插件 | 设置页路径 | 默认凭据键 (`apiKeyEnv`) | 密钥获取与格式 | 默认端点 & 核心能力 |
| --- | --- | --- | --- | --- | --- |
| **Google AI Studio** | [`@ai-workspace-lab/dsh-aistudio-cloud-provider`](../../dsh-distro/packages/dsh-aistudio-cloud-provider/README.md) | 设置 → `Google AI Studio` | `GEMINI_API_KEY`（兼容 `GOOGLE_API_KEY`） | [aistudio.google.com/apikey](https://aistudio.google.com/apikey)<br/>前缀 `AIza...` / `AQ....` | `https://generativelanguage.googleapis.com/v1beta/openai`；官方 OpenAI 兼容 API、Gemini / Gemma 自动发现、多账号池与 RPM/RPD/TPM/月预算限额 |
| **NVIDIA NIM** | [`@ai-workspace-lab/dsh-nvidia-cloud-provider`](../../dsh-distro/packages/dsh-nvidia-cloud-provider/README.md) | 设置 → `NVIDIA NIM` | `NVIDIA_API_KEY` | [build.nvidia.com](https://build.nvidia.com)<br/>前缀 `nvapi-...` | `https://integrate.api.nvidia.com/v1`；自动模型发现、工具调用与思考流、多账号轮换与 429 自动冷却 |
| **Ollama Cloud** | `@goodandready/dsh-ollama-cloud-provider` | 设置 → `Ollama Cloud` | `OLLAMA_API_KEY` | [ollama.com/settings/keys](https://ollama.com/settings/keys) | `https://ollama.com`；Native `/api/chat` 与 OpenAI 兼容双传输、余额/用量统计、多账号粘性会话与 `/ollama` 快捷指令 |
| **通用多模型 / 自托管网关** | `@deepseek-ai/dsh-llm-pi-ai`（DSH 内置） | 设置 → `模型` | `DEEPSEEK_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` 或自定义 `*API_KEY` | 对应官方控制台或自托管网关签发 | 支持官方厂商目录与任意 OpenAI 兼容网关（`openai-completions`） |
| **子智能体（Subagents）** | [`@ai-workspace-lab/dsh-subagent-antigravity`](../../dsh-distro/packages/dsh-subagent-antigravity/README.md) / `@deepseek-ai/dsh-subagent-claude-code` | Agent 预设 / 对话调用 | `GEMINI_API_KEY`（`agy`）/ `ANTHROPIC_API_KEY`（Claude） | 宿主机完成 `agy` 或 Claude CLI 登录，或在子智能体配置注入 `env` | 分别以无头单次子智能体驱动 Google Antigravity (`agy`) 与 Claude Code |
| **连接器与远程 MCP** | [`@ai-workspace-lab/dsh-connectors`](../../dsh-distro/packages/dsh-connectors/README.md) | 设置 → `Connectors` | 加密存于 DSH Credential Store（`connectors/<id>`） | GitHub Device Flow / `gh auth token` 本地 SSO / PAT；自定义 MCP Bearer / OAuth / Header | 支持 GitHub 内置 MCP 工具与任意 Streamable HTTP / SSE 远程 MCP；支持 `/connectors` 与 `/connector test <id>` |
| **XWorkmate 账号与托管网桥** | `@ai-workspace-lab/dsh-xworkmate-account` + `@ai-workspace-lab/dsh-bridge-connector` | 账号登录 / 网桥状态 | `accounts.svc.plus` 登录态 + `BRIDGE_AUTH_TOKEN` | [accounts.svc.plus](https://accounts.svc.plus) | 统一路由至 `https://bridge.svc.plus/acp/rpc`；未登录或缺失 `BRIDGE_AUTH_TOKEN` 视为断开，不做静默回退 |

---

## 4. 两种配置路径

### 路径 A：UI 一分钟完成（推荐人类用户）

1. 打开 XWorkmate **设置**，在左侧栏选择对应提供方（例如 **Google AI Studio**、**NVIDIA NIM** 或 **Ollama Cloud**）。
2. 在 API 密钥输入框粘贴官方密钥，点击 **保存密钥**（写入本地 `$DSH_HOME/.credentials.yaml`，不经由仓库配置文件）。
3. 在下方模型下拉框选择一个常用模型，点击 **测试连接** 确认服务状态变为可用。
4. 回到对话输入框的模型选择器，切换到已配置的提供方与模型即可使用。

### 路径 B：声明式 `cordis.patch.yml`（推荐交给 AI 批量配置多账号池、配额与自托管网关）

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

---

## 5. 连接测试排障速查（HTTP 400 / 401 / 429）

- **测试连接返回 `HTTP 400`（如 Google AI Studio `不可访问 · HTTP 400`）**：
  1. 先确认已点击 **保存密钥** 且密钥来自 [aistudio.google.com/apikey](https://aistudio.google.com/apikey)（`AIza...` 或 `AQ....`）；
  2. 检查当前网络出口地区（Google AI Studio 在受限地区会直接返回 `HTTP 400: User location is not supported`）；
  3. 先切换通用模型（如 `gemini-2.5-flash`）做基础连通性探活，再验证预览版或 Gemma 模型（如 `gemma-4-26b-a4b-it`）是否受账号层级或特定请求参数限制。
- **`HTTP 401 / 403`**：密钥无效、已吊销或无权访问目标端点；在设置页重新保存新密钥即可热生效，多账号池可通过设置页「重置冷却」恢复状态。
- **`HTTP 429`**：触发官方 RPM/TPM/RPD 限流；等待冷却或配置多个 `accounts`（绑定不同 `apiKeyEnv`）实现自动轮换。
- **托管网桥不可用**：检查是否已完成 `accounts.svc.plus` 登录并同步有效的 `BRIDGE_AUTH_TOKEN`。
