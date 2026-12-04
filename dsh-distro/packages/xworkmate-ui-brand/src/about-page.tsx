/**
 * Native DSH Settings -> About (`关于`) panel listing every kernel package and plugin
 * referenced by `xworkmate-dsh-distro` alongside upstream attributions & SPDX licenses.
 */
import { useState, type ReactElement } from 'react'
import { XWorkmateBrandMark } from './brand-mark.js'
import {
  DISTRO_PLUGIN_ATTRIBUTIONS,
  XWORKMATE_DISTRO_INFO,
  filterPluginAttributions,
  type DistroPluginAttribution,
  type DistroPluginCategory,
} from './distro-attributions.js'

export const ABOUT_PAGE_CSS = `
.xw-about-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  color: var(--xw-text-primary, #1C1B1F);
  padding-bottom: 12px;
}
.xw-about-hero {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border-radius: 12px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-secondary, #F4F6FA);
}
.xw-about-hero-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.xw-about-brand-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.xw-about-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-about-subtitle {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--xw-text-secondary, #667085);
}
.xw-about-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.xw-about-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-primary, #FFFFFF);
  color: var(--xw-text-secondary, #667085);
}
.xw-about-badge.is-accent {
  background: var(--xw-accent-muted, #E8F0FB);
  border-color: transparent;
  color: var(--xw-accent-primary, #0B57D0);
}
.xw-about-badge.is-license {
  background: var(--xw-success-muted, #E6F4EA);
  border-color: transparent;
  color: var(--xw-success, #34A853);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.xw-about-acknowledgment {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--xw-text-secondary, #667085);
}
.xw-about-stats {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--xw-text-secondary, #667085);
}
.xw-about-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.xw-about-filters {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.xw-about-pill {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: transparent;
  color: var(--xw-text-secondary, #667085);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.xw-about-pill.is-active {
  background: var(--xw-accent-muted, #E8F0FB);
  border-color: var(--xw-accent-primary, #0B57D0);
  color: var(--xw-accent-primary, #0B57D0);
  font-weight: 600;
}
.xw-about-search {
  min-width: 190px;
  flex: 1 1 200px;
  max-width: 280px;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-secondary, #F4F6FA);
  color: var(--xw-text-primary, #1C1B1F);
  font: inherit;
  font-size: 12px;
}
.xw-about-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.xw-about-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid var(--xw-border-subtle, #E4E8F0);
  background: var(--xw-surface-primary, #FFFFFF);
}
.xw-about-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.xw-about-pkg-name {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
  font-weight: 600;
  color: var(--xw-text-primary, #1C1B1F);
  word-break: break-all;
}
.xw-about-owner {
  font-size: 12px;
  color: var(--xw-text-secondary, #667085);
}
.xw-about-notice {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--xw-text-primary, #1C1B1F);
}
.xw-about-links {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.xw-about-link {
  font-size: 11px;
  color: var(--xw-accent-primary, #0B57D0);
  text-decoration: none;
}
.xw-about-link:hover {
  text-decoration: underline;
}
.xw-about-empty {
  padding: 20px;
  border-radius: 10px;
  border: 1px dashed var(--xw-border-subtle, #E4E8F0);
  text-align: center;
  font-size: 12px;
  color: var(--xw-text-secondary, #667085);
}
body[data-ds-dark-theme] .xw-about-page {
  color: var(--xw-text-primary, #E6E1E5);
}
body[data-ds-dark-theme] .xw-about-hero,
body[data-ds-dark-theme] .xw-about-search {
  background: var(--xw-surface-secondary, #1E2433);
  border-color: var(--xw-border-subtle, #2A3244);
  color: var(--xw-text-primary, #E6E1E5);
}
body[data-ds-dark-theme] .xw-about-card {
  background: var(--xw-surface-primary, #171C28);
  border-color: var(--xw-border-subtle, #2A3244);
}
body[data-ds-dark-theme] .xw-about-badge {
  background: var(--xw-surface-tertiary, #262D3F);
  border-color: var(--xw-border-subtle, #2A3244);
  color: var(--xw-text-secondary, #B0B8C8);
}
`

export function AboutSectionIcon({ size = 16 }: { readonly size?: number }): ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 7.25v4" />
      <circle cx="8" cy="4.9" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  )
}

function sourceLabel(source: DistroPluginAttribution['source'], isZh: boolean): string {
  if (source === 'kernel') return isZh ? '内核' : 'Kernel'
  if (source === 'workspace') return isZh ? '内置源码' : 'Workspace'
  return 'npm'
}

