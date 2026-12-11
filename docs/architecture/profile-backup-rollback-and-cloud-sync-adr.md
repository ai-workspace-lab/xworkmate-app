# ADR: XWorkmate Profile 备份、状态回滚与多账号云同步架构（独立插件 `profile-backup-rollback-and-cloud-sync`）

- **Status**: Proposed (Design Approved for Architecture Baseline)
- **Date**: 2026-12-11
- **Owner**: XWorkmate maintainers
- **Scope / Participating Modules**:
  - `xworkmate-app` Flutter Thin Shell（`lib/shell/dsh_runtime_supervisor.dart`、`lib/shell/shell_webview_page.dart`、`lib/shell/native_bridge.dart`）
  - `dsh-distro` 宿主启动器与发行版清单（`dsh-distro/dist/host.mjs`、`dsh-distro/distro.manifest.json`、`dsh-distro/profile/package.json`）
  - 独立内置 DSH 插件：`@ai-workspace-lab/dsh-profile-backup-rollback-and-cloud-sync`（内置目录 `dsh-distro/packages/dsh-profile-backup-rollback-and-cloud-sync`，独立仓库 `https://github.com/ai-workspace-lab/dsh-profile-backup-rollback-and-cloud-sync`）
  - v2 扩展：`@ai-workspace-lab/dsh-xworkmate-account` 与 `accounts.svc.plus` 云端对象存储同步通道

---

## 1. 背景与稳定性痛点

XWorkmate 采用 **Flutter 薄壳层（Thin Shell） + DeepSeek Harness（`@deepseek-ai/dsh@0.2.2-rc.5`）插件运行时** 架构。实际生产运行表明，DSH 插件生态（社区插件热更新、`pnpm` 依赖解析、本地 Web 运行时）存在不可忽视的崩溃与启动阻断风险，典型真实故障模式包括：

1. **幽灵依赖锁死 `pnpm` 并阻断自动回滚**：
   - 当 `package.json` 中残留了在 npm registry 返回 `404`（`ERR_PNPM_FETCH_404`）的依赖包时，`pnpm` 会拒绝所有安装与更新操作。
   - 若此前失败操作导致 `node_modules` 实际版本与 `pnpm-lock.yaml` 记录版本不一致，DSH 插件市场的自动回滚校验也会因“无法证明精确来源”而失效，插件更新与回滚双双卡死。
2. **Cookie 累积触发 `HTTP 431` 纯白屏**：
   - DSH 每次启动绑定随机端口 `127.0.0.1:<port>`，其 `BrowserAuth` 机制会为每个端口签发 `dsh-auth-<sha256(authority)>` 持久化 Cookie。
   - 由于浏览器与 `WKWebView` Cookie 按主机名 `127.0.0.1` 共享，长期累积后请求头超过 Node.js 默认 `16 KB` 上限，导致 `WKWebView` 直接收到 Node HTTP 解析器返回的 `HTTP 431 Request Header Fields Too Large` 空响应，表现为界面纯白屏且没有任何错误提示。
3. **跨边界软链接破坏 macOS 应用签名**：
   - `host.mjs` 将用户 profile 的 `node_modules/.bin` 软链接回 `.app` 包内部，或插件内出现指向包外的绝对路径软链接时，`pnpm install` 会直接改写 `.app` 内部密封资源，破坏 macOS 代码签名，进而导致 `com.apple.WebKit.Networking` 拒绝加载本地 WebView 请求。

因此，XWorkmate 需要一套**独立于 DSH 业务插件之外的备份、导入导出、APP 状态回滚与跨平台云同步体系**：正常运行时作为独立插件提供精细化管理，当 DSH 自身崩溃或白屏时由 Flutter 壳层无条件兜底恢复。

---

## 2. 架构决策：独立插件 + Flutter 薄壳层兜底

### 2.1 职责划分

