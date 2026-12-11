---
name: xworkmate-dsh-distro-setup
description: >-
  在不修改任何 @deepseek-ai/* 内核的前提下，在 DeepSeek Harness（DSH）profile 中完整复现 XWorkmate 发行版（v1.2.0，基准内核 @deepseek-ai/dsh@0.2.2-rc.5）的全部 23 个插件、compatibility.json 与 cordis.patch.yml 定制配置并执行全链路验收。适用于 DeepSeek App、Codex App、Antigravity App 与 Claude Code 公共调用。
---

# XWorkmate DSH Distro Setup & Verification Skill

请在不修改任何 `@deepseek-ai/*` 内核代码的前提下，在当前（或本机目标）DeepSeek Harness（DSH）profile 中完整复现 **XWorkmate 发行版（v1.2.0，基准内核 `@deepseek-ai/dsh@0.2.2-rc.5`）** 的全部插件、全部 `cordis.patch.yml` 定制配置与兼容性覆写，并在安装后逐项验收。

> **执行纪律**：
> - 先定位目标 profile 目录（如 `~/.dsh/profiles/desktop`）并备份原有 `package.json`、`cordis.patch.yml` 与 `compatibility.json`；
> - 严禁修改 `@deepseek-ai/*` 内核源码或产物；
> - 每完成一批安装即验证包解析与兼容性，不跳步、不掩盖错误。

---

## 一、安装全部插件（共 23 个 Bundle 层 + 2 个被组合子包）

### 1. 官方与社区 npm 公共插件（12 个，直接从 npm 安装）

请按精确版本安装并启用：

1. `dsh-better-sidebar@0.33.0`（增强右侧栏 + 底部终端）
2. `@deepseek-ai/dsh-cua-bundle@0.2.2-rc.5`（仅 macOS：Computer Use）
3. `@goodandready/dsh-ollama-cloud-provider@0.1.42`（Ollama Cloud 模型提供方）
4. `@deepseek-ai/dsh-subagent-claude-code@0.2.2-rc.5`（Claude Code 子智能体）
5. `dsh-chat-import@0.26.9`（从 25+ 工具导入历史会话）
6. `@nanmicoder/dsh-agent-teams@0.1.31`（多智能体 AgentTeams 协同树）
7. `ds-harness-remote@0.6.8`（远程桌面 / 节点加密隧道）
8. `dsh-deja@0.25.2`（`/deja` 本地跨会话记忆召回）
9. `@linxin666/dsh-client-ui-task-board@0.4.22`（会话任务看板）
10. `dshmarket@1.85.1`（插件市场）
11. `@deepseek-ai/dsh-browser-use@0.2.2-rc.5`（Browser-Use 核心，由 `dsh-browser-use-bundle` 挂载）
12. `@deepseek-ai/dsh-experimental-browser-use-playwright-mcp@0.2.2-rc.5`（Playwright MCP，由 `dsh-browser-use-bundle` 挂载）

### 2. XWorkmate 定制扩展插件（按依赖顺序安装）

> 优先从 npm 安装（已发布到 `@ai-workspace-lab/*` 后）；若当前尚未发布至 npm，请改从本地已构建目录 `dsh-distro/packages/` 安装（需先在 `dsh-distro` 目录执行 `pnpm run build`）。

1. `@ai-workspace-lab/dsh-browser-use-bundle@1.0.0`（组合 `dsh-browser-use` + `playwright-mcp` + 禁用态 `chrome-devtools-mcp`）
2. `@ai-workspace-lab/dsh-nvidia-cloud-provider@0.1.39`（NVIDIA NIM 模型提供方 + Settings 卡片）
3. `@ai-workspace-lab/dsh-subagent-antigravity@0.1.0`（Google Antigravity `agy` 无头子智能体）
4. `@ai-workspace-lab/dsh-connectors@0.1.0`（Settings -> Connectors 远程 MCP 与云/DevOps 连接器）
5. `@ai-workspace-lab/dsh-xworkmate-account@0.1.0`（accounts.svc.plus 认证、TOTP MFA、凭据存储）
6. `@ai-workspace-lab/dsh-bridge-connector@0.1.0`（统一 `/acp/rpc` 托管网桥连接器）
7. `@ai-workspace-lab/dsh-xconnect-one@0.1.0`（XConnect-One 零信任组网远程连接）
8. `@ai-workspace-lab/dsh-profile-backup-rollback-and-cloud-sync@0.1.0`（独立仓库 `https://github.com/ai-workspace-lab/dsh-profile-backup-rollback-and-cloud-sync`，内置脱敏 Profile 快照、导入/导出、状态回滚与多账号云同步）
9. `@ai-workspace-lab/dsh-mobile-plugin@0.5.160`（本地目录名 `dsh-mobile-plugin`：**不要从 npm 装同名上游 WNLUO AI-HUB 版**；该版保留面板 UI，后端已替换为 XConnect Gateway `https://bridge.svc.plus/acp/rpc`）
10. `@ai-workspace-lab/xworkmate-ui@1.2.0`（XWorkmate 品牌 Logo、亮/暗色 `--dsw-*` 主题 Token、设置 → 关于页与 27 个引用组件的上游声明及 SPDX 协议）
11. `@ai-workspace-lab/xworkmate-ui@1.2.0`（左侧导航与 `Bot 团队` 场景目录、JSON 导入/导出、`/deja` 历史记忆总结模板、固定到首页、选择场景自动附加到任务会话，以及通过原生 `conversation.input.left` 插槽挂载在输入框左下工具栏「工作区内修改」右侧的「会话终端」快捷按钮，窄容器自动折叠为图标）
12. `@ai-workspace-lab/xworkmate-ui@1.2.0`（挂载在输入框底部的可折叠、支持轮播的「✦ 灵感参考」模式面板：串联首页动态 4 槽位快捷卡与 `Bot 团队` 场景目录分页轮播，内置自动轮播/悬停暂停/分组标签/左右翻页/分页圆点与折叠状态持久化、原地替换/编辑自定义/导入导出/恢复默认与历史记忆总结模板抽屉，并在输入框上方按需显示「已附加场景」状态条 `AttachedScenarioBar`）

---

## 二、应用全部 Profile 级定制（`compatibility.json` 与 `cordis.patch.yml`）

### 1. 兼容性白名单（`compatibility.json`）

请确保当前 profile 的 `compatibility.json` 包含：

```json
{
  "@linxin666/dsh-client-ui-task-board@0.4.22": [
    "0.2.2-rc.5"
  ]
}
```

### 2. Profile 顶层叠加补丁（`cordis.patch.yml`）

请在所有 bundle 层之后叠加以下配置（不要重复 `insert` 已有 bundle，避免路由冲突）：

```yaml
# 1. 启用 dsh-better-sidebar 的 Agent 打开侧栏工具（不重复 insert，防止 /sidebar/api 冲突）
- id: better-sidebar
  config:
    agentOpenTools: true

# 2. 停用旧内置右侧文件树（由 dsh-better-sidebar 接管 Files/Editor/Changes；保留 ui-sidebar-right / documentpreview / terminal）
- id: ui-sidebar-files
  disabled: true

# 3. 停用依赖原生 DeepSeek 账号服务的通知卡片（因 dsh-xworkmate-account 已替换原生账号层）
- id: ui-account-notifications
  disabled: true

# 4. 配置 ds-harness-remote 默认指向 ai-desktop.svc.plus，并启用 codex
- id: ds-harness-remote
  config:
    enabled: true
    role: host
    serverUrl: https://ai-desktop.svc.plus
    codex:
      enabled: true
      binary: codex
```

### 3. 各定制插件的关键行为约定（已内置于各包 `cordis.patch.yml` 中，请确认生效）

- **品牌替换**：`ui-brand-official` 被禁用，由 `xworkmate-ui` 接管侧栏与首屏品牌、主题 Token 及设置页 `关于 (id: about)`。
- **账号与网桥**：`deepseek-account` 与 `ui-settings-account` 被禁用，由 `dsh-xworkmate-account`（`https://accounts.svc.plus`）与 `dsh-bridge-connector`（`/acp/rpc`，`autoConnect: false`）接管；未登录或缺失 `BRIDGE_AUTH_TOKEN` 时视为断开，不做静默回退。
- **浏览器自动化互斥**：`dsh-browser-use-bundle` 默认启用 Playwright MCP（`headless: true`），禁用 Chrome DevTools MCP（两者互斥，同一时刻只开一个）。
- **组网与移动控制台**：`dsh-xconnect-one` 默认启用（`controllerUrl: https://accounts.svc.plus`）；`dsh-mobile-plugin` 停用旧 AI-HUB / ZeroNews / Tailcat / Cloudflare 兜底，统一走 `https://bridge.svc.plus/acp/rpc`。
- **输入框工具栏与灵感参考布局**：
  - 输入框上方 `conversation.input.dock` 仅在已附加场景时渲染 `AttachedScenarioBar`，保持首屏与对话上方空间干净；
  - 输入框下方通过 `conversation.hero.frame` 在 `[data-composer-dock]` / `[data-composer-card]` 正下方挂载 `.xw-inspiration-host`（「✦ 灵感参考」面板），首屏 Hero 默认展开并持久化折叠偏好（`xworkmate.home.inspiration.collapsed.v1`），进入对话态后默认自动收起为单行提示栏并支持随时手动展开；开启每 7 秒自动轮播并在悬停、聚焦、展开管理抽屉或开启减弱动态效果时自动暂停；
  - `SessionTerminalButton` 经由 DSH 原生 `conversation.input.left` 插槽（`id: xworkmate-session-terminal`, `order: -10`）直接嵌入工具栏左侧、`工作区内修改`（`conversation.input.permission`）按钮右侧，视觉对齐相邻芯片（`28px` 高度、`<= 460px` 自动仅保留图标）。
- **本地打包桌面端运行时同步（macOS）**：若测试对象为本地打包安装的 `/Applications/XWorkmate.app`，其运行时 `$DSH_HOME/profiles/xworkmate-distro/node_modules/@ai-workspace-lab/*` 会软链指向 `/Applications/XWorkmate.app/Contents/Resources/dsh-runtime/packages/*`；更新工作区插件源码并执行 `pnpm --dir dsh-distro run build` 后，需运行 `node scripts/bundle-dsh-runtime.mjs --bundle-node` 将 `build/dsh-runtime` 同步回 `Contents/Resources/dsh-runtime`，重签名（`codesign --force --sign -`）并重启应用方可实时生效。

---

## 三、安装完成后的全链路验收清单

请逐项检查并输出结果：

1. **配置树校验**：运行 `dsh --dump-config` 退出码为 `0`，无不兼容告警、无 skipped bundle、无 `/sidebar/api` 路由重复报错。
2. **设置页检查**：设置侧栏同时存在 `Connectors`、`NVIDIA NIM`、`关于 / About`（“关于”页能完整列出全部 27 个引用组件、上游声明与 MIT / Apache-2.0 协议，支持分类筛选与搜索）。
3. **首页与场景目录灵感模式检查**：
   - 输入框上方默认不堆积卡片，仅在附加场景后于上方显示「已附加场景」状态条（支持重新填入与解除）；
   - 输入框下方显示可折叠的 **「✦ 灵感参考」** 面板：首屏 Hero 默认展开且记住折叠切换偏好，进入对话后默认收起为单行「✦ 灵感参考 · 展开」并可随时点击展开；
   - 展开后可切换到不同分组标签（`首页快捷`、`场景目录 1 / 2` 等），支持点击 `‹ / ›`、底部分页圆点、键盘左右方向键切换卡片，以及悬停暂停 / 开关自动轮播；
   - 默认 4 张首页卡点击分别直达真实功能：`dsh-chat-import` 打开右侧导入会话标签、`/deja` 向当前任务会话填入 `/deja `、`AgentTeams` 切换至 `Bot 团队` 目录面板、`ai-desktop.svc.plus` 拉起远程桌面地址；
   - 底部管理微工具条可正常展开「替换 / 自定义场景」「✦ 历史记忆总结模板」「导入 / 导出」「恢复默认」，且在 `Bot 团队` 目录卡片点击「固定到首页」可实时同步到第 1 组「首页快捷」槽位。
4. **移动控制面检查**：`dsh-mobile-plugin` 控制台展示 `XConnect Gateway` 与 `Xconnect-one` 状态，不包含 `ai-hub.wnluo.com` 或 `ZeroNews`。
5. **侧栏与会话终端按钮检查**：右侧栏由 `dsh-better-sidebar` 接管；「会话终端」快捷按钮直接位于输入框左下工具栏 `conversation.input.left` 中 **「工作区内修改」右侧**，高度与圆角和相邻权限选择器一致（窄容器下自动折叠文字仅保留终端图标），点击后携带当前 `sessionId` 打开底部 `terminal-bottom` 终端面板。