export function AboutSettingsPage({
  locale = 'zh',
  attributions = DISTRO_PLUGIN_ATTRIBUTIONS,
}: {
  readonly locale?: 'zh' | 'en'
  readonly attributions?: readonly DistroPluginAttribution[]
}): ReactElement {
  const isZh = locale === 'zh'
  const [category, setCategory] = useState<'all' | DistroPluginCategory>('all')
  const [query, setQuery] = useState('')

  const visible = filterPluginAttributions(attributions, { category, query })
  const kernelCount = attributions.filter((item) => item.category === 'kernel').length
  const upstreamCount = attributions.filter((item) => item.category === 'upstream').length
  const distroCount = attributions.filter((item) => item.category === 'distro').length
  const mitCount = attributions.filter((item) => item.license === 'MIT').length
  const apacheCount = attributions.filter((item) => item.license === 'Apache-2.0').length

  const categories: Array<{ id: 'all' | DistroPluginCategory; label: string; count: number }> = [
    { id: 'all', label: isZh ? '全部' : 'All', count: attributions.length },
    { id: 'kernel', label: isZh ? 'DSH 内核' : 'DSH Kernel', count: kernelCount },
    { id: 'upstream', label: isZh ? '上游与社区插件' : 'Upstream Plugins', count: upstreamCount },
    { id: 'distro', label: isZh ? 'XWorkmate 内置组件' : 'XWorkmate Distro', count: distroCount },
  ]

  return (
    <section className="xw-about-page" data-xw-settings-about>
      <header className="xw-about-hero">
        <div className="xw-about-hero-top">
          <div className="xw-about-brand-row">
            <XWorkmateBrandMark size={32} />
            <div>
              <h2 className="xw-about-title">{XWORKMATE_DISTRO_INFO.name}</h2>
              <p className="xw-about-subtitle">
                {isZh ? '开源 DeepSeek Harness 发行版' : 'Open-Source DeepSeek Harness Distribution'}
              </p>
            </div>
          </div>
          <div className="xw-about-badges">
            <span className="xw-about-badge is-accent">{`v${XWORKMATE_DISTRO_INFO.version}`}</span>
            <span className="xw-about-badge">{`DSH ${XWORKMATE_DISTRO_INFO.kernelVersion}`}</span>
            <span className="xw-about-badge is-license">{XWORKMATE_DISTRO_INFO.license}</span>
          </div>
        </div>
        <p className="xw-about-acknowledgment">
          {isZh
            ? 'XWorkmate 基于未修改的上游 DeepSeek Harness（@deepseek-ai/dsh，MIT）与社区及自研 DSH 插件构建，完整保留并声明所有引用上游项目的版权归属、仓库来源与开源协议。'
            : 'XWorkmate is built upon the unmodified upstream DeepSeek Harness (@deepseek-ai/dsh, MIT) together with community and first-party DSH plugins, honoring all upstream copyrights, source repositories, and open-source licenses.'}
        </p>
        <div className="xw-about-stats">
          <span>
            {isZh
              ? `共引用 ${attributions.length} 个组件（MIT ${mitCount} · Apache-2.0 ${apacheCount}）`
              : `${attributions.length} referenced packages (MIT ${mitCount} · Apache-2.0 ${apacheCount})`}
          </span>
          <a
            className="xw-about-link"
            href={XWORKMATE_DISTRO_INFO.repository}
            target="_blank"
            rel="noopener noreferrer"
          >
            {isZh ? 'XWorkmate 仓库 ↗' : 'XWorkmate Repo ↗'}
          </a>
          <a
            className="xw-about-link"
            href={XWORKMATE_DISTRO_INFO.upstreamKernelRepository}
            target="_blank"
            rel="noopener noreferrer"
          >
            {isZh ? '上游 DeepSeek Harness ↗' : 'Upstream DeepSeek Harness ↗'}
          </a>
        </div>
      </header>

      <div className="xw-about-toolbar">
        <div className="xw-about-filters" role="tablist" aria-label={isZh ? '插件分类' : 'Plugin categories'}>
          {categories.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={category === tab.id}
              className={`xw-about-pill${category === tab.id ? ' is-active' : ''}`}
              onClick={() => setCategory(tab.id)}
            >
              {`${tab.label} (${tab.count})`}
            </button>
          ))}
        </div>
        <input
          type="search"
          data-xw-about-search
          className="xw-about-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={isZh ? '搜索插件名、协议、上游作者…' : 'Search package, license, upstream owner…'}
          aria-label={isZh ? '搜索开源组件' : 'Search open-source components'}
        />
      </div>

      {visible.length === 0 ? (
        <div className="xw-about-empty">
          {isZh ? '没有匹配的发行版插件或声明。' : 'No matching plugins or upstream attributions.'}
        </div>
      ) : (
        <div className="xw-about-list">
          {visible.map((item) => {
            const hasDistinctDistroRepo =
              typeof item.distroRepository === 'string' &&
              item.distroRepository.length > 0 &&
              item.distroRepository !== item.upstreamRepository
            return (
              <article key={item.name} className="xw-about-card" data-xw-about-plugin={item.name}>
                <div className="xw-about-card-head">
                  <span className="xw-about-pkg-name">{item.name}</span>
                  <div className="xw-about-badges">
                    <span className="xw-about-badge">{`v${item.version}`}</span>
                    <span className="xw-about-badge">{sourceLabel(item.source, isZh)}</span>
                    <span className="xw-about-badge is-license">{item.license}</span>
                  </div>
                </div>
                <div className="xw-about-owner">
                  {isZh ? `上游贡献方：${item.upstreamOwner}` : `Upstream: ${item.upstreamOwner}`}
                </div>
                <p className="xw-about-notice">{isZh ? item.upstreamNoticeZh : item.upstreamNoticeEn}</p>
                <div className="xw-about-links">
                  <a
                    className="xw-about-link"
                    href={item.upstreamRepository}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {isZh ? '上游仓库 ↗' : 'Upstream ↗'}
                  </a>
                  {hasDistinctDistroRepo && (
                    <a
                      className="xw-about-link"
                      href={item.distroRepository}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {isZh ? '发行版分支 ↗' : 'Distro / Fork ↗'}
                    </a>
                  )}
                  {item.homepage && (
                    <a
                      className="xw-about-link"
                      href={item.homepage}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {isZh ? '主页 ↗' : 'Homepage ↗'}
                    </a>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