1. **独立内置 DSH 插件：`@ai-workspace-lab/dsh-profile-backup-rollback-and-cloud-sync`**
   - 存放于 `dsh-distro/packages/dsh-profile-backup-rollback-and-cloud-sync`（上游独立仓库 `https://github.com/ai-workspace-lab/dsh-profile-backup-rollback-and-cloud-sync`），在 `distro.manifest.json` 中声明为 `builtIn: true`、`userToggleable: true`、`removable: false`，**零修改 `@deepseek-ai/*` 内核**。
   - 负责常规态（DSH 正常运行时）的完整产品能力：
     - 插件列表、精确版本与来源盘点、快照时间线 UI 与 5 类差异预览（新增 / 升级 / 降级 / 移除 / 不兼容跳过）；
     - 轻量清单（`.xworkmate-plugins.json`）与离线完整快照（`.xworkmate-snapshot.zip`）导入导出；
     - 变更前自动快照（`pre-mutation`）与隔离预检（Staging Validation）；
     - 云同步编排（LKG 自动防抖推送、多端版本拉取、三向冲突合并 UI）；
     - 暴露 `/api/profile-backup/v1/*` 本地 REST 接口供前端面板与自动化调用。
2. **Flutter 原生薄壳层兜底（Shell-Owned Recovery & Native Bridge）**
   - 当 DSH 无法启动、连续崩溃或 WebView 白屏时，任何 DSH 插件均无法工作；因此 **进程/WebView 看门狗、纯 Flutter 原生恢复面板（Native Recovery Sheet）、LKG 回滚执行器、Safe Mode 启动器、本地 Cookie 清理** 必须完全下沉至 Flutter 壳层（`lib/shell/`）独立持有。
   - 同时通过 `window.xworkmateNative`（`NativeBridgeDispatcher`）为独立插件提供 OS 原生能力：系统浏览器 OAuth 2.0 PKCE 授权回调、`FlutterSecureStorage` 凭据读写、Apple iCloud 原生通道与系统文件选择/保存对话框。

### 2.2 总体架构图

```mermaid
flowchart TB
    subgraph Shell["Flutter Thin Shell (Crash-Proof Recovery & Native Capabilities)"]
        Supervisor["DshRuntimeSupervisor (Process Watchdog, Safe Mode, LKG Rollback)"]
        WebView["ShellWebViewPage (HTTP/White-Screen Watchdog, Cookie Cleanup)"]
        RecoveryUI["Native Recovery Sheet (Rollback / Safe Mode / Timeline / Diag Export)"]
        Bridge["NativeBridgeDispatcher (window.xworkmateNative)"]
        SecureStore["FlutterSecureStorage (OAuth Refresh Tokens Only)"]
        SyncNative["Native Sync Adapters (OAuth PKCE, Apple iCloud Channel)"]
    end

    subgraph Host["DSH Runtime & Host Launcher"]
        HostMjs["host.mjs (Real .bin Copy, --max-http-header-size=131072, --safe-mode)"]
        DshCore["@deepseek-ai/dsh Kernel (Unmodified)"]
        Plugin["@ai-workspace-lab/dsh-profile-backup-rollback-and-cloud-sync"]
    end

    subgraph Storage["Local Profile & Snapshot Store ($DSH_HOME)"]
        ProfileDir["profiles/xworkmate-distro/ (package.json, pnpm-lock.yaml, cordis.patch.yml)"]
        Snapshots["snapshots/ (lkg pointer, pre-mutation, pre-upgrade, manual)"]
    end

    subgraph Cloud["Cloud Sync Backends (Global / CN Partitioned)"]
        Apple["Apple Account (iCloud Drive Container / CloudKit)"]
        Google["Google Account (Drive appDataFolder - Global Only)"]
        Microsoft["Microsoft Account (OneDrive AppFolder)"]
        SvcPlus["accounts.svc.plus (v2 Per-Account Object Storage)"]
    end

    Supervisor --> HostMjs
    HostMjs --> DshCore
    DshCore --> Plugin
    WebView --> RecoveryUI
    Supervisor --> RecoveryUI
    Plugin <-->|"HTTP / Bridge RPC"| Bridge
    Bridge --> SecureStore
    Bridge --> SyncNative
    Supervisor --> Snapshots
    Plugin --> Snapshots
    Plugin --> ProfileDir
    SyncNative --> Apple
    SyncNative --> Google
    SyncNative --> Microsoft
    SyncNative --> SvcPlus
```

### 2.3 启动、健康检查与回滚状态机

