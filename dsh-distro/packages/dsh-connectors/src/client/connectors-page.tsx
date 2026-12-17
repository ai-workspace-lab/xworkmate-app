import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'

import {
  clearConnectorToken,
  deleteCustomConnector,
  fetchConnectorsState,
  importGitHubLocalSso,
  importVaultLocalToken,
  pollGitHubDeviceOAuth,
  saveConnectorToken,
  startConnectorOAuth,
  startGitHubDeviceOAuth,
  testConnectorConnection,
  updateConnectorConfig,
  upsertCustomConnector,
  type AuthMethod,
  type ConnectorCategory,
  type ConnectorView,
} from './api.ts'
import {
  exportCustomConnectorsJson,
  parseMcpJsonImport,
} from '../mcp-json-import.ts'
import { ConnectorIcon } from './icons.tsx'
import type { ConnectorsLocaleKey } from './locales.ts'

export interface ConnectorsSettingsPageProps {
  t: (key: ConnectorsLocaleKey) => string
  renderSlot?: (name: string, props: Record<string, never>) => ReactNode
}

const CATEGORIES: ReadonlyArray<{ id: 'all' | ConnectorCategory; key: ConnectorsLocaleKey }> = [
  { id: 'all', key: 'catAll' },
  { id: 'code', key: 'catCode' },
  { id: 'cloud', key: 'catCloud' },
  { id: 'communication', key: 'catCommunication' },
  { id: 'productivity', key: 'catProductivity' },
  { id: 'security', key: 'catSecurity' },
  { id: 'custom', key: 'catCustom' },
]

