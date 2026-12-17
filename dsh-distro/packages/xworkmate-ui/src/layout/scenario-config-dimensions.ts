/**
 * Pure domain types, curated 7-dimension presets (aligned with Beakro's
 * Knowledge Base, Automation, Task Ingestion, Skills, MCP Services, Message
 * Channels, and Agent Collaboration model), JSON normalizers, search term
 * extractors, and session attachment formatters for XWorkmate Scenario Catalog.
 */

export interface AgentTeamKnowledgeBaseRef {
  readonly id: string
  readonly labelZh: string
  readonly labelEn: string
  readonly sourceHint: string
  readonly scope?: 'local' | 'cloud' | 'shared'
  readonly readOnly?: boolean
}

export interface AgentTeamAutomationSpec {
  readonly id: string
  readonly labelZh: string
  readonly labelEn: string
  readonly schedule: string
  readonly owner?: 'beakro' | 'xworkmate' | 'shared'
  readonly mode?: 'read-only' | 'human-gated'
}

export type TaskIngestionTriggerType = 'alert' | 'mention' | 'webhook' | 'poll' | 'manual'

export interface AgentTeamTaskIngestionRef {
  readonly id: string
  readonly labelZh: string
  readonly labelEn: string
  readonly source: string
  readonly triggerType: TaskIngestionTriggerType
  readonly targetHint?: string
}

export interface AgentTeamMcpServiceRef {
  readonly id: string
  readonly label: string
  readonly endpoint: string
  readonly authRef?: string
  readonly readOnly?: boolean
  readonly required?: boolean
}

export type MessageChannelProvider = 'slack' | 'beakro' | 'webhook' | 'dsh'

export interface AgentTeamMessageChannelRef {
  readonly id: string
  readonly labelZh: string
  readonly labelEn: string
  readonly provider: MessageChannelProvider
  readonly target: string
  readonly botIdentity?: string
  readonly mode?: string
  readonly authRef?: string
}

export interface AgentTeamCollaborationSpec {
  readonly topologyZh: string
  readonly topologyEn: string
  readonly threadIsolation?: boolean
  readonly mentionOnly?: boolean
  readonly maxBotRelays?: number
  readonly approvalGateZh?: string
  readonly approvalGateEn?: string
  readonly offlineDegradationZh?: string
  readonly offlineDegradationEn?: string
}

export interface AgentTeamScenarioConfigDimensions {
  readonly knowledgeBases?: readonly AgentTeamKnowledgeBaseRef[]
  readonly automations?: readonly AgentTeamAutomationSpec[]
  readonly taskIngestions?: readonly AgentTeamTaskIngestionRef[]
  readonly mcpServices?: readonly AgentTeamMcpServiceRef[]
  readonly messageChannels?: readonly AgentTeamMessageChannelRef[]
  readonly collaboration?: AgentTeamCollaborationSpec
}

export const CURATED_SCENARIO_CONFIG_DIMENSIONS: Readonly<
  Record<string, AgentTeamScenarioConfigDimensions>
