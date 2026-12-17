/**
 * Authoritative catalog of every DeepSeek Harness kernel package, upstream
 * community plugin, and first-party component referenced by `xworkmate-dsh-distro`,
 * together with its pinned version, SPDX license, upstream repository, and
 * required copyright/attribution notice.
 */

export type DistroPluginCategory = 'kernel' | 'upstream' | 'distro'

export type DistroPluginSource = 'kernel' | 'npm' | 'workspace'

export interface DistroPluginAttribution {
  readonly name: string
  readonly version: string
  readonly category: DistroPluginCategory
  readonly source: DistroPluginSource
  readonly license: string
  readonly upstreamOwner: string
  readonly upstreamRepository: string
  readonly distroRepository?: string
  readonly homepage?: string
  readonly upstreamNoticeZh: string
  readonly upstreamNoticeEn: string
}

export interface DistroInfoSummary {
  readonly name: string
  readonly version: string
  readonly kernelVersion: string
  readonly license: string
  readonly repository: string
  readonly upstreamKernelRepository: string
}

export const XWORKMATE_DISTRO_INFO: DistroInfoSummary = Object.freeze({
  name: 'XWorkmate',
  version: '1.2.5',
  kernelVersion: '0.3.0-rc.1',
  license: 'Apache-2.0',
  repository: 'https://github.com/ai-workspace-lab/xworkmate-app',
  upstreamKernelRepository: 'https://github.com/deepseek-ai/deepseek-harness',
})