export function ConnectorsSettingsPage({ t, renderSlot }: ConnectorsSettingsPageProps) {
  const [connectors, setConnectors] = useState<ConnectorView[]>([])
  const [category, setCategory] = useState<'all' | ConnectorCategory>('all')
  const [search, setSearch] = useState('')
  const [onlyConnected, setOnlyConnected] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showCustomModal, setShowCustomModal] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [banner, setBanner] = useState<{ tone: 'info' | 'err'; text: string } | null>(null)

  const [draftAuthMethod, setDraftAuthMethod] = useState<AuthMethod>('token')
  const [draftFields, setDraftFields] = useState<Record<string, string>>({})
  const [draftToken, setDraftToken] = useState('')
  const [draftAwsSecret, setDraftAwsSecret] = useState('')
  const [draftOAuthSecret, setDraftOAuthSecret] = useState('')
  const [ghDeviceSession, setGhDeviceSession] = useState<{
    deviceCode: string
    userCode: string
    verificationUri: string
    interval: number
  } | null>(null)

  const [customId, setCustomId] = useState('')
  const [customName, setCustomName] = useState('')
  const [customMcpUrl, setCustomMcpUrl] = useState('')
  const [customAuthMethod, setCustomAuthMethod] = useState<AuthMethod>('token')
  const [customHeaderName, setCustomHeaderName] = useState('')
  const [customOAuthAuthUrl, setCustomOAuthAuthUrl] = useState('')
  const [customOAuthTokenUrl, setCustomOAuthTokenUrl] = useState('')
  const [customOAuthClientId, setCustomOAuthClientId] = useState('')
  const [customMode, setCustomMode] = useState<'form' | 'json'>('form')
  const [customJsonText, setCustomJsonText] = useState('')

  const reload = useCallback(async () => {
    try {
      const list = await fetchConnectorsState()
      setConnectors(list)
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : String(err) })
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const onMessage = (event: MessageEvent) => {
      if (event.data && typeof event.data === 'object' && (event.data as { type?: string }).type === 'dsh-connector-oauth-complete') {
        void reload()
        setBanner({ tone: 'info', text: t('savedBanner') })
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [reload, t])

  const selected = useMemo(
    () => connectors.find((c) => c.definition.id === selectedId) ?? null,
    [connectors, selectedId],
  )

  const connectedList = useMemo(
    () => connectors.filter((c) => c.credential.configured || c.runtime.state === 'connected'),
    [connectors],
  )

  const openEditor = (view: ConnectorView) => {
    setSelectedId(view.definition.id)
    setDraftAuthMethod(view.settings.authMethod ?? view.definition.authMethods[0] ?? 'token')
    setDraftFields({
      baseUrl: view.settings.baseUrl ?? view.definition.defaultBaseUrl ?? '',
      mcpUrl: view.settings.mcpUrl ?? view.definition.defaultMcpUrl ?? '',
      envRef: view.settings.envRef ?? view.definition.defaultEnvRef ?? '',
      region: view.settings.region ?? '',
      projectId: view.settings.projectId ?? '',
      namespace: view.settings.namespace ?? '',
      headerName: view.settings.headerName ?? view.definition.defaultAuthHeader ?? '',
      oauthClientId: view.settings.oauthClientId ?? '',
      oauthScopes: view.settings.oauthScopes ?? view.definition.oauth?.defaultScopes.join(' ') ?? '',
    })
    setDraftToken('')
    setDraftAwsSecret('')
    setDraftOAuthSecret('')
    setGhDeviceSession(null)
    setBanner(null)
  }

  useEffect(() => {
    if (!ghDeviceSession) return
    const timer = setInterval(() => {
      void pollGitHubDeviceOAuth({
        deviceCode: ghDeviceSession.deviceCode,
        clientId: draftFields.oauthClientId || undefined,
      })
        .then((res) => {
          if (res.outcome.status === 'authorized') {
            setConnectors(res.connectors)
            setGhDeviceSession(null)
            setBanner({ tone: 'info', text: res.outcome.message ?? t('savedBanner') })
          } else if (res.outcome.status === 'expired') {
            setGhDeviceSession(null)
            setBanner({ tone: 'err', text: res.outcome.message ?? 'Device code expired' })
          }
        })
        .catch(() => undefined)
    }, Math.max(3, ghDeviceSession.interval) * 1000)
    return () => clearInterval(timer)
  }, [ghDeviceSession, draftFields.oauthClientId, t])

  const handleGitHubSso = async () => {
    setBusyId('github')
    setBanner(null)
    try {
      const res = await importGitHubLocalSso()
      setConnectors(res.connectors)
      setBanner({
        tone: 'info',
        text: `GitHub Connected: ${res.imported.accountLabel} (${res.imported.source})`,
      })
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusyId(null)
    }
  }

  const handleGitHubDeviceStart = async () => {
    setBusyId('github')
    setBanner(null)
    try {
      const session = await startGitHubDeviceOAuth({
        clientId: draftFields.oauthClientId || undefined,
        scopes: draftFields.oauthScopes || undefined,
      })
      setGhDeviceSession(session)
      if (typeof window !== 'undefined') {
        window.open(session.verificationUri, '_blank', 'noopener,noreferrer')
      }
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusyId(null)
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return connectors.filter((item) => {
      if (onlyConnected && !item.credential.configured && item.runtime.state !== 'connected') return false
      if (category !== 'all' && item.definition.category !== category) return false
      if (!q) return true
      return (
        item.definition.name.toLowerCase().includes(q)
        || item.definition.id.toLowerCase().includes(q)
        || item.definition.shortDescEn.toLowerCase().includes(q)
        || item.definition.shortDescZh.includes(q)
      )
    })
  }, [connectors, category, search, onlyConnected])

  const isZh = t('nav') === '连接器'

  const buildDraftSettingsPayload = () => ({
    authMethod: draftAuthMethod,
    baseUrl: draftFields.baseUrl,
    mcpUrl: draftFields.mcpUrl,
    envRef: draftFields.envRef,
    region: draftFields.region,
    projectId: draftFields.projectId,
    namespace: draftFields.namespace,
    headerName: draftFields.headerName,
    oauthClientId: draftFields.oauthClientId,
    oauthScopes: draftFields.oauthScopes,
  })

  const handleImportVaultLocal = async () => {
    if (!selected) return
    setBusyId(selected.definition.id)
    setBanner(null)
    try {
      const res = await importVaultLocalToken({
        baseUrl: draftFields.baseUrl || undefined,
        namespace: draftFields.namespace || undefined,
        envRef: draftFields.envRef || undefined,
      })
      setConnectors(res.connectors)
      setDraftToken('')
      setBanner({
        tone: 'info',
        text: `Vault Server: Connected (${res.imported.accountLabel} · ${res.imported.source})`,
      })
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusyId(null)
    }
  }

  const handleTest = async (id: string) => {
    setBusyId(id)
    setBanner(null)
    try {
      const override = selected?.definition.id === id
        ? {
            settings: buildDraftSettingsPayload(),
            ...(draftToken.trim() ? { token: draftToken.trim() } : {}),
            ...(selected.definition.id === 'aws-lightsail' && draftAwsSecret.trim()
              ? { extra: { AWS_SECRET_ACCESS_KEY: draftAwsSecret.trim() } }
              : {}),
          }
        : undefined
      const res = await testConnectorConnection(id, override)
      setConnectors(res.connectors)
      setBanner({
        tone: res.result.state === 'error' || res.result.state === 'needs_auth' ? 'err' : 'info',
        text: `${id}: ${res.result.message} (${res.result.latencyMs}ms)`,
      })
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusyId(null)
    }
  }

  const handleSaveSettings = async () => {
    if (!selected) return
    setBusyId(selected.definition.id)
    setBanner(null)
    try {
      const next = await updateConnectorConfig({
        id: selected.definition.id,
        ...buildDraftSettingsPayload(),
      })
      setConnectors(next)
      setBanner({ tone: 'info', text: t('savedBanner') })
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusyId(null)
    }
  }

  const handleSaveToken = async () => {
    if (!selected || !draftToken.trim()) return
    setBusyId(selected.definition.id)
    setBanner(null)
    try {
      await updateConnectorConfig({
        id: selected.definition.id,
        ...buildDraftSettingsPayload(),
      })
      const extra = selected.definition.id === 'aws-lightsail' && draftAwsSecret.trim()
        ? { AWS_SECRET_ACCESS_KEY: draftAwsSecret.trim() }
        : undefined
      const next = await saveConnectorToken(selected.definition.id, draftToken, extra)
      setConnectors(next)
      setDraftToken('')
      setDraftAwsSecret('')
      setBanner({ tone: 'info', text: t('credStored') })
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusyId(null)
    }
  }

  const handleClearToken = async () => {
    if (!selected) return
    setBusyId(selected.definition.id)
    setBanner(null)
    try {
      const next = await clearConnectorToken(selected.definition.id)
      setConnectors(next)
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusyId(null)
    }
  }

  const handleStartOAuth = async () => {
    if (!selected) return
    setBusyId(selected.definition.id)
    setBanner(null)
    try {
      await updateConnectorConfig({
        id: selected.definition.id,
        authMethod: 'oauth',
        oauthClientId: draftFields.oauthClientId,
        oauthScopes: draftFields.oauthScopes,
      })
      const started = await startConnectorOAuth({
        id: selected.definition.id,
        clientId: draftFields.oauthClientId,
        clientSecret: draftOAuthSecret || undefined,
        scopes: draftFields.oauthScopes,
      })
      if (typeof window !== 'undefined') {
        window.open(started.authorizeUrl, '_blank', 'noopener,noreferrer,width=640,height=740')
      }
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusyId(null)
    }
  }

  const handleCreateCustom = async () => {
    setBusyId('__custom__')
    setBanner(null)
    try {
      const next = await upsertCustomConnector({
        id: customId.trim().toLowerCase(),
        name: customName.trim(),
        mcpUrl: customMcpUrl.trim(),
        authMethod: customAuthMethod,
        headerName: customHeaderName.trim() || undefined,
        oauthAuthorizeUrl: customOAuthAuthUrl.trim() || undefined,
        oauthTokenUrl: customOAuthTokenUrl.trim() || undefined,
        oauthClientId: customOAuthClientId.trim() || undefined,
        enabled: true,
      })
      setConnectors(next)
      setShowCustomModal(false)
      setCustomId('')
      setCustomName('')
      setCustomMcpUrl('')
      setBanner({ tone: 'info', text: t('savedBanner') })
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusyId(null)
    }
  }

  const jsonPreview = useMemo(
    () => (customJsonText.trim() ? parseMcpJsonImport(customJsonText) : null),
    [customJsonText],
  )

  const handleBatchImportJson = async () => {
    const parsed = parseMcpJsonImport(customJsonText)
    if (!parsed.ok || parsed.items.length === 0) {
      setBanner({ tone: 'err', text: parsed.error || t('jsonNoItemsError') })
      return
    }
    setBusyId('__custom__')
    setBanner(null)
    try {
      let latestConnectors: ConnectorView[] = connectors
      for (const item of parsed.items) {
        latestConnectors = await upsertCustomConnector(item.spec)
        if (item.token) {
          latestConnectors = await saveConnectorToken(item.spec.id, item.token)
        }
      }
      setConnectors(latestConnectors)
      setShowCustomModal(false)
      setCustomJsonText('')
      const summary =
        parsed.skipped.length > 0
          ? `${t('jsonBatchImportedBanner')} (${parsed.items.length} / ${t('jsonSkippedLabel')} ${parsed.skipped.length})`
          : `${t('jsonBatchImportedBanner')} (${parsed.items.length})`
      setBanner({ tone: 'info', text: summary })
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusyId(null)
    }
  }

  const handleRemoveCustom = async (id: string) => {
    setBusyId(id)
    setBanner(null)
    try {
      const next = await deleteCustomConnector(id)
      setConnectors(next)
      if (selectedId === id) setSelectedId(null)
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="dsh-conn-page">
      <div className="dsh-conn-header">
        <h2 className="dsh-conn-title">{t('title')}</h2>
        <div className="dsh-conn-header-right">
          {connectedList.length > 0 && (
            <button
              type="button"
              className="dsh-conn-connected-summary"
              onClick={() => setOnlyConnected((v) => !v)}
            >
              <span className="dsh-conn-mini-stack">
                {connectedList.slice(0, 4).map((c) => (
                  <ConnectorIcon key={c.definition.id} id={c.definition.id} name={c.definition.name} size={18} />
                ))}
              </span>
              <span>
                {isZh ? `已连接 ${connectedList.length} 个` : `${connectedList.length} connected`} ›
              </span>
            </button>
          )}
        </div>
      </div>

      <div className="xw-connector-options">
        {renderSlot?.('settings.connectors.option', {})}
      </div>

      <div className="dsh-conn-search-row">
        <div className="dsh-conn-search-wrap">
          <span className="dsh-conn-search-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" strokeLinecap="round" />
            </svg>
          </span>
          <input
            className="dsh-conn-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('searchPlaceholder')}
          />
        </div>
        <button
          type="button"
          className="dsh-conn-pill-btn"
          onClick={() => setShowCustomModal((v) => !v)}
        >
          {t('addCustom')}
        </button>
      </div>

      <div className="dsh-conn-pills">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className="dsh-conn-pill"
            data-active={!onlyConnected && category === cat.id ? 'true' : undefined}
            onClick={() => {
              setOnlyConnected(false)
              setCategory(cat.id)
            }}
          >
            {t(cat.key)}
          </button>
        ))}
      </div>

      {banner && (
        <div className="dsh-conn-banner" data-tone={banner.tone === 'err' ? 'err' : undefined}>
          {banner.text}
        </div>
      )}

      {showCustomModal && (
        <div className="dsh-conn-drawer">
          <div className="dsh-conn-drawer-head">
            <div className="dsh-conn-actions">
              <strong>{t('customModalTitle')}</strong>
              <div className="dsh-conn-mode-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={customMode === 'form'}
                  className="dsh-conn-mode-tab"
                  data-dsh-conn-custom-mode="form"
                  data-active={customMode === 'form' ? 'true' : undefined}
                  onClick={() => setCustomMode('form')}
                >
                  {t('customModeForm')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={customMode === 'json'}
                  className="dsh-conn-mode-tab"
                  data-dsh-conn-custom-mode="json"
                  data-active={customMode === 'json' ? 'true' : undefined}
                  onClick={() => setCustomMode('json')}
                >
                  {t('customModeJson')}
                </button>
              </div>
            </div>
            <button type="button" className="dsh-conn-btn" onClick={() => setShowCustomModal(false)}>
              {t('cancel')}
            </button>
          </div>
          {customMode === 'form' ? (
            <>
              <div className="dsh-conn-form-grid">
            <label className="dsh-conn-field">
              <span className="dsh-conn-label">{t('customId')}</span>
              <input
                className="dsh-conn-input"
                value={customId}
                onChange={(e) => setCustomId(e.target.value)}
                placeholder="linear-mcp"
              />
            </label>
            <label className="dsh-conn-field">
              <span className="dsh-conn-label">{t('customName')}</span>
              <input
                className="dsh-conn-input"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Linear MCP"
              />
            </label>
            <label className="dsh-conn-field">
              <span className="dsh-conn-label">{t('customMcpUrl')}</span>
              <input
                className="dsh-conn-input"
                value={customMcpUrl}
                onChange={(e) => setCustomMcpUrl(e.target.value)}
                placeholder="https://mcp.linear.app/mcp"
              />
            </label>
            <label className="dsh-conn-field">
              <span className="dsh-conn-label">{t('authMethod')}</span>
              <select
                className="dsh-conn-select"
                value={customAuthMethod}
                onChange={(e) => setCustomAuthMethod(e.target.value as AuthMethod)}
              >
                <option value="token">{t('authToken')}</option>
                <option value="oauth">{t('authOAuth')}</option>
                <option value="header">{t('authHeader')}</option>
                <option value="none">{t('authNone')}</option>
              </select>
            </label>
            {customAuthMethod === 'header' && (
              <label className="dsh-conn-field">
                <span className="dsh-conn-label">{t('fieldHeaderName')}</span>
                <input
                  className="dsh-conn-input"
                  value={customHeaderName}
                  onChange={(e) => setCustomHeaderName(e.target.value)}
                  placeholder="X-API-Key"
                />
              </label>
            )}
            {customAuthMethod === 'oauth' && (
              <>
                <label className="dsh-conn-field">
                  <span className="dsh-conn-label">{t('customOAuthAuthorizeUrl')}</span>
                  <input
                    className="dsh-conn-input"
                    value={customOAuthAuthUrl}
                    onChange={(e) => setCustomOAuthAuthUrl(e.target.value)}
                    placeholder="https://provider.example.com/oauth/authorize"
                  />
                </label>
                <label className="dsh-conn-field">
                  <span className="dsh-conn-label">{t('customOAuthTokenUrl')}</span>
                  <input
                    className="dsh-conn-input"
                    value={customOAuthTokenUrl}
                    onChange={(e) => setCustomOAuthTokenUrl(e.target.value)}
                    placeholder="https://provider.example.com/oauth/token"
                  />
                </label>
                <label className="dsh-conn-field">
                  <span className="dsh-conn-label">{t('fieldOAuthClientId')}</span>
                  <input
                    className="dsh-conn-input"
                    value={customOAuthClientId}
                    onChange={(e) => setCustomOAuthClientId(e.target.value)}
                  />
                </label>
              </>
            )}
          </div>
              <div className="dsh-conn-actions">
                <button
                  type="button"
                  className="dsh-conn-btn"
                  data-variant="primary"
                  disabled={busyId === '__custom__'}
                  onClick={() => void handleCreateCustom()}
                >
                  {t('createCustom')}
                </button>
              </div>
            </>
          ) : (
            <>
              <label className="dsh-conn-field">
                <span className="dsh-conn-label">{t('jsonConfigLabel')}</span>
                <textarea
                  className="dsh-conn-textarea"
                  data-dsh-conn-json-input="true"
                  value={customJsonText}
                  onChange={(e) => setCustomJsonText(e.target.value)}
                  placeholder={t('jsonConfigPlaceholder')}
                />
              </label>
              {jsonPreview && (
                <div className="dsh-conn-meta">
                  {jsonPreview.ok
                    ? `${t('jsonReadyLabel')} ${jsonPreview.items.map((item) => item.spec.id).join(', ')}${
                        jsonPreview.skipped.length > 0
                          ? ` · ${t('jsonSkippedLabel')} ${jsonPreview.skipped.map((s) => s.rawName).join(', ')}`
                          : ''
                      }`
                    : jsonPreview.error || t('jsonNoItemsError')}
                </div>
              )}
              <div className="dsh-conn-actions">
                <button
                  type="button"
                  className="dsh-conn-btn"
                  data-variant="primary"
                  data-dsh-conn-batch-import="true"
                  disabled={busyId === '__custom__' || !jsonPreview?.ok}
                  onClick={() => void handleBatchImportJson()}
                >
                  {t('jsonBatchImport')}
                </button>
                <button
                  type="button"
                  className="dsh-conn-btn"
                  data-dsh-conn-export-json="true"
                  onClick={() => setCustomJsonText(exportCustomConnectorsJson(connectors))}
                >
                  {t('jsonExportCurrent')}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {selected && (
        <div className="dsh-conn-drawer">
          <div className="dsh-conn-drawer-head">
            <div className="dsh-conn-actions">
              <ConnectorIcon id={selected.definition.id} name={selected.definition.name} size={28} />
              <strong>{selected.definition.name}</strong>
              <span className="dsh-conn-badge" data-tone={selected.credential.configured ? 'ok' : undefined}>
                {selected.credential.configured
                  ? (selected.credential.kind === 'env-ref' ? t('credEnv') : t('credStored'))
                  : t('credNone')}
              </span>
            </div>
            <button type="button" className="dsh-conn-btn" onClick={() => setSelectedId(null)}>
              {t('close')}
            </button>
          </div>

          <div className="dsh-conn-form-grid">
            <label className="dsh-conn-field">
              <span className="dsh-conn-label">{t('authMethod')}</span>
              <select
                className="dsh-conn-select"
                value={draftAuthMethod}
                onChange={(e) => setDraftAuthMethod(e.target.value as AuthMethod)}
              >
                {selected.definition.authMethods.map((m) => (
                  <option key={m} value={m}>
                    {m === 'oidc'
                      ? t('authOidc')
                      : m === 'oauth'
                        ? t('authOAuth')
                        : m === 'token'
                          ? t('authToken')
                          : m === 'header'
                            ? t('authHeader')
                            : t('authNone')}
                  </option>
                ))}
              </select>
            </label>

            {selected.definition.fields.map((field) => (
              <label key={field.key} className="dsh-conn-field">
                <span className="dsh-conn-label">{t(field.labelKey as ConnectorsLocaleKey)}</span>
                <input
                  className="dsh-conn-input"
                  value={draftFields[field.key] ?? ''}
                  onChange={(e) => setDraftFields((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  placeholder={field.placeholder}
                />
              </label>
            ))}
          </div>

          {draftAuthMethod !== 'none' && draftAuthMethod !== 'oauth' && draftAuthMethod !== 'oidc' && (
            <div className="dsh-conn-form-grid">
              <label className="dsh-conn-field">
                <span className="dsh-conn-label">{t('tokenInputLabel')}</span>
                <input
                  className="dsh-conn-input"
                  type="password"
                  value={draftToken}
                  onChange={(e) => setDraftToken(e.target.value)}
                  placeholder={t('tokenInputPlaceholder')}
                />
              </label>
              {selected.definition.id === 'aws-lightsail' && (
                <label className="dsh-conn-field">
                  <span className="dsh-conn-label">{t('awsSecretLabel')}</span>
                  <input
                    className="dsh-conn-input"
                    type="password"
                    value={draftAwsSecret}
                    onChange={(e) => setDraftAwsSecret(e.target.value)}
                    placeholder={t('awsSecretPlaceholder')}
                  />
                </label>
              )}
            </div>
          )}

          {draftAuthMethod === 'oauth' && selected.definition.oauth && (
            <div className="dsh-conn-form-grid">
              <label className="dsh-conn-field">
                <span className="dsh-conn-label">{t('oauthClientSecretLabel')}</span>
                <input
                  className="dsh-conn-input"
                  type="password"
                  value={draftOAuthSecret}
                  onChange={(e) => setDraftOAuthSecret(e.target.value)}
                />
              </label>
            </div>
          )}

          {draftAuthMethod === 'oidc' && selected.definition.id === 'github' && ghDeviceSession && (
            <div className="dsh-conn-banner">
              <span>{t('ghDeviceCodeLabel')} </span>
              <strong style={{ fontSize: 15, letterSpacing: '1.5px' }}>{ghDeviceSession.userCode}</strong>
            </div>
          )}

          <div className="dsh-conn-actions">
            <button
              type="button"
              className="dsh-conn-btn"
              disabled={busyId === selected.definition.id}
              onClick={() => void handleSaveSettings()}
            >
              {t('saveSettings')}
            </button>
            {draftAuthMethod === 'oidc' && selected.definition.id === 'github' && (
              <>
                <button
                  type="button"
                  className="dsh-conn-btn"
                  data-variant="primary"
                  disabled={busyId === 'github'}
                  onClick={() => void handleGitHubSso()}
                >
                  {t('ghSsoConnect')}
                </button>
                <button
                  type="button"
                  className="dsh-conn-btn"
                  disabled={busyId === 'github'}
                  onClick={() => void handleGitHubDeviceStart()}
                >
                  {t('ghDeviceConnect')}
                </button>
              </>
            )}
            {draftAuthMethod !== 'none' && draftAuthMethod !== 'oauth' && draftAuthMethod !== 'oidc' && (
              <button
                type="button"
                className="dsh-conn-btn"
                data-variant="primary"
                disabled={busyId === selected.definition.id || !draftToken.trim()}
                onClick={() => void handleSaveToken()}
              >
                {t('saveToken')}
              </button>
            )}
            {selected.definition.id === 'vault-server' && (
              <button
                type="button"
                className="dsh-conn-btn"
                disabled={busyId === selected.definition.id}
                onClick={() => void handleImportVaultLocal()}
              >
                {t('vaultImportLocal')}
              </button>
            )}
            {draftAuthMethod === 'oauth' && selected.definition.oauth && (
              <button
                type="button"
                className="dsh-conn-btn"
                data-variant="primary"
                disabled={busyId === selected.definition.id}
                onClick={() => void handleStartOAuth()}
              >
                {t('startOAuth')}
              </button>
            )}
            <button
              type="button"
              className="dsh-conn-btn"
              disabled={busyId === selected.definition.id}
              onClick={() => void handleTest(selected.definition.id)}
            >
              {busyId === selected.definition.id ? t('testing') : t('testConnection')}
            </button>
            {selected.credential.configured && (
              <button
                type="button"
                className="dsh-conn-btn"
                data-variant="danger"
                disabled={busyId === selected.definition.id}
                onClick={() => void handleClearToken()}
              >
                {t('clearToken')}
              </button>
            )}
            {selected.definition.source === 'custom' && (
              <button
                type="button"
                className="dsh-conn-btn"
                data-variant="danger"
                disabled={busyId === selected.definition.id}
                onClick={() => void handleRemoveCustom(selected.definition.id)}
              >
                {t('removeCustom')}
              </button>
            )}
          </div>

          <div className="dsh-conn-tools">
            <strong>{t('toolsHeading')} ({selected.runtime.tools.length})</strong>
            {selected.runtime.tools.length === 0 ? (
              <span className="dsh-conn-row-desc">{t('noTools')}</span>
            ) : (
              selected.runtime.tools.map((tool) => (
                <div key={tool.qualifiedName} className="dsh-conn-tool-item">
                  <strong>{tool.qualifiedName}</strong>
                  {tool.description ? ` — ${tool.description}` : ''}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="dsh-conn-row-desc">{t('emptyList')}</p>
      ) : (
        <div className="dsh-conn-grid">
          {filtered.map((item) => {
            const isSelected = item.definition.id === selectedId
            const isConnected = item.credential.configured || item.runtime.state === 'connected'
            const desc = isZh ? item.definition.shortDescZh : item.definition.shortDescEn
            return (
              <div
                key={item.definition.id}
                className="dsh-conn-row"
                data-selected={isSelected ? 'true' : undefined}
              >
                <div className="dsh-conn-row-left">
                  <ConnectorIcon id={item.definition.id} name={item.definition.name} />
                  <div className="dsh-conn-row-text">
                    <div className="dsh-conn-row-title">
                      <span>{item.definition.name}</span>
                      {(isConnected || item.runtime.state === 'error') && (
                        <span
                          className="dsh-conn-dot"
                          data-tone={item.runtime.state === 'error' ? 'err' : undefined}
                        />
                      )}
                    </div>
                    <div className="dsh-conn-row-desc" title={desc}>
                      {desc}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="dsh-conn-pill-btn"
                  data-connected={isConnected ? 'true' : undefined}
                  onClick={() => openEditor(item)}
                >
                  {isConnected ? (isZh ? '已连接' : 'Connected') : (isZh ? '连接' : 'Connect')}
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