> = Object.freeze({
  'sre-closed-loop': {
    knowledgeBases: [
      {
        id: 'sre-slo-runbooks',
        labelZh: 'SLO 与故障排障手册',
        labelEn: 'SLO & Incident Runbooks',
        sourceHint: 'observability.svc.plus/runbooks',
        scope: 'shared',
        readOnly: true,
      },
      {
        id: 'deja-sre-history',
        labelZh: '/deja 历史根因与变更记录',
        labelEn: '/deja RCA & Change History',
        sourceHint: 'dsh-deja',
        scope: 'local',
        readOnly: false,
      },
    ],
    automations: [
      {
        id: 'sre-post-deploy-verify',
        labelZh: '发布后 15 分钟回归巡检',
        labelEn: '15m Post-Deploy Verification',
        schedule: '*/15 * * * *',
        owner: 'xworkmate',
        mode: 'read-only',
      },
    ],
    taskIngestions: [
      {
        id: 'owl-incident-alert',
        labelZh: '观测云 P1/P2 告警聚合',
        labelEn: 'Guance P1/P2 Alert Triage',
        source: 'Beakro / Owl',
        triggerType: 'alert',
        targetHint: 'Inspector',
      },
      {
        id: 'alertmanager-webhook',
        labelZh: 'Alertmanager 异常事件接入',
        labelEn: 'Alertmanager Alert Ingestion',
        source: 'VictoriaMetrics / Alertmanager',
        triggerType: 'webhook',
      },
    ],
    mcpServices: [
      {
        id: 'dsh-connector-owl',
        label: '观测云 Owl',
        endpoint: 'https://beakro.guance.com/',
        authRef: 'Vault KV v2',
        readOnly: true,
        required: true,
      },
      {
        id: 'dsh-connector-otel-prom',
        label: 'VictoriaMetrics / PromQL',
        endpoint: 'dsh-connector-otel-prom',
        authRef: 'Vault KV v2',
        readOnly: true,
      },
    ],
    messageChannels: [
      {
        id: 'dsh-sre-thread',
        labelZh: 'XWorkmate 会话 + Slack #finops',
        labelEn: 'XWorkmate Session + Slack #finops',
        provider: 'slack',
        target: '#finops',
        botIdentity: '@XWorkmate FinOps',
        mode: 'Socket Mode (dsh-slack)',
        authRef: 'DSH_SLACK_TOKEN',
      },
    ],
    collaboration: {
      topologyZh: 'Inspector (只读采集) -> Triage (根因定位) -> Fixer (worktree 补丁) -> Gatekeeper (人工放行)',
      topologyEn: 'Inspector (Read-Only) -> Triage (RCA) -> Fixer (Worktree Patch) -> Gatekeeper (Human Gate)',
      threadIsolation: true,
      mentionOnly: true,
      maxBotRelays: 4,
      approvalGateZh: '合入主干或发布生产前必须人工确认回滚与回归证据',
      approvalGateEn: 'Human approval required with rollback and regression evidence before merge/prod rollout',
    },
  },
  'daily-briefing-cron': {
    knowledgeBases: [
      {
        id: 'daily-baseline-kpis',
        labelZh: '核心服务 SLI 基线档案',
        labelEn: 'Core Service SLI Baselines',
        sourceHint: 'observability.svc.plus/slo',
        scope: 'cloud',
        readOnly: true,
      },
    ],
    automations: [
      {
        id: 'daily-0900-briefing',
        labelZh: '每日早间 09:00 服务健康晨报',
        labelEn: 'Daily 09:00 Health Briefing',
        schedule: '0 9 * * *',
        owner: 'beakro',
        mode: 'read-only',
      },
    ],
    taskIngestions: [
      {
        id: 'overnight-deploy-poll',
        labelZh: '昨夜发布与告警增量拉取',
        labelEn: 'Overnight Deploy & Alert Delta',
        source: 'Beakro + dsh-deja',
        triggerType: 'poll',
      },
    ],
    mcpServices: [
      {
        id: 'dsh-connector-owl',
        label: '观测云 Owl',
        endpoint: 'https://beakro.guance.com/',
        authRef: 'Vault KV v2',
        readOnly: true,
        required: true,
      },
      {
        id: 'dsh-connector-otel-prom',
        label: 'OTel / Prometheus',
        endpoint: 'dsh-connector-otel-prom',
        authRef: 'Vault KV v2',
        readOnly: true,
      },
    ],
    messageChannels: [
      {
        id: 'slack-ops-briefing',
        labelZh: 'Slack #finops 晨报投递通道',
        labelEn: 'Slack #finops Morning Briefing Channel',
        provider: 'slack',
        target: '#finops',
        botIdentity: '@XWorkmate FinOps',
        mode: 'Socket Mode (dsh-slack)',
        authRef: 'DSH_SLACK_TOKEN',
      },
    ],
    collaboration: {
      topologyZh: 'Collector -> Diff-Analyst -> Briefer（全链路只读巡检）',
      topologyEn: 'Collector -> Diff-Analyst -> Briefer (Read-only patrol)',
      threadIsolation: true,
      mentionOnly: false,
      maxBotRelays: 2,
    },
  },
  'multi-repo-pr-review': {
    knowledgeBases: [
      {
        id: 'repo-agents-standards',
        labelZh: '多仓 AGENTS.md 与安全基线',
        labelEn: 'Multi-Repo AGENTS.md & Security Baseline',
        sourceHint: 'xworkmate-app/AGENTS.md',
        scope: 'local',
        readOnly: true,
      },
    ],
    automations: [
      {
        id: 'pr-gate-audit',
        labelZh: 'PR 变更合入前人工触发评审',
        labelEn: 'Pre-Merge PR Audit Gate',
        schedule: 'manual',
        owner: 'xworkmate',
        mode: 'human-gated',
      },
    ],
    taskIngestions: [
      {
        id: 'github-pr-events',
        labelZh: 'GitHub PR Diff 与 CI 状态接入',
        labelEn: 'GitHub PR Diff & CI Status',
        source: 'dsh-connectors (GitHub)',
        triggerType: 'manual',
      },
    ],
    mcpServices: [
      {
        id: 'github-mcp',
        label: 'GitHub MCP',
        endpoint: 'https://api.githubcopilot.com/mcp/',
        authRef: 'GITHUB_TOKEN / OIDC',
        readOnly: true,
        required: true,
      },
    ],
    messageChannels: [
      {
        id: 'dsh-pr-review-thread',
        labelZh: 'XWorkmate PR 评审会话',
        labelEn: 'XWorkmate PR Review Session',
        provider: 'dsh',
        target: 'xworkmate-session',
        mode: 'Local / Bridge /acp/rpc',
      },
    ],
    collaboration: {
      topologyZh: 'Diff-Reviewer + Sec-Auditor + Test-Verifier -> Release-Gate (人工放行)',
      topologyEn: 'Diff-Reviewer + Sec-Auditor + Test-Verifier -> Release-Gate (Human Gate)',
      threadIsolation: true,
      maxBotRelays: 3,
      approvalGateZh: 'P0/P1 安全与回归测试全绿后人工确认合入',
      approvalGateEn: 'Human sign-off required after P0/P1 security and test checks pass',
    },
  },
  'indie-content-factory': {
    knowledgeBases: [
      {
        id: 'engineering-notes-deja',
        labelZh: '真实排障日志与 /deja 决策素材库',
        labelEn: 'Verified Logs & /deja Evidence Base',
        sourceHint: 'docs + dsh-deja',
        scope: 'local',
        readOnly: true,
      },
    ],
    automations: [
      {
        id: 'weekly-content-digest',
        labelZh: '每周工程实战素材汇总',
        labelEn: 'Weekly Engineering Digest',
        schedule: '0 18 * * 5',
        owner: 'xworkmate',
        mode: 'human-gated',
      },
    ],
    taskIngestions: [
      {
        id: 'session-evidence-import',
        labelZh: '手工导入会话日志与截图',
        labelEn: 'Manual Session Logs & Screenshots',
        source: 'Local Workspace / docs',
        triggerType: 'manual',
      },
    ],
    mcpServices: [
      {
        id: 'dsh-workbench-analytics',
        label: '工作台实验指标统计',
        endpoint: 'dsh-workbench-analytics',
        readOnly: true,
      },
    ],
    messageChannels: [
      {
        id: 'dsh-editorial-review',
        labelZh: 'XWorkmate 审稿工作台',
        labelEn: 'XWorkmate Editorial Review',
        provider: 'dsh',
        target: 'xworkmate-session',
      },
    ],
    collaboration: {
      topologyZh: 'Evidence-Miner -> Tech-Writer + Social-Editor -> Fact-Checker (人工终审)',
      topologyEn: 'Evidence-Miner -> Tech-Writer + Social-Editor -> Fact-Checker (Human Review)',
      threadIsolation: true,
      approvalGateZh: '逐条核对真实路径与实验数据后再发布',
      approvalGateEn: 'Verify every file path and benchmark before publishing',
    },
  },
  'data-reconciliation-clean': {
    knowledgeBases: [
      {
        id: 'reconcile-schema-dict',
        labelZh: '账单与日志字段映射字典',
        labelEn: 'Billing & Log Schema Dictionary',
        sourceHint: 'workspace-data/schemas',
        scope: 'local',
        readOnly: true,
      },
    ],
    automations: [
      {
        id: 'batch-reconcile-run',
        labelZh: '按批次非破坏性清洗对账',
        labelEn: 'Non-Destructive Batch Reconciliation',
        schedule: 'manual',
        owner: 'xworkmate',
        mode: 'read-only',
      },
    ],
    taskIngestions: [
      {
        id: 'local-csv-json-drop',
        labelZh: '本地 CSV / JSON / 日志文件目录',
        labelEn: 'Local CSV / JSON / Log Files',
        source: 'workspace-data',
        triggerType: 'manual',
      },
    ],
    mcpServices: [
      {
        id: 'dsh-task-board-mcp',
        label: 'Task Board 对账任务面板',
        endpoint: 'dsh-client-ui-task-board',
        readOnly: false,
      },
    ],
    messageChannels: [
      {
        id: 'dsh-data-audit',
        labelZh: 'XWorkmate 对账单输出',
        labelEn: 'XWorkmate Audit Output',
        provider: 'dsh',
        target: 'staging-output',
      },
    ],
    collaboration: {
      topologyZh: 'Parser (只读扫描) -> Normalizer (幂等脚本) -> Reconciler (差异核对)',
      topologyEn: 'Parser (Read-Only) -> Normalizer (Idempotent Script) -> Reconciler (Audit)',
      threadIsolation: true,
    },
  },
  'ecosystem-competitor-research': {
    knowledgeBases: [
      {
        id: 'architecture-adrs',
        labelZh: '内部架构 ADR 与插槽契约',
        labelEn: 'Architecture ADRs & Slot Contracts',
        sourceHint: 'docs/architecture',
        scope: 'local',
        readOnly: true,
      },
    ],
    automations: [
      {
        id: 'ecosystem-watch',
        labelZh: '按需竞品与开源生态调研',
        labelEn: 'On-Demand Ecosystem Research',
        schedule: 'manual',
        owner: 'xworkmate',
        mode: 'read-only',
      },
    ],
    taskIngestions: [
      {
        id: 'browser-research-targets',
        labelZh: '目标网站与文档链接采集',
        labelEn: 'Target Docs & Web Apps',
        source: 'dsh-browser-use-bundle',
        triggerType: 'manual',
      },
    ],
    mcpServices: [
      {
        id: 'playwright-mcp',
        label: 'Playwright MCP (Headless)',
        endpoint: 'dsh-experimental-browser-use-playwright-mcp',
        readOnly: true,
      },
    ],
    messageChannels: [
      {
        id: 'dsh-research-report',
        labelZh: 'XWorkmate 调研输出文档',
        labelEn: 'XWorkmate Research Output',
        provider: 'dsh',
        target: 'docs',
      },
    ],
    collaboration: {
      topologyZh: 'Scout-Product + Scout-Tech (并行采编) -> Synthesizer (矩阵综合)',
      topologyEn: 'Scout-Product + Scout-Tech (Parallel) -> Synthesizer (Matrix)',
      threadIsolation: true,
    },
  },
  'multi-platform-release-loop': {
    knowledgeBases: [
      {
        id: 'release-compliance-checklist',
        labelZh: '三端商店合规与 Fastforge 发布手册',
        labelEn: '3-Store Compliance & Fastforge Playbook',
        sourceHint: 'docs/README_TESTING.md',
        scope: 'local',
        readOnly: true,
      },
    ],
    automations: [
      {
        id: 'release-tag-pipeline',
        labelZh: '版本发布人工触发五端构建',
        labelEn: 'Human-Triggered 5-Platform Release',
        schedule: 'manual',
        owner: 'xworkmate',
        mode: 'human-gated',
      },
    ],
    taskIngestions: [
      {
        id: 'git-release-branch',
        labelZh: 'Release 分支与分发目录状态',
        labelEn: 'Release Branch & Distribution Catalog',
        source: 'dsh-release-agent-loop',
        triggerType: 'manual',
      },
    ],
    mcpServices: [
      {
        id: 'github-release-mcp',
        label: 'GitHub Releases / Actions MCP',
        endpoint: 'https://api.githubcopilot.com/mcp/',
        authRef: 'GITHUB_TOKEN / OIDC',
        readOnly: false,
        required: true,
      },
    ],
    messageChannels: [
      {
        id: 'slack-release-gate',
        labelZh: 'Slack #finops 审批播报',
        labelEn: 'Slack #finops Approval Broadcast',
        provider: 'slack',
        target: '#finops',
        botIdentity: '@XWorkmate FinOps',
        mode: 'Socket Mode (dsh-slack)',
        authRef: 'DSH_SLACK_TOKEN',
      },
    ],
    collaboration: {
      topologyZh: 'Preflight -> Builder (Mac/Linux/Win 并行) -> QA-Compliance -> Publisher (人工闸门)',
      topologyEn: 'Preflight -> Builder (Mac/Linux/Win) -> QA-Compliance -> Publisher (Human Gate)',
      threadIsolation: true,
      maxBotRelays: 4,
      approvalGateZh: '停在 awaiting_human_approval 等待人工确认后提交 Distribution PR',
      approvalGateEn: 'Pause at awaiting_human_approval before opening Distribution PR',
    },
  },
  'finops-cost-governance': {
    knowledgeBases: [
      {
        id: 'finops-cost-spec',
        labelZh: 'FinOps 成本口径与分摊规范',
        labelEn: 'FinOps Cost Attribution Spec',
        sourceHint: 'docs/finops/cost-attribution-spec.md',
        scope: 'shared',
        readOnly: true,
      },
      {
        id: 'aws-cur2-schema',
        labelZh: 'AWS CUR 2.0 / Athena 口径手册',
        labelEn: 'AWS CUR 2.0 / Athena Schema',
        sourceHint: 'opencost.cur2',
        scope: 'cloud',
        readOnly: true,
      },
      {
        id: 'deja-finops-memory',
        labelZh: '/deja 历史成本优化与审批决策库',
        labelEn: '/deja Cost Optimization & Sign-Off Memory',
        sourceHint: 'dsh-deja',
        scope: 'local',
        readOnly: false,
      },
    ],
    automations: [
      {
        id: 'finops-daily-patrol',
        labelZh: '每日多云成本与账单异常巡检',
        labelEn: 'Daily Multi-Cloud Cost Patrol',
        schedule: '0 9 * * *',
        owner: 'beakro',
        mode: 'read-only',
      },
      {
        id: 'finops-weekly-idle-audit',
        labelZh: '每周闲置资源 & 快照清理草案',
        labelEn: 'Weekly Idle Resource & Snapshot Drafts',
        schedule: '0 10 * * 1',
        owner: 'xworkmate',
        mode: 'human-gated',
      },
    ],
    taskIngestions: [
      {
        id: 'guance-billing-alert',
        labelZh: '观测云账单/预算超限告警',
        labelEn: 'Guance Billing & Budget Alert',
        source: 'Beakro / Guance',
        triggerType: 'alert',
        targetHint: '@finops-guance',
      },
      {
        id: 'slack-finops-mention',
        labelZh: 'Slack #finops @mention 线程触发',
        labelEn: 'Slack #finops @mention Thread Trigger',
        source: 'dsh-slack Socket Mode',
        triggerType: 'mention',
        targetHint: '#finops',
      },
      {
        id: 'opencost-anomaly-delta',
        labelZh: 'OpenCost 日环比成本激增事件',
        labelEn: 'OpenCost Daily Cost Spike Event',
        source: 'opencost.svc.plus',
        triggerType: 'poll',
      },
    ],
    mcpServices: [
      {
        id: 'opencost-homelab',
        label: 'OpenCost Homelab MCP',
        endpoint: 'https://opencost.svc.plus/mcp',
        authRef: 'Vault BasicAuth',
        readOnly: true,
        required: true,
      },
      {
        id: 'obsy-agent-teams',
        label: 'Beakro / Guance obsyAgentTeams MCP',
        endpoint: 'https://agent-api.guance.com/mcp',
        authRef: 'Vault Bearer (wksp_78ae5d1bc6e643d246c7592873f1b68c)',
        readOnly: true,
        required: true,
      },
      {
        id: 'dsh-connector-owl',
        label: '观测云 Owl MCP',
        endpoint: 'https://beakro.guance.com/',
        authRef: 'Vault KV v2',
        readOnly: true,
        required: true,
      },
      {
        id: 'dsh-connector-otel-prom',
        label: 'VictoriaMetrics / PromQL MCP',
        endpoint: 'dsh-connector-otel-prom',
        authRef: 'Vault KV v2',
        readOnly: true,
      },
      {
        id: 'aws-athena-cur2',
        label: 'AWS Athena (opencost.cur2)',
        endpoint: 'athena://opencost.cur2',
        authRef: 'AWS OIDC ReadOnly',
        readOnly: true,
      },
      {
        id: 'vault-server',
        label: 'HashiCorp Vault 凭据面',
        endpoint: 'https://vault.svc.plus',
        authRef: 'VAULT_TOKEN',
        readOnly: true,
        required: true,
      },
    ],
    messageChannels: [
      {
        id: 'slack-finops-guance',
        labelZh: 'Slack #finops（可选 · 观测云 7×24 告警与只读排查）',
        labelEn: 'Slack #finops (Optional · Beakro 24x7 Alerts)',
        provider: 'beakro',
        target: '#finops (C0CS9HY21HQ)',
        botIdentity: '@finops-guance',
        mode: '可选 · Beakro 消息渠道',
        authRef: '独立 Bot Token（可选）',
      },
      {
        id: 'slack-finops-agy',
        labelZh: 'Slack #finops（可选 · XWorkmate / OpenCost / PR）',
        labelEn: 'Slack #finops (Optional · XWorkmate / OpenCost)',
        provider: 'slack',
        target: '#finops (C0CS9HY21HQ)',
        botIdentity: '@finops-agy',
        mode: '可选 · Socket Mode (dsh-slack)',
        authRef: 'DSH_SLACK_TOKEN / DSH_SLACK_APP_TOKEN（可选）',
      },
      {
        id: 'slack-finops-gpt',
        labelZh: 'Slack #finops（可选 · 多云成本归因与决策）',
        labelEn: 'Slack #finops (Optional · Multi-Cloud Cost Attribution)',
        provider: 'slack',
        target: '#finops (C0CS9HY21HQ)',
        botIdentity: '@finops-gpt',
        mode: '可选 · 同频道 @mention 协同',
        authRef: '独立 Bot App / Vault 注入（可选）',
      },
      {
        id: 'slack-finops-grok-build',
        labelZh: 'Slack #finops（可选 · 脚本 / IaC / Lifecycle 草案）',
        labelEn: 'Slack #finops (Optional · Scripts / IaC Drafts)',
        provider: 'slack',
        target: '#finops (C0CS9HY21HQ)',
        botIdentity: '@finops-grok-build',
        mode: '可选 · 同频道 @mention 协同',
        authRef: '独立 Bot App / Vault 注入（可选）',
      },
    ],
    collaboration: {
      topologyZh:
        '全部 4 个 Bot 共用 #finops 频道（仅 @mention 响应 + 单 Thread 隔离 + 接力上限 ≤ 3）：Beakro 云端只读 (@finops-guance) -> XWorkmate 本地对账/草案 (@finops-agy / @finops-gpt / @finops-grok-build) -> 人工放行',
      topologyEn:
        'All 4 bots share #finops (@mention-only + single-Thread isolation + relay cap <= 3): Beakro Cloud Read-Only (@finops-guance) -> XWorkmate Reconciliation/Drafts (@finops-agy / @finops-gpt / @finops-grok-build) -> Human Gate',
      threadIsolation: true,
      mentionOnly: true,
      maxBotRelays: 3,
      approvalGateZh: 'Slack #finops Thread 发起确认 -> 回流 XWorkmate 人工放行后再改 Lifecycle / 合 PR',
      approvalGateEn:
        'Request confirmation in Slack #finops thread -> execute Lifecycle/PR writes only after XWorkmate human sign-off',
      offlineDegradationZh:
        'Mac Home-Lab 离线时由 Beakro 保持云端告警与账单只读分析，并显式标注本地执行缺口',
      offlineDegradationEn:
        'When Mac Home-Lab is offline, Beakro maintains cloud read-only alerts/cost analysis and flags local execution gaps',
    },
  },
  'web-growth-seo-ads-loop': {
    knowledgeBases: [
      {
        id: 'growth-seo-geo-specs',
        labelZh: '多域 SEO / AEO / GEO 与 AI 爬虫治理规范',
        labelEn: 'Multi-Domain SEO / AEO / GEO & AI Bot Specs',
        sourceHint: 'multi-domain-seo-geo-ai-bot-governance',
        scope: 'shared',
        readOnly: true,
      },
      {
        id: 'growth-ads-compliance-guide',
        labelZh: '官网改版与多平台广告合规手册',
        labelEn: 'Web Redesign & Multi-Platform Ads Compliance Guide',
        sourceHint: 'paid-ads-platform-onboarding',
        scope: 'shared',
        readOnly: true,
      },
      {
        id: 'deja-growth-history',
        labelZh: '/deja 历史增长实验、文案与投放复盘库',
        labelEn: '/deja Growth Experiments & Attribution History',
        sourceHint: 'dsh-deja',
        scope: 'local',
        readOnly: false,
      },
    ],
    automations: [
      {
        id: 'growth-weekly-visibility-patrol',
        labelZh: '每周多域 SEO / AEO / GEO 与 AI 爬虫策略巡检',
        labelEn: 'Weekly Multi-Domain SEO/AEO/GEO & AI Bot Patrol',
        schedule: '0 9 * * 1',
        owner: 'xworkmate',
        mode: 'read-only',
      },
      {
        id: 'growth-weekly-ads-attribution-audit',
        labelZh: '每周广告浪费预算、GA4/GTM 转化归因审计',
        labelEn: 'Weekly Ads Wasted Spend & GA4/GTM Attribution Audit',
        schedule: '0 10 * * 3',
        owner: 'xworkmate',
        mode: 'read-only',
      },
      {
        id: 'growth-gated-rollout',
        labelZh: '人工触发 PR 合入 / WAF / DNS / 金丝雀灰度发布',
        labelEn: 'Human-Triggered PR Merge / WAF / DNS / Canary Rollout',
        schedule: 'manual',
        owner: 'shared',
        mode: 'human-gated',
      },
    ],
    taskIngestions: [
      {
        id: 'gsc-sitemap-index-alert',
        labelZh: 'GSC / Sitemap 索引异常与 AI 爬虫阻断告警',
        labelEn: 'GSC / Sitemap Index & AI Crawler Block Alert',
        source: 'Search Console / Edge Probe',
        triggerType: 'alert',
        targetHint: 'visibility-ads-auditor',
      },
      {
        id: 'ads-policy-tracking-poll',
        labelZh: '多平台广告政策、像素与归因偏差轮询',
        labelEn: 'Ads Policy, Pixel & Attribution Drift Poll',
        source: 'Adspirer / GA4 / GTM',
        triggerType: 'poll',
        targetHint: 'visibility-ads-auditor',
      },
      {
        id: 'manual-growth-campaign-brief',
        labelZh: '人工发起官网改版或增长投放战役 Brief',
        labelEn: 'Manual Website Redesign or Growth Campaign Brief',
        source: 'XWorkmate Growth Brief',
        triggerType: 'manual',
        targetHint: 'web-product-architect',
      },
    ],
    mcpServices: [
      {
        id: 'chrome-devtools-mcp',
        label: 'Chrome DevTools MCP',
        endpoint: 'npx -y chrome-devtools-mcp@latest',
        authRef: 'Local Browser (Zero Token)',
        readOnly: false,
        required: true,
      },
      {
        id: 'whywontai',
        label: "Why Won't AI MCP (可选 Freemium)",
        endpoint: 'https://mcp.whywontai.com/',
        authRef: 'Freemium / Optional OAuth',
        readOnly: true,
        required: false,
      },
      {
        id: 'adspirer-analytics',
        label: 'Adspirer Analytics MCP (可选 Freemium)',
        endpoint: 'https://mcp.adspirer.com/analytics',
        authRef: 'Freemium / Optional OAuth',
        readOnly: true,
        required: false,
      },
      {
        id: 'semrush',
        label: 'Semrush MCP (可选商业订阅)',
        endpoint: 'https://mcp.semrush.com/antigravity/v2/mcp',
        authRef: 'Commercial Subscription / Optional OAuth',
        readOnly: true,
        required: false,
      },
    ],
    messageChannels: [
      {
        id: 'dsh-growth-thread',
        labelZh: 'XWorkmate 官网增长闭环主会话 Thread',
        labelEn: 'XWorkmate Web Growth Loop Thread',
        provider: 'dsh',
        target: '#growth-loop',
        botIdentity: '@Growth-Captain',
        mode: 'Local Session Thread',
      },
      {
        id: 'slack-growth-gate',
        labelZh: 'Slack #growth-ops（可选 · Socket Mode 审批留痕）',
        labelEn: 'Slack #growth-ops (Optional · Socket Mode Approval)',
        provider: 'slack',
        target: '#growth-ops',
        botIdentity: '@XWorkmate Growth',
        mode: '可选 · Socket Mode (dsh-slack)',
        authRef: 'DSH_SLACK_TOKEN（可选）',
      },
    ],
    collaboration: {
      topologyZh:
        'visibility-ads-auditor (只读基线审计) -> web-product-architect (向导式改版原型) -> frontend-seo-builder (worktree 实现与校验) -> release-gatekeeper (合规验收与人工闸门)',
      topologyEn:
        'visibility-ads-auditor (Read-Only Baseline) -> web-product-architect (Guided Redesign Prototype) -> frontend-seo-builder (Worktree Build & Verify) -> release-gatekeeper (Compliance & Human Gate)',
      threadIsolation: true,
      mentionOnly: true,
      maxBotRelays: 4,
      approvalGateZh:
        '合并 PR、发布 Cloudflare WAF / AI Bot 规则、切换 DNS 与推进生产 Flagger Canary 前必须停在人工审批闸门',
      approvalGateEn:
        'Pause at human approval gate before PR merge, Cloudflare WAF / AI bot publish, DNS cutover, or prod Flagger Canary promotion',
      offlineDegradationZh:
        '当可选远程 MCP（whywontai / adspirer-analytics / semrush）未鉴权或离线时，自动降级为本地 curl / Googlebot User-Agent 探测、robots.txt/sitemap.xml/llms.txt 解析及 Chrome DevTools 本地静态预览审计',
      offlineDegradationEn:
        'When optional remote MCPs (whywontai / adspirer-analytics / semrush) are unauthenticated or offline, degrade cleanly to local curl / Googlebot UA probes, robots.txt / sitemap.xml / llms.txt parsing, and Chrome DevTools static preview audits',
    },
  },
})

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeKnowledgeBaseRef(raw: unknown, index: number): AgentTeamKnowledgeBaseRef | null {
  if (typeof raw === 'string') {
    const sourceHint = raw.trim()
    if (!sourceHint) return null
    return { id: `kb-${index + 1}`, labelZh: sourceHint, labelEn: sourceHint, sourceHint }
  }
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const sourceHint = str(r.sourceHint) || str(r.id)
  const labelZh = str(r.labelZh) || str(r.labelEn) || sourceHint
  if (!labelZh) return null
  const labelEn = str(r.labelEn) || labelZh
  const id = str(r.id) || `kb-${index + 1}`
  const scopeRaw = str(r.scope)
  const scope = scopeRaw === 'local' || scopeRaw === 'cloud' || scopeRaw === 'shared' ? scopeRaw : undefined
  return {
    id,
    labelZh,
    labelEn,
    sourceHint: sourceHint || id,
    ...(scope ? { scope } : {}),
    ...(typeof r.readOnly === 'boolean' ? { readOnly: r.readOnly } : {}),
  }
}