export const DISTRO_PLUGIN_ATTRIBUTIONS: readonly DistroPluginAttribution[] = Object.freeze([
  {
    name: '@ai-workspace-lab/dsh-aistudio-cloud-provider',
    version: '1.2.0',
    category: 'distro',
    source: 'workspace',
    license: 'Apache-2.0',
    upstreamOwner: 'AI Workspace Lab (XWorkmate)',
    upstreamRepository: 'https://github.com/ai-workspace-lab/xworkmate-app',
    upstreamNoticeZh: '内置 Google AI Studio (Gemini) 云端模型提供方插件。',
    upstreamNoticeEn: 'Built-in Google AI Studio (Gemini) cloud provider plugin.',
  },
  // ── 1. DSH Kernel (4) ───────────────────────────────────────────────────────
  {
    name: '@deepseek-ai/dsh',
    version: '0.3.0-rc.1',
    category: 'kernel',
    source: 'kernel',
    license: 'MIT',
    upstreamOwner: 'DeepSeek',
    upstreamRepository: 'https://github.com/deepseek-ai/deepseek-harness',
    distroRepository: 'https://github.com/ai-workspace-lab/deepseek-harness',
    upstreamNoticeZh:
      'Copyright (c) 2026 DeepSeek（MIT License）。作为未修改的上游 DeepSeek Harness CLI 与核心运行时内核引入。',
    upstreamNoticeEn:
      'Copyright (c) 2026 DeepSeek (MIT License). Unmodified upstream DeepSeek Harness CLI and core runtime kernel.',
  },
  {
    name: '@deepseek-ai/dsh-base',
    version: '0.3.0-rc.1',
    category: 'kernel',
    source: 'kernel',
    license: 'MIT',
    upstreamOwner: 'DeepSeek',
    upstreamRepository: 'https://github.com/deepseek-ai/deepseek-harness',
    distroRepository: 'https://github.com/ai-workspace-lab/deepseek-harness',
    upstreamNoticeZh:
      'Copyright (c) 2026 DeepSeek（MIT License）。DeepSeek Harness 官方基础能力 bundle。',
    upstreamNoticeEn:
      'Copyright (c) 2026 DeepSeek (MIT License). Official DeepSeek Harness base capability bundle.',
  },
  {
    name: '@deepseek-ai/dsh-web-app',
    version: '0.3.0-rc.1',
    category: 'kernel',
    source: 'kernel',
    license: 'MIT',
    upstreamOwner: 'DeepSeek',
    upstreamRepository: 'https://github.com/deepseek-ai/deepseek-harness',
    distroRepository: 'https://github.com/ai-workspace-lab/deepseek-harness',
    upstreamNoticeZh:
      'Copyright (c) 2026 DeepSeek（MIT License）。DeepSeek Harness 官方 Web 壳层与 Cordis 前端插槽体系。',
    upstreamNoticeEn:
      'Copyright (c) 2026 DeepSeek (MIT License). Official DeepSeek Harness web shell and Cordis client slot runtime.',
  },
  {
    name: '@deepseek-ai/dsh-experimental-browser-use-chrome-devtools-mcp',
    version: '0.3.0-rc.1',
    category: 'kernel',
    source: 'kernel',
    license: 'MIT',
    upstreamOwner: 'DeepSeek',
    upstreamRepository: 'https://github.com/deepseek-ai/deepseek-harness',
    distroRepository: 'https://github.com/ai-workspace-lab/deepseek-harness',
    upstreamNoticeZh:
      'Copyright (c) 2026 DeepSeek（MIT License）。由 @ai-workspace-lab/dsh-browser-use-bundle 组合引用的 Chrome DevTools MCP 浏览器能力包。',
    upstreamNoticeEn:
      'Copyright (c) 2026 DeepSeek (MIT License). Chrome DevTools MCP browser backend composed by @ai-workspace-lab/dsh-browser-use-bundle.',
  },

  // ── 2. Upstream & Community Plugins (14) ────────────────────────────────────
  {
    name: 'dsh-mobile-plugin',
    version: '0.5.160',
    category: 'upstream',
    source: 'workspace',
    license: 'MIT',
    upstreamOwner: 'WNLUO',
    upstreamRepository: 'https://github.com/WNLUO/dsh-mobile-plugin',
    distroRepository: 'https://github.com/ai-workspace-lab/dsh-mobile-plugin',
    upstreamNoticeZh:
      '上游版权 Copyright (c) 2026 WNLUO（MIT License）。保留控制台 UI 布局与多语种交互，由 ai-workspace-lab Fork 并将原 AI-HUB/ZeroNews/Tailcat 隧道后端替换为 XConnect Gateway。',
    upstreamNoticeEn:
      'Upstream Copyright (c) 2026 WNLUO (MIT License). Forked by ai-workspace-lab to replace the AI-HUB backend with XConnect Gateway while preserving the panel UI.',
  },
  {
    name: 'dshmarket',
    version: '1.88.2',
    category: 'upstream',
    source: 'npm',
    license: 'MIT',
    upstreamOwner: 'fkysly & dsh-market contributors',
    upstreamRepository: 'https://github.com/dsh-market/dsh-market',
    distroRepository: 'https://github.com/ai-workspace-lab/dsh-market',
    homepage: 'https://dshmarket.com',
    upstreamNoticeZh:
      'Copyright (c) 2026 fkysly and dsh-market contributors（MIT License）。提供 DSH 插件市场检索与安装能力。',
    upstreamNoticeEn:
      'Copyright (c) 2026 fkysly and dsh-market contributors (MIT License). Provides the DSH plugin market catalog and installer.',
  },
  {
    name: '@deepseek-ai/dsh-browser-use',
    version: '0.3.0-rc.1',
    category: 'upstream',
    source: 'npm',
    license: 'MIT',
    upstreamOwner: 'DeepSeek',
    upstreamRepository: 'https://github.com/deepseek-ai/deepseek-harness',
    distroRepository: 'https://github.com/ai-workspace-lab/deepseek-harness',
    upstreamNoticeZh:
      'Copyright (c) 2026 DeepSeek（MIT License）。DeepSeek Harness 官方 Browser-Use 核心工具包。',
    upstreamNoticeEn:
      'Copyright (c) 2026 DeepSeek (MIT License). Official DeepSeek Harness Browser-Use core package.',
  },
  {
    name: '@deepseek-ai/dsh-cua-bundle',
    version: '0.3.0-rc.1',
    category: 'upstream',
    source: 'npm',
    license: 'MIT',
    upstreamOwner: 'DeepSeek',
    upstreamRepository: 'https://github.com/deepseek-ai/deepseek-harness',
    distroRepository: 'https://github.com/ai-workspace-lab/deepseek-harness',
    upstreamNoticeZh:
      'Copyright (c) 2026 DeepSeek（MIT License）。macOS 桌面级 Computer Use (CUA) 扩展 bundle。',
    upstreamNoticeEn:
      'Copyright (c) 2026 DeepSeek (MIT License). Official macOS Computer Use (CUA) experimental bundle.',
  },
  {
    name: '@deepseek-ai/dsh-experimental-browser-use-playwright-mcp',
    version: '0.3.0-rc.1',
    category: 'upstream',
    source: 'npm',
    license: 'MIT',
    upstreamOwner: 'DeepSeek',
    upstreamRepository: 'https://github.com/deepseek-ai/deepseek-harness',
    distroRepository: 'https://github.com/ai-workspace-lab/deepseek-harness',
    upstreamNoticeZh:
      'Copyright (c) 2026 DeepSeek（MIT License）。DeepSeek Harness 官方 Playwright MCP 浏览器自动化工具包。',
    upstreamNoticeEn:
      'Copyright (c) 2026 DeepSeek (MIT License). Official DeepSeek Harness Playwright MCP automation package.',
  },
  {
    name: '@deepseek-ai/dsh-subagent-claude-code',
    version: '0.3.0-rc.1',
    category: 'upstream',
    source: 'npm',
    license: 'MIT',
    upstreamOwner: 'DeepSeek',
    upstreamRepository: 'https://github.com/deepseek-ai/deepseek-harness',
    distroRepository: 'https://github.com/ai-workspace-lab/deepseek-harness',
    upstreamNoticeZh:
      'Copyright (c) 2026 DeepSeek（MIT License）。DeepSeek Harness 官方 Claude Code 子智能体适配器。',
    upstreamNoticeEn:
      'Copyright (c) 2026 DeepSeek (MIT License). Official DeepSeek Harness Claude Code subagent adapter.',
  },
  {
    name: '@goodandready/dsh-ollama-cloud-provider',
    version: '0.1.43',
    category: 'upstream',
    source: 'npm',
    license: 'MIT',
    upstreamOwner: 'GooDAnDReaDY',
    upstreamRepository: 'https://github.com/GooDAnDReaDY/dsh-ollama-cloud-provider',
    distroRepository: 'https://github.com/ai-workspace-lab/dsh-ollama-cloud-provider',
    upstreamNoticeZh:
      'Copyright (c) 2026 GooDAnDReaDY（MIT License）。据上游 NOTICE 声明：结构与 Cordis 生命周期源自 @goodandready/dsh-opencode-provider（MIT），功能参考 @goodandready/dsh-clinebot 与 @mars-sea/dsh-commandcode-provider（MIT）；Ollama 为其各自所有者商标，本插件为非官方适配。',
    upstreamNoticeEn:
      'Copyright (c) 2026 GooDAnDReaDY (MIT License). Per upstream NOTICE: adapted from @goodandready/dsh-opencode-provider (MIT) and informed by @goodandready/dsh-clinebot & @mars-sea/dsh-commandcode-provider (MIT); Ollama is a trademark of its respective owner (unofficial plugin).',
  },
  {
    name: '@ai-workspace-lab/dsh-nvidia-cloud-provider',
    version: '0.1.39',
    category: 'upstream',
    source: 'workspace',
    license: 'MIT',
    upstreamOwner: 'GooDAnDReaDY / ai-workspace-lab',
    upstreamRepository: 'https://github.com/GooDAnDReaDY/dsh-ollama-cloud-provider',
    distroRepository: 'https://github.com/ai-workspace-lab/dsh-nvidia-cloud-provider',
    upstreamNoticeZh:
      'Copyright (c) 2026 ai-workspace-lab contributors（MIT License）。据 NOTICE 声明：基于 @goodandready/dsh-ollama-cloud-provider 与 @goodandready/dsh-opencode-provider（MIT，Copyright (c) 2026 GooDAnDReaDY / dsh-opencode-provider contributors）适配 NVIDIA NIM；NVIDIA 与 NVIDIA NIM 为 NVIDIA Corporation 商标，本插件为非官方适配。',
    upstreamNoticeEn:
      'Copyright (c) 2026 ai-workspace-lab contributors (MIT License). Per NOTICE: adapted for NVIDIA NIM from @goodandready/dsh-ollama-cloud-provider & @goodandready/dsh-opencode-provider (MIT, Copyright (c) 2026 GooDAnDReaDY / dsh-opencode-provider contributors); NVIDIA and NVIDIA NIM are trademarks of NVIDIA Corporation (unofficial plugin).',
  },
  {
    name: '@linxin666/dsh-client-ui-task-board',
    version: '0.4.26',
    category: 'upstream',
    source: 'npm',
    license: 'Apache-2.0',
    upstreamOwner: 'zhu1090093659 / linxin666',
    upstreamRepository: 'https://github.com/zhu1090093659/dsh-web',
    distroRepository: 'https://github.com/ai-workspace-lab/dsh-client-ui-task-board',
    upstreamNoticeZh:
      '遵循 Apache License 2.0（January 2004）开源授权。为 DSH 会话提供可视化任务看板界面。',
    upstreamNoticeEn:
      'Licensed under Apache License, Version 2.0 (January 2004). Provides the visual task board UI for DSH sessions.',
  },
  {
    name: '@nanmicoder/dsh-agent-teams',
    version: '0.1.34',
    category: 'upstream',
    source: 'npm',
    license: 'MIT',
    upstreamOwner: '程序员阿江 (Relakkes) / NanmiCoder',
    upstreamRepository: 'https://github.com/NanmiCoder/dsh-agent-teams',
    distroRepository: 'https://github.com/ai-workspace-lab/dsh-agent-teams',
    upstreamNoticeZh:
      'Copyright (c) 2026 程序员阿江 (Relakkes)（MIT License）。驱动多智能体团队编排与实时监控面板。',
    upstreamNoticeEn:
      'Copyright (c) 2026 Relakkes (NanmiCoder) (MIT License). Powers multi-agent team orchestration and live monitoring.',
  },
  {
    name: 'ds-harness-remote',
    version: '0.6.11',
    category: 'upstream',
    source: 'npm',
    license: 'MIT',
    upstreamOwner: 'liguobao & DSH Remote contributors',
    upstreamRepository: 'https://github.com/liguobao/ds-harness-remote',
    distroRepository: 'https://github.com/ai-workspace-lab/ds-harness-remote',
    upstreamNoticeZh:
      'Copyright (c) 2026 DSH Remote contributors（MIT License）。提供远程终端与多端控制通道支持。',
    upstreamNoticeEn:
      'Copyright (c) 2026 DSH Remote contributors (MIT License). Provides remote terminal and control channel capabilities.',
  },
  {
    name: 'dsh-better-sidebar',
    version: '0.35.1',
    category: 'upstream',
    source: 'npm',
    license: 'MIT',
    upstreamOwner: 'omdsh-dev / dsh-external',
    upstreamRepository: 'https://github.com/omdsh-dev/DSH-better-sidebar',
    distroRepository: 'https://github.com/ai-workspace-lab/DSH-better-sidebar',
    upstreamNoticeZh:
      'Copyright (c) 2026 dsh-external（MIT License）。提供增强侧边栏及底部/右侧扩展停靠标签页。',
    upstreamNoticeEn:
      'Copyright (c) 2026 dsh-external (MIT License). Provides enhanced sidebar tabs and bottom/right dock extensions.',
  },
  {
    name: 'dsh-chat-import',
    version: '0.26.10',
    category: 'upstream',
    source: 'npm',
    license: 'MIT',
    upstreamOwner: 'Nwflower & Scarlett',
    upstreamRepository: 'https://github.com/Nwflower/dsh-chat-import',
    distroRepository: 'https://github.com/ai-workspace-lab/dsh-chat-import',
    upstreamNoticeZh:
      'Copyright (c) 2026 Nwflower；Copyright (c) 2026 Scarlett（MIT License）。支持外部 AI 会话历史导入。',
    upstreamNoticeEn:
      'Copyright (c) 2026 Nwflower; Copyright (c) 2026 Scarlett (MIT License). Supports importing external AI chat histories.',
  },
  {
    name: 'dsh-deja',
    version: '0.25.6',
    category: 'upstream',
    source: 'npm',
    license: 'MIT',
    upstreamOwner: 'Vladislav Shulcz',
    upstreamRepository: 'https://github.com/vshulcz/deja-vu',
    distroRepository: 'https://github.com/ai-workspace-lab/dsh-deja',
    homepage: 'https://vshulcz.github.io/deja-vu/guide/memory-for-dsh.html',
    upstreamNoticeZh:
      'Copyright (c) 2026 Vladislav Shulcz（MIT License）。为 DSH 提供跨会话结构化记忆检索能力。',
    upstreamNoticeEn:
      'Copyright (c) 2026 Vladislav Shulcz (MIT License). Provides structured cross-session memory retrieval for DSH.',
  },
  {
    name: 'dsh-slack',
    version: '0.7.1',
    category: 'upstream',
    source: 'npm',
    license: 'MIT',
    upstreamOwner: 'STARDUSTLC666',
    upstreamRepository: 'https://github.com/STARDUSTLC666/dsh-slack',
    upstreamNoticeZh:
      'Copyright (c) 2026 STARDUSTLC666（MIT License）。提供 Slack Socket Mode 双向收件箱、原生 Markdown 通知、线程协同与健康诊断能力。',
    upstreamNoticeEn:
      'Copyright (c) 2026 STARDUSTLC666 (MIT License). Provides Slack Socket Mode inbox, native Markdown notifications, thread replies, and health diagnostics.',
  },

  // ── 3. XWorkmate Distro & First-Party Plugins (9) ───────────────────────────
  {
    name: '@ai-workspace-lab/dsh-xconnect-one',
    version: '0.1.0',
    category: 'distro',
    source: 'workspace',
    license: 'MIT',
    upstreamOwner: 'ai-workspace-xstream',
    upstreamRepository: 'https://github.com/ai-workspace-xstream/xconnect-one',
    upstreamNoticeZh:
      'MIT License。内置 XConnect-One 零信任组网连接插件（默认启用、用户可开关、不可移除）。',
    upstreamNoticeEn:
      'MIT License. Built-in XConnect-One zero-trust overlay remote connection plugin (default enabled, user-toggleable, non-removable).',
  },
  {
    name: '@ai-workspace-lab/dsh-connectors',
    version: '0.1.0',
    category: 'distro',
    source: 'workspace',
    license: 'MIT',
    upstreamOwner: 'ai-workspace-lab',
    upstreamRepository: 'https://github.com/ai-workspace-lab/dsh-connectors',
    upstreamNoticeZh:
      'MIT License。据 NOTICE 声明：插件骨架与 Cordis 生命周期参考 @goodandready/dsh-opencode-provider 与 @goodandready/dsh-ollama-cloud-provider（MIT，Copyright (c) 2026 GooDAnDReaDY / dsh-opencode-provider contributors）。',
    upstreamNoticeEn:
      'MIT License. Per NOTICE: Cordis lifecycle scaffolding references @goodandready/dsh-opencode-provider & @goodandready/dsh-ollama-cloud-provider (MIT, Copyright (c) 2026 GooDAnDReaDY / dsh-opencode-provider contributors).',
  },
  {
    name: '@ai-workspace-lab/dsh-subagent-antigravity',
    version: '0.1.0',
    category: 'distro',
    source: 'workspace',
    license: 'MIT',
    upstreamOwner: 'ai-workspace-lab',
    upstreamRepository: 'https://github.com/ai-workspace-lab/dsh-subagent-antigravity',
    upstreamNoticeZh:
      'Copyright (c) 2026 ai-workspace-lab（MIT License）。基于官方 Google Antigravity CLI（agy）无头模式的单次子智能体提供方。',
    upstreamNoticeEn:
      'Copyright (c) 2026 ai-workspace-lab (MIT License). One-shot Google Antigravity subagent provider over the official Antigravity CLI (agy).',
  },
  {
    name: '@ai-workspace-lab/dsh-browser-use-bundle',
    version: '1.0.0',
    category: 'distro',
    source: 'workspace',
    license: 'MIT',
    upstreamOwner: 'ai-workspace-lab / DeepSeek',
    upstreamRepository: 'https://github.com/ai-workspace-lab/deepseek-harness',
    upstreamNoticeZh:
      'MIT License。组合打包上游 DeepSeek Harness（Copyright (c) 2026 DeepSeek，MIT）的 browser-use、Playwright MCP 与 Chrome DevTools MCP 0.3.0-rc.1 组件。',
    upstreamNoticeEn:
      'MIT License. XWorkmate bundle overlay composing upstream DeepSeek Harness (Copyright (c) 2026 DeepSeek, MIT) browser-use, Playwright MCP, and Chrome DevTools MCP packages.',
  },
  {
    name: '@ai-workspace-lab/dsh-xworkmate-account',
    version: '0.1.0',
    category: 'distro',
    source: 'workspace',
    license: 'MIT',
    upstreamOwner: 'ai-workspace-lab',
    upstreamRepository: 'https://github.com/ai-workspace-lab/xworkmate-app',
    upstreamNoticeZh:
      'MIT License。提供 accounts.svc.plus 身份认证、TOTP MFA 与宿主凭据存储集成。',
    upstreamNoticeEn:
      'MIT License. Provides accounts.svc.plus authentication, TOTP MFA, and host credential store integration.',
  },
  {
    name: '@ai-workspace-lab/dsh-bridge-connector',
    version: '0.1.0',
    category: 'distro',
    source: 'workspace',
    license: 'MIT',
    upstreamOwner: 'ai-workspace-lab',
    upstreamRepository: 'https://github.com/ai-workspace-lab/xworkmate-app',
    upstreamNoticeZh:
      'MIT License。与 @ai-workspace-lab/dsh-xworkmate-account 凭据强绑定的统一 /acp/rpc 托管网桥连接器。',
    upstreamNoticeEn:
      'MIT License. Unified /acp/rpc managed bridge connector strictly bound to @ai-workspace-lab/dsh-xworkmate-account credentials.',
  },
  {
    name: '@ai-workspace-lab/dsh-profile-backup-rollback-and-cloud-sync',
    version: '0.1.0',
    category: 'distro',
    source: 'workspace',
    license: 'MIT',
    upstreamOwner: 'ai-workspace-lab',
    upstreamRepository: 'https://github.com/ai-workspace-lab/dsh-profile-backup-rollback-and-cloud-sync',
    upstreamNoticeZh:
      'MIT License。提供脱敏 Profile 快照备份、插件列表与版本导入导出、LKG 状态回滚及跨平台多账号云同步编排。',
    upstreamNoticeEn:
      'MIT License. Provides zero-secret profile snapshot backup, plugin list/version import-export, LKG state rollback, and multi-account cloud sync orchestration.',
  },
  {
    name: '@ai-workspace-lab/xworkmate-ui',
    version: '1.2.0',
    category: 'distro',
    source: 'workspace',
    license: 'Apache-2.0',
    upstreamOwner: 'ai-workspace-lab',
    upstreamRepository: 'https://github.com/ai-workspace-lab/xworkmate-app',
    upstreamNoticeZh:
      'Apache License 2.0。提供 XWorkmate 品牌标识、明暗主题 Token 与本「关于 / 开源声明与协议」设置页。',
    upstreamNoticeEn:
      'Apache License 2.0. Provides XWorkmate brand identity, light/dark theme tokens, and this Settings About & Attributions page.',
  },
])

/**
 * Filter `DISTRO_PLUGIN_ATTRIBUTIONS` by category and free-text query across package
 * name, SPDX license, upstream owner, and localized upstream notices.
 */
export function filterPluginAttributions(
  items: readonly DistroPluginAttribution[],
  options: {
    readonly category?: 'all' | DistroPluginCategory
    readonly query?: string
  } = {},
): DistroPluginAttribution[] {
  const category = options.category ?? 'all'
  const q = (options.query ?? '').trim().toLowerCase()

  return items.filter((item) => {
    if (category !== 'all' && item.category !== category) {
      return false
    }
    if (!q) {
      return true
    }
    return (
      item.name.toLowerCase().includes(q) ||
      item.license.toLowerCase().includes(q) ||
      item.upstreamOwner.toLowerCase().includes(q) ||
      item.upstreamNoticeZh.toLowerCase().includes(q) ||
      item.upstreamNoticeEn.toLowerCase().includes(q) ||
      item.upstreamRepository.toLowerCase().includes(q)
    )
  })
}