```mermaid
stateDiagram-v2
    [*] --> Booting: "Launch host.mjs (cleanup stale 127.0.0.1 cookies)"
    Booting --> WaitHttp: "DSH listening on loopback port"
    Booting --> RecoverySheet: "Process crashes >= 2x in 30s or boot timeout"

    WaitHttp --> WaitUiHeartbeat: "WKWebView loads ./ (HTTP 200)"
    WaitHttp --> RecoverySheet: "onHttpError (e.g. 431/500) or WebResourceError"

    WaitUiHeartbeat --> Healthy: "window.xworkmateNative reports dshUiReady within 15s"
    WaitUiHeartbeat --> RecoverySheet: "15s white-screen timeout"

    Healthy --> Healthy: "Update LKG snapshot pointer & trigger debounced cloud upload"
    Healthy --> SafeMode: "User enters Safe Mode for plugin troubleshooting"
    RecoverySheet --> RollbackLKG: "User triggers Rollback to LKG (or selected snapshot)"
    RecoverySheet --> SafeMode: "User launches host.mjs --safe-mode"

    RollbackLKG --> Booting: "Stop DSH -> restore snapshot -> pnpm install -> reboot"
    SafeMode --> Healthy: "Disable offending plugin -> exit Safe Mode & reboot"
```

---

## 3. 数据边界与快照 Schema（`XWorkmateProfileSnapshot v1`）

### 3.1 严格的数据边界决策（v1 基线）

根据产品与安全决策，**第一版本（v1）严格不同步任何敏感凭证与会话内容**，只同步可跨平台重建运行环境的非敏感状态：

| 数据类别 | 本地快照 / 离线 ZIP | 轻量清单导出 / 云端同步 | 明确规则 |
|---|---|---|---|
| **插件列表、精确版本、来源、启停状态** | 包含 | 包含 | 核心同步载体 |
| **脱敏后的配置覆盖（`cordis.patch.yml`、`compatibility.json`）** | 包含（脱敏） | 包含（脱敏） | 仅保留非敏感插件配置 |
| **非敏感应用偏好（主题、字体大小、语言、视图布局）** | 包含 | 包含 | 排除本机私有绝对路径的强制覆盖 |
| **`pnpm-lock.yaml` 与 `pnpm-workspace.yaml`** | 包含 | 不包含 | 仅用于本机离线精确回滚，跨端云同步按清单重解析 |
| **API Key、`.credentials.yaml`、`BRIDGE_AUTH_TOKEN`、OAuth/Session Token** | **严禁包含** | **严禁包含** | 密钥仅存本地 `FlutterSecureStorage` / 系统钥匙串 |
| **WebView Cookie / 缓存、`sessions/` 聊天记录、附件大文件** | **严禁包含** | **严禁包含** | 会话与缓存与插件快照严格解耦 |
| **`node_modules/` 产物目录** | **严禁包含** | **严禁包含** | 体积大且含平台原生二进制，由包管理器按快照重建 |

### 3.2 `XWorkmateProfileSnapshot v1` Schema 示例

```json
{
  "schemaVersion": 1,
  "snapshotId": "snap_20261211T105500Z_8f3a1c",
  "revision": 12,
  "baseRevision": 11,
  "createdAt": "2026-12-11T10:55:00Z",
  "trigger": "lkg",
  "app": {
    "appVersion": "1.2.0+6",
    "dshKernelVersion": "0.2.2-rc.5",
    "distroName": "xworkmate-dsh-distro"
  },
  "sourceDevice": {
    "deviceId": "dev_mac_arm64_01",
    "platform": "darwin",
    "arch": "arm64",
    "edition": "global"
  },
  "plugins": [
    {
      "name": "@ai-workspace-lab/dsh-xconnect-one",
      "version": "workspace:*",
      "source": "builtin",
      "ref": "builtin:@ai-workspace-lab/dsh-xconnect-one",
      "enabled": true,
      "platforms": ["darwin", "linux", "win32"]
    },
    {
      "name": "dshmarket",
      "version": "1.85.1",
      "source": "npm",
      "ref": "npm:dshmarket@1.85.1",
      "enabled": true,
      "compatOverride": null,
      "platforms": ["darwin", "linux", "win32"]
    }
  ],
  "compatibility": {
    "@linxin666/dsh-client-ui-task-board@0.4.22": ["0.2.2-rc.5"]
  },
  "cordisPatchRedactedYaml": "- id: ui-theme\n  config:\n    preference: system\n    fontSize: 14\n",
  "appPreferences": {
    "theme": "system",
    "fontSize": 14,
    "locale": "zh-CN"
  },
  "checksumSha256": "<sha256-of-canonical-payload>"
}
```

