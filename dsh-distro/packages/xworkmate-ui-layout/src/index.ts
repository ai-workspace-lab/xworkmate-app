/**
 * @ai-workspace-lab/xworkmate-ui-layout
 *
 * Public layout shell, navigation mapping, CSS stylesheet text, and Flutter native bridge.
 */
export {
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_MIN_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_COLLAPSED_WIDTH,
  PREFERRED_WORKBENCH_SIDEBAR,
  BUILT_IN_PLUGIN_POLICY,
  isBuiltInPluginRemovable,
  DEFAULT_SERVICES,
  XWORKMATE_NAV_ITEMS,
  XWORKMATE_SESSION_GROUPS,
  clampSidebarWidth,
  dispatchNavAction,
  toggleBetterSidebarDrawer,
  filterAndGroupSessions,
  XWorkmateShell,
} from './xworkmate-shell.js'
export type {
  PrimaryNavId,
  NavEntryDefinition,
  SessionExecutionGroupId,
  SessionGroupMeta,
  SidebarSessionItem,
  TranscriptRenderMode,
  RemoteServiceStatus,
  NavActionHandlers,
  BetterSidebarToggleTarget,
  XWorkmateShellProps,
} from './xworkmate-shell.js'
export {
  isNativeShellAvailable,
  pickDirectory,
  openExternalUrl,
  getPlatformInfo,
  revealInFinder,
  nativeBridgeClient,
} from './native-bridge-client.js'
export type {
  PickDirectoryOptions,
  PlatformInfo,
  XWorkmateNativeBridge,
} from './native-bridge-client.js'
export {
  CUSTOM_AGENT_TEAM_SCENARIOS_STORAGE_KEY,
  PINNED_AGENT_TEAM_SCENARIOS_STORAGE_KEY,
  AGENT_TEAM_SCENARIO_CATEGORIES,
  CURATED_AGENT_TEAM_SCENARIOS,
  resolveScenarioCoverBackground,
  togglePinnedScenarioId,
  sortAgentTeamScenariosByPinned,
  filterAgentTeamScenarios,
  mergeAgentTeamScenarios,
  createAgentTeamScenarioCatalogRegistry,
  parseCustomScenarioTemplates,
  readCustomScenarioTemplates,
  writeCustomScenarioTemplates,
  readPinnedScenarioIds,
  writePinnedScenarioIds,
  dispatchAgentTeamScenarioLaunch,
} from './agent-teams-catalog.js'
export type {
  AgentTeamScenarioCategory,
  AgentTeamScenarioFilterCategory,
  AgentTeamRoleSpec,
  AgentTeamPluginRef,
  AgentTeamScenarioTemplate,
  AgentTeamScenarioCatalogRegistry,
  AgentTeamScenarioLaunchHandlers,
  AgentTeamScenarioLaunchOutcome,
  AgentTeamScenarioFilter,
  ScenarioCategoryMeta,
  ParseCustomScenarioResult,
} from './agent-teams-catalog.js'
export {
  AgentTeamsCatalogSection,
  AgentTeamScenarioDetailView,
} from './agent-teams-catalog-view.js'
export type {
  AgentTeamsCatalogSectionProps,
  AgentTeamScenarioDetailViewProps,
} from './agent-teams-catalog-view.js'
export {
  ACTIVE_ATTACHED_SCENARIO_STORAGE_KEY,
  HOME_SCENARIO_SLOTS_STORAGE_KEY,
  XWORKMATE_SCENARIO_SYNC_EVENT,
  notifyScenarioStateChanged,
  subscribeScenarioStateChanges,
  readAttachedScenario,
  writeAttachedScenario,
  formatScenarioSessionAttachment,
  attachScenarioToTaskSession,
  serializeScenarioTemplatesForExport,
  synthesizeScenarioTemplateFromMemory,
  buildMemorySynthesisPrompt,
} from './scenario-memory-synthesizer.js'
export type {
  ScenarioSyncScope,
  AttachedScenarioRecord,
  AttachScenarioHandlers,
  AttachScenarioOutcome,
  MemorySynthesisInput,
} from './scenario-memory-synthesizer.js'

/** Host plugin body — browser shell presentation ships via exports["./client"]. */
export function apply(): void {}
