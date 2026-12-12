# 📦 @ai-workspace-lab/dsh-aistudio-cloud-provider

Google AI Studio (Gemini API) cloud provider plugin for [DeepSeek Harness](https://deepseek-harness.github.io/deepseek-harness/) (`dsh`), forked and adapted from `dsh-nvidia-cloud-provider` into an independent, compliant plugin.

It registers the **`google-aistudio`** provider route, connecting DeepSeek Harness to [aistudio.google.com](https://aistudio.google.com/) through the official Google Gemini OpenAI-compatible API (`https://generativelanguage.googleapis.com/v1beta/openai`).

## Features

- **Compliant Official API Integration**: Uses official Google AI Studio API keys (`AIza...`) from [aistudio.google.com/apikey](https://aistudio.google.com/apikey) against `generativelanguage.googleapis.com` — no scraping, no session hijacking, no ToS bypass.
- **Coexists Independently**: Isolated namespace (`/dsh-aistudio/*`, `llm-google-aistudio`, `google-aistudio`, `storages/dsh-aistudio`) coexists cleanly alongside `dsh-nvidia-cloud-provider` and `dsh-ollama-cloud-provider`.
- **Account Matrix**: Pool multiple Google AI Studio API keys with per-account `enabled` toggles, `priority` ordering, `tier` labels (`free`, `tier1`, `tier2`, `tier3`, `custom`), sticky sessions, and model-to-account glob rules.
- **Per-Account Quota Enforcement**: Configure independent `RPM`, `RPD`, `TPM`, `TPD`, and `monthlyUsd` caps per account (including the `default` account). Accounts reaching a local cap automatically rotate to the next eligible account in the matrix.
- **Auto Model Discovery**: Discovers available Gemini & Gemma models from `generativelanguage.googleapis.com/v1beta/openai/models` with a curated Gemini 2.5 / 2.0 / 1.5 / Gemma 3 fallback catalog.

## Quick Start

### 1. Install

```bash
dsh plugin add github:ai-workspace-lab/dsh-aistudio-cloud-provider
```

### 2. Configure

Add to your `cordis.patch.yml`:

```yaml
- id: llm-google-aistudio
  name: "@ai-workspace-lab/dsh-aistudio-cloud-provider"
  config:
    apiKeyEnv: GEMINI_API_KEY
    defaultAccountTier: free
    defaultAccountQuota:
      rpm: 15
      rpd: 250
      tpm: 250000
    accounts:
      - label: tier1-backup
        apiKeyEnv: GEMINI_API_KEY_2
        enabled: true
        tier: tier1
        priority: 1
        quota:
          rpm: 300
          tpm: 1000000
          monthlyUsd: 25
```

### 3. Usage

1. Open DeepSeek Harness **Settings → Google AI Studio**.
2. Paste your API key from [aistudio.google.com/apikey](https://aistudio.google.com/apikey) (starts with `AIza`).
3. Configure your account matrix and per-account quotas (`RPM`, `RPD`, `TPM`, `TPD`, `Monthly $`).
4. Select any Gemini or Gemma model (e.g., `gemini-2.5-pro`, `gemini-2.5-flash`) in the chat model picker.

## License

[MIT](LICENSE)
