export interface AIStudioProviderPreset {
  readonly id: string
  readonly name: string
  readonly baseUrl: string
  readonly envKeys: readonly string[]
  readonly defaultModels: readonly string[]
}

export const AISTUDIO_PROVIDER_PRESET: AIStudioProviderPreset = {
  id: 'aistudio',
  name: 'Google AI Studio',
  baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
  envKeys: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'],
  defaultModels: [
    'gemini-2.5-pro',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
  ],
}

export const name = 'dsh-aistudio-cloud-provider'

export function apply(): void {}