function normalizeAutomationSpec(raw: unknown, index: number): AgentTeamAutomationSpec | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const labelZh = str(r.labelZh) || str(r.labelEn) || str(r.id)
  if (!labelZh) return null
  const labelEn = str(r.labelEn) || labelZh
  const schedule = str(r.schedule) || 'manual'
  const id = str(r.id) || `auto-${index + 1}`
  const ownerRaw = str(r.owner)
  const owner = ownerRaw === 'beakro' || ownerRaw === 'xworkmate' || ownerRaw === 'shared' ? ownerRaw : undefined
  const modeRaw = str(r.mode)
  const mode = modeRaw === 'read-only' || modeRaw === 'human-gated' ? modeRaw : undefined
  return {
    id,
    labelZh,
    labelEn,
    schedule,
    ...(owner ? { owner } : {}),
    ...(mode ? { mode } : {}),
  }
}

function normalizeTaskIngestionRef(raw: unknown, index: number): AgentTeamTaskIngestionRef | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const labelZh = str(r.labelZh) || str(r.labelEn) || str(r.id)
  const source = str(r.source)
  if (!labelZh || !source) return null
  const labelEn = str(r.labelEn) || labelZh
  const id = str(r.id) || `ingest-${index + 1}`
  const trigRaw = str(r.triggerType)
  const triggerType: TaskIngestionTriggerType =
    trigRaw === 'alert' || trigRaw === 'mention' || trigRaw === 'webhook' || trigRaw === 'poll' || trigRaw === 'manual'
      ? trigRaw
      : 'manual'
  const targetHint = str(r.targetHint)
  return {
    id,
    labelZh,
    labelEn,
    source,
    triggerType,
    ...(targetHint ? { targetHint } : {}),
  }
}

