import type { Context } from '@deepseek-ai/cordis'
// Type-only: pulls the `ctx.attachments` and `ctx.settings` service merges into this program.
import type {} from '@deepseek-ai/dsh-attachment'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-settings'
import type {} from '@deepseek-ai/dsh-web'

import { OllamaCloudAdapter } from './adapter.ts'
import { setBestEffortLogger, bestEffortFailed } from './best-effort.ts'
import { refreshCatalog, effectiveModel } from './catalog.ts'
import { applyCommands } from './commands.ts'
import { Config, NS, resolveConfig, unwrapVolatileConfig } from './config.ts'
import { createKeyPool } from './credentials.ts'
import { registerPluginUpdater } from './plugin-updater.ts'
import { PROVIDER } from './provider-ids.ts'
import { flushRequestLog, readRequestHeatmap } from './request-log.ts'
import { applyRoutes } from './routes.ts'
import { applyOllamaTuiSettings } from './tui-settings.ts'
import { createUsageReader } from './usage.ts'
import { OllamaWebFetchProvider, OllamaWebSearchProvider } from './web.ts'

export const name = '@ai-workspace-lab/dsh-aistudio-cloud-provider'
export const inject = ['llm']

export { Config, resolveConfig }
export { PROVIDER } from './provider-ids.ts'
export { OllamaCloudAdapter }
export type { OllamaCloudAdapterDeps } from './adapter.ts'
export type { Config as OllamaCloudConfig, ResolvedConfig, TransportId } from './config.ts'
export type { ResolvedKey } from './credentials.ts'
export { createKeyPool, createKeyResolver } from './credentials.ts'
export { applyCommands } from './commands.ts'
export type { CommandDeps } from './commands.ts'
export { applyRoutes } from './routes.ts'
export type { RouteDeps } from './routes.ts'
export type { UsageReport, UsageResult, UsageWindow } from './usage.ts'
export { normalizeBalance, normalizeUsage, createUsageReader } from './usage.ts'
export { classifyResponseError } from './errors.ts'
export { clearCatalogCache, describeModel, effectiveModel } from './catalog.ts'

/**
 * Register the `google-aistudio` route against the dsh `llm` service. Requests
 * resolve their key per call, so a changed credential reaches the next request
 * without a restart.
 */
