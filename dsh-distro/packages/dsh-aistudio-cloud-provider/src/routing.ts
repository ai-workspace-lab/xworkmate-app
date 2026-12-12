import type { ResolvedConfig, TransportId } from './config.ts'

function trim(url: string): string {
  return url.replace(/\/+$/, '')
}

export function rootFor(config: ResolvedConfig): string {
  return trim(config.apiBase)
}

export function modelsUrlFor(config: ResolvedConfig): string {
  const root = rootFor(config)
  if (root.endsWith('/v1beta/openai') || root.endsWith('/v1')) return `${root}/models`
  return `${root}/v1beta/openai/models`
}

export function tagsUrlFor(config: ResolvedConfig): string {
  return `${rootFor(config)}/api/tags`
}

/** Endpoint for one model and one wire protocol. */
export function endpointFor(transport: TransportId, config: ResolvedConfig): string {
  return transport === 'openai-chat'
    ? `${trim(config.openAiBase)}/chat/completions`
    : `${rootFor(config)}/v1beta/openai/chat/completions`
}