function normalizeMcpServiceRef(raw: unknown, index: number): AgentTeamMcpServiceRef | null {
  if (typeof raw === 'string') {
    const endpoint = raw.trim()
    if (!endpoint) return null
    return { id: `mcp-${index + 1}`, label: endpoint, endpoint }
  }
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const endpoint = str(r.endpoint) || str(r.id)
  const label = str(r.label) || str(r.id) || endpoint
  if (!endpoint || !label) return null
  const id = str(r.id) || `mcp-${index + 1}`
  const authRef = str(r.authRef)
  return {
    id,
    label,
    endpoint,
    ...(authRef ? { authRef } : {}),
    ...(typeof r.readOnly === 'boolean' ? { readOnly: r.readOnly } : {}),
    ...(r.required === true ? { required: true } : {}),
  }
}

function normalizeMessageChannelRef(raw: unknown, index: number): AgentTeamMessageChannelRef | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const target = str(r.target)
  const labelZh = str(r.labelZh) || str(r.labelEn) || target || str(r.id)
  if (!labelZh || !target) return null
  const labelEn = str(r.labelEn) || labelZh
  const id = str(r.id) || `channel-${index + 1}`
  const provRaw = str(r.provider)
  const provider: MessageChannelProvider =
    provRaw === 'slack' || provRaw === 'beakro' || provRaw === 'webhook' || provRaw === 'dsh'
      ? provRaw
      : 'dsh'
  const botIdentity = str(r.botIdentity)
  const mode = str(r.mode)
  const authRef = str(r.authRef)
  return {
    id,
    labelZh,
    labelEn,
    provider,
    target,
    ...(botIdentity ? { botIdentity } : {}),
    ...(mode ? { mode } : {}),
    ...(authRef ? { authRef } : {}),
  }
}