export function apply(ctx: Context, config: Config): void {
  const logger = ctx.logger('llm-google-aistudio')
  setBestEffortLogger({ debug: (message) => logger.debug(message), warn: (message) => logger.warn(message) })
  const current = () => resolveConfig(unwrapVolatileConfig(config))
  const keys = createKeyPool(ctx, current)
  const usage = createUsageReader(current, (provider) => keys.resolve(provider))
  const adapter = new OllamaCloudAdapter({
    config: current,
    resolveKey: (provider) => keys.resolve(provider),
    resolveKeys: (provider) => keys.resolveAll(provider),
    resolveAttachments: () => ctx.get('attachments'),
    warn: (message) => ctx.logger('llm-google-aistudio').warn(message),
  })

  ctx.llm.registerConfigurableProviders([{
    provider: PROVIDER,
    displayName: 'Google AI Studio',
    settingsNs: NS,
    settingsPath: [],
    defaultBaseURL: 'https://generativelanguage.googleapis.com',
  }])
  ctx.llm.registerAdapter([PROVIDER], adapter)
  logger.info(`registered provider: ${PROVIDER}`)
  if (typeof (ctx.llm as { registerModelDiscovery?: unknown }).registerModelDiscovery === 'function') {
    ctx.llm.registerModelDiscovery(NS, async (_request, signal) => {
      const ids = await refreshCatalog(current(), fetch, true)
      return ids.map((id) => {
        const eff = effectiveModel(id, current())
        return {
          id: eff.id,
          name: eff.name,
          contextWindow: eff.contextWindow,
          maxTokens: eff.maxTokens,
        }
      })
    })
  }
  ctx.effect(() => () => { void flushRequestLog(); void adapter.flushQuotas() }, 'dsh-aistudio-cloud-provider: flush request log and quotas')

  ctx.effect(() => {
    const initial = current()
    const warm = initial.autoRefresh
      ? setTimeout(() => {
          const config = current()
          if (config.autoRefresh) void refreshCatalog(config, fetch).catch((err: unknown) => bestEffortFailed('warmCatalog', err))
        }, 1_000)
      : undefined
    warm?.unref?.()
    const intervalMs = Math.max(1, initial.refreshMinutes) * 60_000
    const timer = initial.autoRefresh && initial.refreshMinutes > 0
      ? setInterval(() => {
          const config = current()
          if (!config.autoRefresh || config.refreshMinutes <= 0) return
          void refreshCatalog(config, fetch, true).catch((err: unknown) => bestEffortFailed('refreshCatalog', err))
        }, intervalMs)
      : undefined
    timer?.unref?.()
    return () => {
      if (warm !== undefined) clearTimeout(warm)
      if (timer !== undefined) clearInterval(timer)
    }
  }, 'dsh-aistudio-cloud-provider: catalog refresh scheduler')

  // The plugin ships its own UI; declaring that keeps SettingsForms from
  // publishing an auto-generated page for this entry.
  ctx.inject(['settings'], (settingsCtx) => {
    settingsCtx.settings.configure({ auto: false }, ctx.fiber)
  })

  ctx.inject(['commands'], (commandCtx) => {
    applyCommands(commandCtx, { config: current, pool: keys, usage, adapter })
  })

  let refreshTuiSettings: (() => void) | undefined
  ctx.inject(['tuiSettingsSections'], (tuiCtx) => {
    refreshTuiSettings = applyOllamaTuiSettings(tuiCtx, {
      ns: NS,
      title: 'Google AI Studio',
      apiKeyRef: () => current().apiKeyEnv,
      accountSlots: () => [
        { id: 'default', label: 'default' },
        ...current().accounts.map((account, index) => ({
          id: typeof account.label === 'string' && account.label.trim() !== ''
            ? account.label.trim()
            : `account-${index + 2}`,
          label: typeof account.label === 'string' && account.label.trim() !== ''
            ? account.label.trim()
            : `account-${index + 2}`,
        })),
      ],
      visibleModels: () => current().visibleModels,
      activeAccount: () => current().activeAccount,
      stickySession: () => current().stickySession,
      showSidebarQuota: () => current().showSidebarQuota,
      planLabel: () => current().planLabel,
    })
  })

  ctx.inject(['web'], (webCtx) => {
    const options = {
      baseURL: () => current().apiBase,
      resolveApiKey: async (): Promise<string | undefined> => {
        try {
          return (await keys.resolve(PROVIDER)).key
        } catch {
          return undefined
        }
      },
    }
    webCtx.effect(
      () => webCtx.web.registerSearchProvider(new OllamaWebSearchProvider(options)),
      'dsh-aistudio-cloud-provider: web search provider',
    )
    webCtx.effect(
      () => webCtx.web.registerFetchProvider(new OllamaWebFetchProvider(options)),
      'dsh-aistudio-cloud-provider: web fetch provider',
    )
  })

  ctx.inject(['webServer'], (webCtx) => {
    applyRoutes(webCtx, webCtx.webServer, {
      config: current,
      adapter,
      pool: keys,
      usage,
      heatmap: readRequestHeatmap,
      refreshTui: () => refreshTuiSettings?.(),
    })
    webCtx.effect(() => registerPluginUpdater(webCtx, {
      endpoint: '/dsh-aistudio/update',
      packageName: '@ai-workspace-lab/dsh-aistudio-cloud-provider',
      manifestUrl: new URL('../package.json', import.meta.url),
    }), 'dsh-aistudio-cloud-provider: plugin updater')
  })
}
