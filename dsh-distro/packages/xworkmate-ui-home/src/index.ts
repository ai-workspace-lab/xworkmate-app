/**
 * @ai-workspace-lab/xworkmate-ui-home
 *
 * Host entry and public exports for XWorkmate × DeepSeek Harness home view.
 */
export {
  XWORKMATE_HOME_STARTER_CARDS,
  dispatchStarterCardAction,
  pickWorkspaceDirectory,
  HomeHero,
} from './home-hero.js'
export type {
  StarterCardId,
  StarterCardAction,
  StarterCardDefinition,
  StarterActionHandlers,
  HomeHeroProps,
} from './home-hero.js'
export {
  HOME_SLOT_COUNT,
  getDefaultHomeSlots,
  scenarioTemplateToHomeSlot,
  normalizeHomeSlotsList,
  readHomeSlots,
  writeHomeSlots,
  replaceHomeSlotWithScenario,
  replaceHomeSlotWithBuiltin,
  updateHomeSlot,
  serializeHomeSlotsForExport,
  parseHomeSlotsImport,
  resetHomeSlots,
  pinScenarioToHomeSlots,
} from './home-slots-store.js'
export type {
  HomeSlotItemKind,
  HomeSlotCard,
  HomeSlotsImportResult,
  HomeSlotsImportFailure,
} from './home-slots-store.js'
export {
  AttachedScenarioBar,
  HomeSlotManagerDrawer,
} from './home-slot-manager.js'
export type {
  HomeManagerTab,
  AttachedScenarioBarProps,
  HomeSlotManagerDrawerProps,
} from './home-slot-manager.js'

/** Host plugin body — browser presentation ships via exports["./client"]. */
export function apply(): void {}