### 3.3 跨平台规范化与强制脱敏门禁

- **路径无关化**：所有来自应用内置 `packages/` 或 `workspace:*` 的插件统一序列化为 `builtin:<packageName>`，**禁止**写入 `/Applications/XWorkmate.app/...`、`C:\Program Files\...` 或用户主目录绝对路径；恢复/导入时由各端 `host.mjs` 根据本机 `distro.manifest.json` 自动映射。
- **平台过滤**：每个插件记录保留 `platforms` 字段（如 `darwin` / `win32` / `linux`），跨平台同步或导入时自动跳过当前 OS 不支持的插件并提示用户，不破坏目标端依赖树。
- **强制脱敏扫描（Redaction Gate）**：在写入快照、导出或上传云端前，必须运行正则与字段路径双重脱敏扫描（阻断/剥离 `apiKey`、`token`、`secret`、`password`、`authorization`、`cookie`、`privateKey` 及高熵密钥前缀如 `sk-`、`AIza`、`ghp_`、`xoxb-`）；若检测到用户手动写入 `cordis.patch.yml` 的未识别高熵凭证，强制剥离并在 UI 给出脱敏提示。

---

## 4. 本地快照、导入/导出与 APP 状态回滚机制

### 4.1 本地快照目录布局（`$DSH_HOME/snapshots/`）

```text
$DSH_HOME/snapshots/
├── index.json                  # lkgSnapshotId, currentSnapshotId, 快照索引列表
├── <snapshotId>/
│   ├── manifest.json           # XWorkmateProfileSnapshot v1 元数据
│   ├── package.json            # 规范化 profile package.json
│   ├── pnpm-lock.yaml          # 仅本地/ZIP快照保存，支持离线精确版本回滚
│   ├── pnpm-workspace.yaml
│   ├── compatibility.json
│   ├── cordis.patch.yml        # 脱敏后配置补丁
│   └── market-state.json       # .dsh-market/state.json（启停/分组状态）
```

- **触发时机与保留策略**：
  - `lkg`（Last Known Good）：每次启动且前端在 15 秒内上报 `dshUiReady` 后，自动更新 `lkgSnapshotId` 指针（若当前组合尚未建档则生成新快照）。
  - `pre-mutation`：插件安装、升级、卸载、配置导入、云同步应用前自动创建；默认滚动保留最近 10 份。
  - `pre-upgrade`：检测到 `appVersion` 或 `dshKernelVersion` 变更时自动创建。
  - `manual`：用户手动创建并可填备注，不参与自动淘汰。

### 4.2 插件列表与版本：导入 / 导出事务流程

1. **两种导出格式**：
   - **轻量清单（`.xworkmate-plugins.json`）**：遵循 `XWorkmateProfileSnapshot v1`（不含 `pnpm-lock.yaml`），体积小、人类可读，适合跨操作系统迁移、团队共享与 Git 托管。
   - **完整离线快照（`.xworkmate-snapshot.zip`）**：打包上述目录全部文件（含 `pnpm-lock.yaml` 与 `sha256` 校验文件），适合本机或同平台环境的精确可重复回滚。