function normalizeCollaborationSpec(raw: unknown): AgentTeamCollaborationSpec | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const r = raw as Record<string, unknown>
  const topologyZh = str(r.topologyZh) || str(r.topologyEn)
  const topologyEn = str(r.topologyEn) || topologyZh
  if (!topologyZh) return undefined
  const approvalGateZh = str(r.approvalGateZh) || str(r.approvalGateEn)
  const approvalGateEn = str(r.approvalGateEn) || approvalGateZh
  const offlineDegradationZh = str(r.offlineDegradationZh) || str(r.offlineDegradationEn)
  const offlineDegradationEn = str(r.offlineDegradationEn) || offlineDegradationZh
  return {
    topologyZh,
    topologyEn,
    ...(typeof r.threadIsolation === 'boolean' ? { threadIsolation: r.threadIsolation } : {}),
    ...(typeof r.mentionOnly === 'boolean' ? { mentionOnly: r.mentionOnly } : {}),
    ...(typeof r.maxBotRelays === 'number' && Number.isFinite(r.maxBotRelays) && r.maxBotRelays > 0
      ? { maxBotRelays: Math.floor(r.maxBotRelays) }
      : {}),
    ...(approvalGateZh ? { approvalGateZh, approvalGateEn } : {}),
    ...(offlineDegradationZh ? { offlineDegradationZh, offlineDegradationEn } : {}),
  }
}

