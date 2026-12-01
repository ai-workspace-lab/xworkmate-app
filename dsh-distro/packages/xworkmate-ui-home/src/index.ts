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

/** Host plugin body — browser presentation ships via exports["./client"]. */
export function apply(): void {}