2. **事务化导入（Staging -> Diff -> Atomic Apply -> Auto Rollback）**：
   1. **Schema 与校验和检查**：校验 `schemaVersion`、`checksumSha256` 及目标内核版本。
   2. **Dry-Run 差异预览**：展示 **新增 / 升级 / 降级 / 移除 / 不兼容跳过** 5 类变更列表，支持用户选择：
      - **合并模式（Merge）**：保留当前已有插件，仅补齐缺失插件或按勾选升级版本；
      - **镜像覆盖模式（Mirror）**：严格对齐快照插件列表与精确版本。
   3. **隔离预检（Staging Validation）**：在临时目录执行依赖可解析性校验（拦截类似 `ERR_PNPM_FETCH_404` 的幽灵依赖或缺失 GitHub 仓库），确认外部依赖均合法可解析后才允许写入正式 profile，彻底杜绝半截失败污染生产环境。
   4. **自动保护与失败回退**：提交前强制打 `pre-import` 快照；随后原子替换声明文件、执行 `pnpm install` 并重启 DSH。若新启动未在 15 秒内通过 `dshUiReady` 心跳，壳层自动触发回滚至 `pre-import` 快照并高亮失败插件原因。

### 4.3 APP 状态回滚与安全模式（Safe Mode）

当 Flutter 壳层检测到以下任一异常时，立即弹出纯原生 **Recovery Sheet**（完全不依赖 DSH）：
- DSH 进程 30 秒内连续异常退出 >= 2 次，或启动健康检查超时；
- `ShellWebViewPage` 捕获主文档 `onHttpError`（如 `431` / `500` / `502`）或 `onWebResourceError`；
- `WKWebView` 完成导航后 15 秒内未收到前端 `dshUiReady` 心跳（白屏看门狗）。

Recovery Sheet 提供四项原生恢复操作：
1. **一键回滚到最近可用状态（Rollback to LKG）**：终止异常 DSH 进程 -> 恢复 `lkg` 快照声明文件 -> 清理 `127.0.0.1` 历史 Cookie -> 优先 `pnpm install --frozen-lockfile`（锁文件缺失时降级 `--no-frozen-lockfile`）-> 重启并验证首屏心跳。
2. **安全模式启动（Safe Mode）**：调用 `host.mjs --safe-mode`，仅挂载 `@deepseek-ai/*` 与内置不可移除核心包，跳过所有社区第三方插件及 `cordis.patch.yml` 用户扩展段，让用户进入主界面卸载冲突插件。
3. **历史时间线选择回滚**：列出所有本地快照（时间、触发原因、插件差异摘要），选择任意版本回滚。
4. **导出脱敏诊断包**：汇总 DSH stdout/stderr、`.dsh-market/log.ndjson`、当前 `package.json` 与快照索引（自动脱敏 token）。

---

## 5. 跨平台账号同步（国际版 Global vs 国内版 CN 分区）

### 5.1 版本分区与 Sync Provider 矩阵

XWorkmate 明确区分 **国际版（Global Edition）** 与 **国内版（CN Edition）**（可通过构建风味或初始化区域策略配置，并在设置中只展示当前版本可用的合规通道）：

| 同步通道 | 版本阶段 | 国际版（Global） | 国内版（CN） | 存储位置与最小权限 Scope | 平台覆盖 |
|---|---|---|---|---|---|
| **Apple 账号** | **v1 核心** | 支持 | 支持（Apple 中国区合规） | iCloud Drive App Container（可选 CloudKit Private DB），仅访问本 App 专属容器 | macOS / iOS |
| **Google 账号** | **v1 核心** | 支持 | **默认隐藏/禁用**（避免不可达探测与超时报错） | Google Drive API `appDataFolder`，最小权限 `https://www.googleapis.com/auth/drive.appdata` | macOS / Windows / Linux / Android / iOS |
| **Windows / Microsoft 账号** | **v1 核心** | 支持 | 支持 | Microsoft Graph OneDrive `AppFolder`，最小权限 `Files.ReadWrite.AppFolder` + `offline_access` | Windows（主力）及跨平台通用 |
| **`accounts.svc.plus` 账号** | **v2 扩展** | 支持 | **核心兜底通道** | 服务端云端对象存储，按 `accountId` 严格路径与权限隔离 | 全平台通用（无 Apple/Google/MS 账号时的统一同步） |

### 5.2 统一同步抽象与远端结构

在 `lib/shell/sync/` 定义统一的 `CloudSyncProvider` 接口：