export function normalizeScenarioConfigDimensions(
  record: Record<string, unknown>,
): AgentTeamScenarioConfigDimensions {
  const knowledgeBases = Array.isArray(record.knowledgeBases)
    ? record.knowledgeBases.map(normalizeKnowledgeBaseRef).filter((x): x is AgentTeamKnowledgeBaseRef => x !== null)
    : undefined
  const automations = Array.isArray(record.automations)
    ? record.automations.map(normalizeAutomationSpec).filter((x): x is AgentTeamAutomationSpec => x !== null)
    : undefined
  const taskIngestions = Array.isArray(record.taskIngestions)
    ? record.taskIngestions.map(normalizeTaskIngestionRef).filter((x): x is AgentTeamTaskIngestionRef => x !== null)
    : undefined
  const mcpServices = Array.isArray(record.mcpServices)
    ? record.mcpServices.map(normalizeMcpServiceRef).filter((x): x is AgentTeamMcpServiceRef => x !== null)
    : undefined
  const messageChannels = Array.isArray(record.messageChannels)
    ? record.messageChannels.map(normalizeMessageChannelRef).filter((x): x is AgentTeamMessageChannelRef => x !== null)
    : undefined
  const collaboration = normalizeCollaborationSpec(record.collaboration)

  return {
    ...(knowledgeBases && knowledgeBases.length > 0 ? { knowledgeBases } : {}),
    ...(automations && automations.length > 0 ? { automations } : {}),
    ...(taskIngestions && taskIngestions.length > 0 ? { taskIngestions } : {}),
    ...(mcpServices && mcpServices.length > 0 ? { mcpServices } : {}),
    ...(messageChannels && messageChannels.length > 0 ? { messageChannels } : {}),
    ...(collaboration ? { collaboration } : {}),
  }
}

