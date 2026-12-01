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

/** Host plugin body — browser shell presentation ships via exports["./client"]. */
export function apply(): void {}