- `Future<SyncAccountProfile?> signIn()` / `Future<void> signOut()` / `Future<SyncAccountProfile?> currentAccount()`
- `Future<RemoteSyncIndex?> fetchRemoteIndex()`
- `Future<XWorkmateProfileSnapshot> pullSnapshot(String snapshotId)`
- `Future<RemoteSyncIndex> pushSnapshot(XWorkmateProfileSnapshot snapshot, {int? expectedBaseRevision})`

各远端后端内部统一维护极简双层结构，不污染用户个人网盘目录：

```text
<App-Isolated-Root>/
├── sync-index.json                 # latestRevision, updatedAt, history[最近5条摘要]
└── snapshots/
    ├── rev-000012-snap_xxx.json    # 脱敏后的 XWorkmateProfileSnapshot v1
    └── ...
```

### 5.3 v1 三大平台账号实现路径

1. **Apple 账号（macOS / iOS）**：
   - 通过原生 Swift MethodChannel 读写 `FileManager.default.url(forUbiquityContainerIdentifier:)` 下的 `Documents/profile-sync/`（首期采用文件态 `NSFileCoordinator` 协调读写，天然与 JSON 快照模型一致；若后续需高频字段级同步再扩展 CloudKit Private DB）。
   - 前提约束：正式分发需配备合法 Apple Developer 签名与最小权限 iCloud Container Entitlement；无签名本地调试构建自动检测并优雅降级（提示“当前构建未启用 iCloud 签名，可使用 Google / Microsoft 或本地导出”）。
2. **Google 账号（Global 版全平台）**：
   - 使用系统浏览器 OAuth 2.0 + PKCE（桌面端通过本地 loopback 临时回调端口，移动端通过自定义 URL Scheme / Universal Link），仅申请 `drive.appdata` 隐藏应用目录权限，**绝不申请**读取用户普通 Google Drive 文件的权限。
   - OAuth Refresh Token 加密存入 `FlutterSecureStorage`。
3. **Windows / Microsoft 账号（Global & CN 双版通用）**：
   - 通过系统浏览器 OAuth 2.0 + PKCE 对接 Microsoft Identity Platform（支持个人 Microsoft 账号 MSA 与工作/学校账号），仅申请 `Files.ReadWrite.AppFolder` + `offline_access`，读写 OneDrive `/me/drive/special/approot:/profile-sync/` 私有应用目录。

### 5.4 v2 扩展：`accounts.svc.plus` 云端对象存储同步（按账号严格隔离）

- 作为第 4 种同步通道，复用现有 `@ai-workspace-lab/dsh-xworkmate-account` 体系（特别服务于 CN 版以及不使用 Google/iCloud/OneDrive 的设备）。
- **云端对象存储隔离设计**：
  - 服务端按认证后的 `accountId` 强制划分物理前缀：`<bucket>/profile-sync/v1/accounts/<accountId>/sync-index.json` 与 `.../snapshots/<revision>.json`。
  - 客户端**不直接持有**任何云厂商静态 AK/SK；每次读写均由 `accounts.svc.plus` 校验用户会话后签发**单账号单路径、短有效期（如 5 分钟）的预签名 URL** 或由后端鉴权代理转发，确保服务端强校验 `token.sub === accountId`，彻底杜绝跨账号越权读写。

### 5.5 同步策略与冲突处理

- **只推 LKG，不推坏状态**：只有本地启动健康且通过 `dshUiReady` 心跳验证的 `LKG` 快照，才在防抖（如 30 秒）后触发云端推送；正在故障或 Safe Mode 下的状态严禁覆盖云端。
- **乐观锁与三向 Diff 合并**：
  - 推送携带 `expectedBaseRevision`；若远端 `latestRevision` 更高，拉取远端最新快照并与本地最近一次同步基线做三向对比：
    - 仅单端修改 -> 提示一键应用云端快照（应用前先在本机打 `pre-sync` 快照）；
    - 双端分叉冲突 -> 展示逐插件 Diff 列表，支持用户选择 **采用云端 / 覆盖云端 / 按插件勾选合并**。

---

## 6. 安全与合规约束