export function extractScenarioConfigSearchTerms(
  template: AgentTeamScenarioConfigDimensions,
): readonly string[] {
  const terms: string[] = []
  for (const kb of template.knowledgeBases ?? []) {
    terms.push(kb.id, kb.labelZh, kb.labelEn, kb.sourceHint)
  }
  for (const auto of template.automations ?? []) {
    terms.push(auto.id, auto.labelZh, auto.labelEn, auto.schedule)
  }
  for (const ingest of template.taskIngestions ?? []) {
    terms.push(ingest.id, ingest.labelZh, ingest.labelEn, ingest.source, ingest.targetHint ?? '')
  }
  for (const mcp of template.mcpServices ?? []) {
    terms.push(mcp.id, mcp.label, mcp.endpoint, mcp.authRef ?? '')
  }
  for (const ch of template.messageChannels ?? []) {
    terms.push(ch.id, ch.labelZh, ch.labelEn, ch.provider, ch.target, ch.botIdentity ?? '', ch.mode ?? '')
  }
  if (template.collaboration) {
    terms.push(
      template.collaboration.topologyZh,
      template.collaboration.topologyEn,
      template.collaboration.approvalGateZh ?? '',
      template.collaboration.offlineDegradationZh ?? '',
    )
  }
  return terms
}

