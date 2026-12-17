/**
 * Renders Beakro-aligned configuration dimensions (Knowledge Base, Automation,
 * Task Ingestion, MCP Services, Message Channels, Agent Collaboration) inside
 * the XWorkmate Scenario Detail View.
 */
import type { ReactElement } from 'react'
import type { AgentTeamScenarioTemplate } from './agent-teams-catalog.js'
import { validateWebWorkspaceUrl, type WebWorkspaceAppId } from './web-workspace-panel.js'

export interface ScenarioConfigDimensionsViewProps {
  readonly template: AgentTeamScenarioTemplate
  readonly locale?: 'zh' | 'en'
  readonly onOpenSidebarWebApp?: (appId: WebWorkspaceAppId, url?: string) => void
}

export function ScenarioConfigDimensionsView({
  template,
  locale = 'zh',
  onOpenSidebarWebApp,
}: ScenarioConfigDimensionsViewProps): ReactElement | null {
  const isZh = locale === 'zh'
  const knowledgeBases = template.knowledgeBases ?? []
  const automations = template.automations ?? []
  const taskIngestions = template.taskIngestions ?? []
  const mcpServices = template.mcpServices ?? []
  const messageChannels = template.messageChannels ?? []
  const collaboration = template.collaboration

  const hasAnyDimension =
    knowledgeBases.length > 0 ||
    automations.length > 0 ||
    taskIngestions.length > 0 ||
    mcpServices.length > 0 ||
    messageChannels.length > 0 ||
    Boolean(collaboration)

  if (!hasAnyDimension) {
    return null
  }

  return (
    <div className="xw-config-dims-section" data-xw-scenario-config-dims={template.id}>
      <div className="xw-config-dims-header">
        <span className="xw-config-dims-title">
          {isZh ? '场景配置维度（对标 Beakro 工作台）' : 'Scenario Config Dimensions (Beakro Aligned)'}
        </span>
        <span className="xw-config-dims-subtitle">
          {isZh
            ? '知识库 · 自动化 · 任务接入 · 技能 · MCP 服务 · 消息渠道 · Agent 协作'
            : 'Knowledge · Automation · Ingestion · Skills · MCP · Channels · Collaboration'}
        </span>
      </div>

      <div className="xw-config-dims-grid">
        {knowledgeBases.length > 0 && (
          <div className="xw-config-dim-card" data-xw-scenario-knowledge={template.id}>
            <div className="xw-config-dim-title">{isZh ? '知识库' : 'Knowledge Base'}</div>
            <div className="xw-config-dim-list">
              {knowledgeBases.map((kb) => (
                <div key={kb.id} className="xw-config-dim-row">
                  <div className="xw-config-dim-row-top">
                    <span className="xw-config-dim-name">{isZh ? kb.labelZh : kb.labelEn}</span>
                    <span className="xw-config-dim-badges">
                      {kb.scope && <span className="xw-config-dim-badge">{kb.scope}</span>}
                      {kb.readOnly && <span className="xw-config-dim-badge">{isZh ? '只读' : 'ro'}</span>}
                    </span>
                  </div>
                  <span className="xw-config-dim-meta">{kb.sourceHint}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {automations.length > 0 && (
          <div className="xw-config-dim-card" data-xw-scenario-automations={template.id}>
            <div className="xw-config-dim-title">{isZh ? '自动化' : 'Automation'}</div>
            <div className="xw-config-dim-list">
              {automations.map((auto) => (
                <div key={auto.id} className="xw-config-dim-row">
                  <div className="xw-config-dim-row-top">
                    <span className="xw-config-dim-name">{isZh ? auto.labelZh : auto.labelEn}</span>
                    <span className="xw-config-dim-badges">
                      {auto.owner && <span className="xw-config-dim-badge">{auto.owner}</span>}
                      {auto.mode && (
                        <span
                          className={`xw-config-dim-badge${auto.mode === 'human-gated' ? ' is-accent' : ''}`}
                        >
                          {auto.mode}
                        </span>
                      )}
                    </span>
                  </div>
                  <span className="xw-config-dim-meta">{auto.schedule}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {taskIngestions.length > 0 && (
          <div className="xw-config-dim-card" data-xw-scenario-ingestions={template.id}>
            <div className="xw-config-dim-title">{isZh ? '任务接入' : 'Task Ingestion'}</div>
            <div className="xw-config-dim-list">
              {taskIngestions.map((ingest) => (
                <div key={ingest.id} className="xw-config-dim-row">
                  <div className="xw-config-dim-row-top">
                    <span className="xw-config-dim-name">{isZh ? ingest.labelZh : ingest.labelEn}</span>
                    <span className="xw-config-dim-badge">{ingest.triggerType}</span>
                  </div>
                  <span className="xw-config-dim-meta">
                    {ingest.source}
                    {ingest.targetHint ? ` -> ${ingest.targetHint}` : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {mcpServices.length > 0 && (
          <div className="xw-config-dim-card" data-xw-scenario-mcps={template.id}>
            <div className="xw-config-dim-title">{isZh ? 'MCP 服务' : 'MCP Services'}</div>
            <div className="xw-config-dim-list">
              {mcpServices.map((mcp) => {
                const beakroCheck = validateWebWorkspaceUrl('beakro', mcp.endpoint)
                return (
                  <div key={mcp.id} className="xw-config-dim-row">
                    <div className="xw-config-dim-row-top">
                      <span className="xw-config-dim-name">{mcp.label}</span>
                      <span className="xw-config-dim-badges">
                        {mcp.required && (
                          <span className="xw-config-dim-badge is-accent">{isZh ? '必需' : 'required'}</span>
                        )}
                        {mcp.readOnly && <span className="xw-config-dim-badge">{isZh ? '只读' : 'ro'}</span>}
                        {template.id === 'finops-cost-governance' && onOpenSidebarWebApp && beakroCheck.ok && (
                          <button
                            type="button"
                            className="xw-config-dim-badge is-accent"
                            style={{ cursor: 'pointer' }}
                            data-xw-open-sidebar="beakro"
                            onClick={() => onOpenSidebarWebApp('beakro', beakroCheck.url)}
                          >
                            {isZh ? '打开 Beakro（可选）' : 'Open Beakro (Optional)'}
                          </button>
                        )}
                      </span>
                    </div>
                    <span className="xw-config-dim-meta">
                      {mcp.endpoint}
                      {mcp.authRef ? ` · ${mcp.authRef}` : ''}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {messageChannels.length > 0 && (
          <div className="xw-config-dim-card" data-xw-scenario-channels={template.id}>
            <div className="xw-config-dim-row-top">
              <div className="xw-config-dim-title">{isZh ? '消息渠道' : 'Message Channels'}</div>
              {template.id === 'finops-cost-governance' && onOpenSidebarWebApp && messageChannels.some((ch) => ch.provider === 'slack') && (
                <button
                  type="button"
                  className="xw-config-dim-badge is-accent"
                  style={{ cursor: 'pointer' }}
                  data-xw-open-sidebar-slack-apps="true"
                  onClick={() => onOpenSidebarWebApp('slack', 'https://api.slack.com/apps')}
                >
                  {isZh ? 'Slack Apps（可选）' : 'Slack Apps (Optional)'}
                </button>
              )}
            </div>
            <div className="xw-config-dim-list">
              {messageChannels.map((ch) => {
                const sidebarAppId: WebWorkspaceAppId | null =
                  ch.provider === 'beakro' ? 'beakro' : ch.provider === 'slack' ? 'slack' : null
                return (
                  <div key={ch.id} className="xw-config-dim-row">
                    <div className="xw-config-dim-row-top">
                      <span className="xw-config-dim-name">{isZh ? ch.labelZh : ch.labelEn}</span>
                      <span className="xw-config-dim-badges">
                        <span className="xw-config-dim-badge is-accent">{ch.target}</span>
                        {ch.botIdentity && <span className="xw-config-dim-badge">{ch.botIdentity}</span>}
                        {template.id === 'finops-cost-governance' && onOpenSidebarWebApp && sidebarAppId && (
                          <button
                            type="button"
                            className="xw-config-dim-badge is-accent"
                            style={{ cursor: 'pointer' }}
                            data-xw-open-sidebar={sidebarAppId}
                            onClick={() =>
                              onOpenSidebarWebApp(
                                sidebarAppId,
                                sidebarAppId === 'beakro'
                                  ? 'https://beakro.guance.com/'
                                  : 'https://app.slack.com/client/T0CS4JEK4TA/C0CS9HY21HQ',
                              )
                            }
                          >
                            {sidebarAppId === 'beakro'
                              ? isZh
                                ? '打开 Beakro（可选）'
                                : 'Open Beakro (Optional)'
                              : isZh
                                ? '打开 Slack（可选）'
                                : 'Open Slack (Optional)'}
                          </button>
                        )}
                      </span>
                    </div>
                    <span className="xw-config-dim-meta">
                      {[ch.provider, ch.mode, ch.authRef].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {collaboration && (
          <div className="xw-config-dim-card is-wide" data-xw-scenario-collaboration={template.id}>
            <div className="xw-config-dim-row-top">
              <span className="xw-config-dim-title">{isZh ? 'Agent 协作' : 'Agent Collaboration'}</span>
              <span className="xw-config-dim-badges">
                {collaboration.threadIsolation && (
                  <span className="xw-config-dim-badge is-accent">
                    {isZh ? '单 Thread 隔离' : 'Thread Isolated'}
                  </span>
                )}
                {collaboration.mentionOnly && (
                  <span className="xw-config-dim-badge is-accent">
                    {isZh ? '仅 @mention 响应' : '@mention-only'}
                  </span>
                )}
                {collaboration.maxBotRelays !== undefined && (
                  <span className="xw-config-dim-badge">
                    {isZh ? `接力上限 ≤ ${collaboration.maxBotRelays}` : `Max Relays ≤ ${collaboration.maxBotRelays}`}
                  </span>
                )}
              </span>
            </div>
            <div className="xw-config-dim-row">
              <span className="xw-config-dim-name">
                {isZh ? collaboration.topologyZh : collaboration.topologyEn}
              </span>
              {(collaboration.approvalGateZh || collaboration.approvalGateEn) && (
                <span className="xw-config-dim-meta">
                  {isZh ? `审批闸门: ${collaboration.approvalGateZh}` : `Approval Gate: ${collaboration.approvalGateEn}`}
                </span>
              )}
              {(collaboration.offlineDegradationZh || collaboration.offlineDegradationEn) && (
                <span className="xw-config-dim-meta">
                  {isZh
                    ? `离线降级: ${collaboration.offlineDegradationZh}`
                    : `Offline Fallback: ${collaboration.offlineDegradationEn}`}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