1. **凭证零外泄**：快照、导出文件、日志与诊断包中严禁出现明文 API Key、OAuth Token、Session Cookie 或 `BRIDGE_AUTH_TOKEN`；OAuth Refresh Token 严格仅存 `FlutterSecureStorage`（禁止写入 `SharedPreferences` 或 `dsh-home` 明文 JSON）。
2. **退出即断连（Fail-Closed）**：账号退出登录时立即吊销/清除对应云同步 Token 与远端缓存索引，禁止静默回退到旧账号或未认证默认通道。
3. **包完整性与代码签名保护**：`host.mjs` 不得再建立指向 `.app` 内部目录（如 `.bin`）的可写软链接，包内插件依赖必须使用相对路径或独立目录，保障 macOS/Windows 签名长期有效。
4. **向后兼容策略**：遵循仓库 `No explicit compatibility requirement -> No backward compatibility` 原则，不保留任何旧版 OpenClaw 或旧式多控制器分叉同步路径；所有新数据结构均带明确 `schemaVersion`。

---

## 7. 分阶段实施路线图与验收标准

| 阶段 | 核心交付 | 关键验收标准 |
|---|---|---|
| **Phase 0：稳定性基线加固** | 1. 将 `host.mjs` 修复合入仓库（`--max-http-header-size=131072`、`.bin` 目录复制隔离、`--safe-mode` 参数）<br>2. 修复 `dsh-distro/profile/package.json`（移除重复 `xworkmate-ui` 行，补全 `aistudio` bundle 与相对依赖检查）<br>3. `ShellWebViewPage` 接入 `onHttpError`、`onWebResourceError`、启动清理过期 `127.0.0.1` Cookie 与 15s `dshUiReady` 白屏看门狗 | 连续重启 10 次不再发生 `HTTP 431` 白屏；profile 内执行 `pnpm install` 后 `codesign --verify --deep --strict` 仍通过 |
| **Phase 1：独立插件 + 本地回滚 + 导入导出** | 1. 新建 `dsh-distro/packages/dsh-profile-backup-rollback-and-cloud-sync`（独立仓库 `ai-workspace-lab/dsh-profile-backup-rollback-and-cloud-sync`）<br>2. 实现 `$DSH_HOME/snapshots/`（`lkg`、`pre-mutation`、`manual`）与强制脱敏门禁<br>3. 实现 Flutter 原生 `Recovery Sheet`（一键回滚 LKG、Safe Mode、时间线回滚、诊断导出）<br>4. 实现 `.xworkmate-plugins.json` 与 `.xworkmate-snapshot.zip` 事务化导入导出（含 Staging 404 预检与失败自动回退） | 人为注入 404 幽灵依赖或破坏某社区插件使 DSH 崩溃后，能在原生恢复面板 1 步回滚到 LKG 或进入 Safe Mode 恢复，且无任何密钥落盘到快照 |
| **Phase 2：版本分区 + Google & Microsoft 同步** | 1. 实现 Global / CN 版本分区配置（CN 版默认隐藏 Google 通道）<br>2. 实现 `CloudSyncProvider`、Google Drive `appDataFolder`（OAuth PKCE）与 Microsoft OneDrive `AppFolder`（OAuth PKCE）<br>3. 实现 `baseRevision` 冲突检测与三向 Diff 合并 UI | Global 版可用 Google / Microsoft 账号跨设备同步插件列表与版本；CN 版 Microsoft 同步正常且不触发任何 Google 网络探测 |
| **Phase 3：Apple iCloud 原生同步** | 1. macOS / iOS 原生 Swift MethodChannel 接入 iCloud App Container<br>2. 配置最小权限 Entitlement 与无签名降级提示<br>3. 完成 Apple ↔ Windows（OneDrive）↔ Google 跨端同步回归 | macOS/iOS 设备在 iCloud 下自动/手动同步 LKG 快照，双端修改正确触发三向合并 |
| **Phase 4：`accounts.svc.plus` 云对象存储同步** | 1. 对接 `@ai-workspace-lab/dsh-xworkmate-account` 会话鉴权<br>2. 后端按 `accountId` 物理前缀隔离对象存储并签发短效权限<br>3. 作为第 4 种同步通道接入统一 `CloudSyncProvider`（CN 版核心云同步兜底） | 使用 `accounts.svc.plus` 账号在无 Google/Apple/MS 环境下完成跨端快照同步，跨账号访问请求被服务端拒绝（403） |