export function formatScenarioConfigAttachmentLines(
  template: AgentTeamScenarioConfigDimensions,
  locale: 'zh' | 'en',
): readonly string[] {
  const isZh = locale === 'zh'
  const lines: string[] = []

  if (template.knowledgeBases && template.knowledgeBases.length > 0) {
    const items = template.knowledgeBases
      .map((kb) => `${isZh ? kb.labelZh : kb.labelEn} (${kb.sourceHint})`)
      .join(', ')
    lines.push(`${isZh ? '知识库' : 'Knowledge'}: ${items}`)
  }
  if (template.automations && template.automations.length > 0) {
    const items = template.automations
      .map((a) => `${isZh ? a.labelZh : a.labelEn} [${a.schedule}]`)
      .join(', ')
    lines.push(`${isZh ? '自动化' : 'Automation'}: ${items}`)
  }
  if (template.taskIngestions && template.taskIngestions.length > 0) {
    const items = template.taskIngestions
      .map((t) => `${isZh ? t.labelZh : t.labelEn} (${t.source})`)
      .join(', ')
    lines.push(`${isZh ? '任务接入' : 'Task Ingestion'}: ${items}`)
  }
  if (template.mcpServices && template.mcpServices.length > 0) {
    const items = template.mcpServices
      .map((m) => `${m.label} (${m.endpoint}${m.readOnly ? (isZh ? ' · 只读' : ' · ro') : ''})`)
      .join(', ')
    lines.push(`${isZh ? 'MCP 服务' : 'MCP Services'}: ${items}`)
  }
  if (template.messageChannels && template.messageChannels.length > 0) {
    const items = template.messageChannels
      .map((c) => `${c.target}${c.botIdentity ? ` ${c.botIdentity}` : ''}${c.mode ? ` [${c.mode}]` : ''}`)
      .join(', ')
    lines.push(`${isZh ? '消息渠道' : 'Channels'}: ${items}`)
  }
  if (template.collaboration) {
    const c = template.collaboration
    const flags = [
      ...(c.threadIsolation ? [isZh ? '单 Thread 隔离' : 'Thread Isolated'] : []),
      ...(c.mentionOnly ? [isZh ? '仅 @mention 响应' : '@mention-only'] : []),
      ...(c.maxBotRelays ? [isZh ? `接力上限 ${c.maxBotRelays}` : `Max Relays ${c.maxBotRelays}`] : []),
    ]
    lines.push(
      `${isZh ? 'Agent 协作' : 'Collaboration'}: ${isZh ? c.topologyZh : c.topologyEn}${flags.length > 0 ? ` (${flags.join(' / ')})` : ''}`,
    )
    if (c.offlineDegradationZh || c.offlineDegradationEn) {
      lines.push(`${isZh ? '离线降级' : 'Offline Fallback'}: ${isZh ? c.offlineDegradationZh : c.offlineDegradationEn}`)
    }
  }

  return lines
}
