import { useEffect, useState } from 'react'
import type {
  CollectFinding,
  Entity,
  EntityAiProfile,
  EntityLink,
  EntityType,
  LinkPreview
} from '../../../../preload/index'
import {
  QUICK_LINK_LABELS,
  classifyLink,
  deckFromEntity,
  formatGeneratedAt,
  sortQuickLinks,
  typeLabel,
  wireKicker,
  domainOf,
  type ProfileUiState
} from '@renderer/lib/entity-helpers'
export function EntityPage(props: {
  entity: Entity
  busy: boolean
  profileUi: ProfileUiState
  aiConfigured: boolean
  linkUrl: string
  linkLabel: string
  onLinkUrl: (v: string) => void
  onLinkLabel: (v: string) => void
  onRename: (name: string) => void
  onType: (type: EntityType | null) => void
  onDescription: (description: string) => void
  onAddLink: () => void
  onRemoveLink: (id: string) => void
  onOpenLink: (url: string) => void
  onArchive: () => void
  onRefresh: () => void
  onManualCollect: () => Promise<void>
  onPinFinding: (findingId: string) => void
  onUnpinFinding: (findingId: string) => void
  onBack: () => void
}): React.JSX.Element {
  const {
    entity,
    busy,
    profileUi,
    aiConfigured,
    linkUrl,
    linkLabel,
    onLinkUrl,
    onLinkLabel,
    onRename,
    onType,
    onDescription,
    onAddLink,
    onRemoveLink,
    onOpenLink,
    onArchive,
    onRefresh,
    onManualCollect,
    onPinFinding,
    onUnpinFinding,
    onBack
  } = props
  const [nameDraft, setNameDraft] = useState(entity.name)
  const [descDraft, setDescDraft] = useState(entity.description)
  const [collectBusy, setCollectBusy] = useState(false)
  const [collectError, setCollectError] = useState<string | null>(null)

  useEffect(() => {
    setNameDraft(entity.name)
    setDescDraft(entity.description)
    setCollectError(null)
  }, [entity.id, entity.name, entity.description])

  const profile: EntityAiProfile | null | undefined =
    profileUi.status === 'ready'
      ? profileUi.profile
      : profileUi.status === 'error'
        ? profileUi.profile
        : entity.aiProfile

  const loading = profileUi.status === 'loading'
  const collect = entity.manualCollect ?? null
  const findings = collect?.findings ?? []
  const pinnedIds = entity.pinnedFindingIds ?? []
  const pinnedFindings = pinnedIds
    .map((id) => findings.find((f) => f.id === id))
    .filter((f): f is CollectFinding => Boolean(f))
  const feedFindings = [...findings]
    .filter((f) => !pinnedIds.includes(f.id))
    .sort((a, b) => {
      const ta = Date.parse(a.foundAt || '') || 0
      const tb = Date.parse(b.foundAt || '') || 0
      return tb - ta
    })
  const quickLinks = sortQuickLinks(entity.links)
  const deck = deckFromEntity(entity, profile)
  const canPinMore = pinnedFindings.length < 3

  async function handleManualCollect(): Promise<void> {
    setCollectBusy(true)
    setCollectError(null)
    try {
      await onManualCollect()
    } catch (err) {
      setCollectError(err instanceof Error ? err.message : String(err))
    } finally {
      setCollectBusy(false)
    }
  }

  return (
    <div className="entity-page">
      <article className="entity-dossier entity-newspaper">
        <header className="entity-masthead">
          <div className="entity-masthead-nav">
            <button type="button" className="ghost" onClick={onBack}>
              ← Browser
            </button>
            <div className="entity-masthead-actions">
              <button
                type="button"
                className="ghost quiet-action"
                disabled={busy || collectBusy}
                onClick={() => void handleManualCollect()}
              >
                {collectBusy ? 'Collecting…' : 'Manual collect'}
              </button>
              <button
                type="button"
                className="ghost quiet-action"
                disabled={busy || loading}
                onClick={onRefresh}
              >
                {loading ? 'Refreshing…' : 'Refresh'}
              </button>
              <button type="button" className="ghost" disabled={busy} onClick={onArchive}>
                {entity.archived ? 'Unarchive' : 'Archive'}
              </button>
            </div>
          </div>

          <p className="entity-masthead-type">{typeLabel(entity.type)}</p>
          <input
            className="entity-dossier-title"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={() => {
              const next = nameDraft.trim()
              if (next && next !== entity.name) onRename(next)
              else setNameDraft(entity.name)
            }}
            disabled={busy}
            aria-label="Entity name"
          />

          {loading && !deck ? (
            <p className="entity-deck entity-deck-loading" aria-live="polite">
              Building dossier…
            </p>
          ) : null}

          {profileUi.status === 'error' && !deck ? (
            <div className="entity-state entity-state-error" role="alert">
              <p>{profileUi.message}</p>
              <button type="button" className="submit-btn" onClick={onRefresh}>
                Try again
              </button>
            </div>
          ) : null}

          {deck ? <p className="entity-deck">{deck}</p> : null}

          {!deck && !loading && profileUi.status !== 'error' ? (
            <p className="entity-deck entity-deck-empty">
              No deck yet — refresh the profile or add a capture digest.
            </p>
          ) : null}

          {profile?.error ? (
            <p className="entity-profile-warn">{profile.error}</p>
          ) : null}
          {!aiConfigured ? (
            <p className="entity-profile-meta">
              Open Sombr → Settings… (⌘,) for richer AI dossiers.
            </p>
          ) : null}
        </header>

        {quickLinks.length > 0 ? (
          <nav className="entity-quick-links" aria-label="Quick links">
            {quickLinks.map((link) => {
              const kind = classifyLink(link.url)
              const label =
                kind === 'other'
                  ? link.label || QUICK_LINK_LABELS.other
                  : QUICK_LINK_LABELS[kind]
              return (
                <button
                  key={link.id}
                  type="button"
                  className="quick-link-chip"
                  title={link.url}
                  onClick={() => onOpenLink(link.url)}
                >
                  <span className="quick-link-kind">{label}</span>
                </button>
              )
            })}
          </nav>
        ) : null}

        <section className="entity-section entity-pinned">
          <div className="entity-section-head">
            <h3>Pinned</h3>
            <span className="entity-section-meta">{pinnedFindings.length}/3</span>
          </div>
          {pinnedFindings.length === 0 ? (
            <p className="field-hint">
              Pin up to three findings from the feed to keep them above the fold.
            </p>
          ) : (
            <ul className="pinned-list">
              {pinnedFindings.map((finding) => (
                <li key={finding.id} className="pinned-card">
                  <div className="pinned-card-top">
                    <span className="wire-kicker">{wireKicker(finding.kind)}</span>
                    <button
                      type="button"
                      className="ghost quiet-action"
                      disabled={busy}
                      onClick={() => onUnpinFinding(finding.id)}
                    >
                      Unpin
                    </button>
                  </div>
                  <strong className="pinned-title">{finding.title}</strong>
                  {finding.snippet ? (
                    <p className="pinned-snippet">{finding.snippet}</p>
                  ) : null}
                  {finding.url ? (
                    <PrimaryLinkPreviews
                      links={[
                        {
                          id: finding.id,
                          url: finding.url,
                          label: finding.title
                        }
                      ]}
                      onOpenLink={onOpenLink}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="entity-section entity-feed">
          <div className="entity-section-head">
            <h3>Feed</h3>
            <button
              type="button"
              className="ghost quiet-action"
              disabled={busy || collectBusy}
              onClick={() => void handleManualCollect()}
            >
              {collectBusy ? 'Collecting…' : collect ? 'Collect again' : 'Manual collect'}
            </button>
          </div>

          {collectBusy ? (
            <div className="entity-state entity-state-loading" aria-live="polite">
              Collecting findings…
            </div>
          ) : null}

          {collectError ? (
            <div className="entity-state entity-state-error" role="alert">
              <p>{collectError}</p>
              <button
                type="button"
                className="submit-btn"
                onClick={() => void handleManualCollect()}
              >
                Try again
              </button>
            </div>
          ) : null}

          {!collectBusy && !collectError && feedFindings.length > 0 ? (
            <ul className="feed-list">
              {feedFindings.map((finding) => (
                <li key={finding.id} className="feed-item">
                  <div className="feed-item-top">
                    <span className="wire-kicker">{wireKicker(finding.kind)}</span>
                    <div className="feed-item-actions">
                      {canPinMore ? (
                        <button
                          type="button"
                          className="ghost quiet-action"
                          disabled={busy}
                          onClick={() => onPinFinding(finding.id)}
                        >
                          Pin
                        </button>
                      ) : null}
                      {finding.foundAt ? (
                        <time className="feed-time" dateTime={finding.foundAt}>
                          {formatGeneratedAt(finding.foundAt)}
                        </time>
                      ) : null}
                    </div>
                  </div>
                  <strong className="feed-title">{finding.title}</strong>
                  {finding.snippet ? (
                    <p className="feed-snippet">{finding.snippet}</p>
                  ) : null}
                  {finding.url ? (
                    <PrimaryLinkPreviews
                      links={[
                        {
                          id: finding.id,
                          url: finding.url,
                          label: finding.title
                        }
                      ]}
                      onOpenLink={onOpenLink}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}

          {!collectBusy && !collectError && findings.length === 0 ? (
            <div className="entity-state">
              <p className="field-hint">
                No collect yet — run Manual collect to surface created work and coverage.
              </p>
              <button
                type="button"
                className="submit-btn"
                disabled={busy || collectBusy}
                onClick={() => void handleManualCollect()}
              >
                Manual collect
              </button>
            </div>
          ) : null}

          {!collectBusy &&
          !collectError &&
          findings.length > 0 &&
          feedFindings.length === 0 ? (
            <p className="field-hint">All findings are pinned.</p>
          ) : null}

          {collect && !collectBusy ? (
            <p className="entity-profile-meta">
              {collect.mode === 'heuristic' ? 'Heuristic' : 'AI'}
              {collect.collectedAt ? ` · ${formatGeneratedAt(collect.collectedAt)}` : ''}
            </p>
          ) : null}
          {collect?.error ? (
            <p className="entity-profile-warn">{collect.error}</p>
          ) : null}
        </section>

        <details className="entity-edit">
          <summary>Edit</summary>
          <div className="entity-edit-body">
            <label className="entity-type-field">
              <span>Type</span>
              <select
                value={entity.type ?? ''}
                onChange={(e) => {
                  const v = e.target.value
                  onType(v === '' ? null : (v as EntityType))
                }}
                disabled={busy}
              >
                <option value="">No type</option>
                <option value="person">Person</option>
                <option value="project">Project</option>
                <option value="area">Area</option>
              </select>
            </label>

            <div className="entity-edit-block">
              <h4>Capture digest</h4>
              <textarea
                className="entity-digest-input"
                value={descDraft}
                onChange={(e) => setDescDraft(e.target.value)}
                onBlur={() => {
                  if (descDraft !== entity.description) onDescription(descDraft)
                }}
                rows={4}
                disabled={busy}
                placeholder="Digest from + capture — used as AI input…"
              />
            </div>

            {profile?.facts && profile.facts.length > 0 ? (
              <div className="entity-edit-block">
                <h4>Facts</h4>
                <ul className="entity-facts">
                  {profile.facts.map((fact) => (
                    <li key={fact}>{fact}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {profile?.presence && profile.presence.length > 0 ? (
              <div className="entity-edit-block">
                <h4>Notable presence</h4>
                <ul className="entity-facts">
                  {profile.presence.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="entity-edit-block">
              <h4>Links</h4>
              {entity.links.length === 0 ? (
                <p className="field-hint">No links yet.</p>
              ) : (
                <ul className="link-list entity-page-links">
                  {entity.links.map((link) => (
                    <li key={link.id}>
                      <div className="link-meta">
                        <span className="link-label">{link.label || 'Link'}</span>
                        <button
                          type="button"
                          className="link-url"
                          title={link.url}
                          onClick={() => onOpenLink(link.url)}
                        >
                          {link.url}
                        </button>
                      </div>
                      <button
                        type="button"
                        className="ghost"
                        disabled={busy}
                        onClick={() => onRemoveLink(link.id)}
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="link-add">
                <input
                  value={linkLabel}
                  onChange={(e) => onLinkLabel(e.target.value)}
                  placeholder="Label (optional)"
                  disabled={busy}
                />
                <input
                  value={linkUrl}
                  onChange={(e) => onLinkUrl(e.target.value)}
                  placeholder="https://…"
                  disabled={busy}
                />
                <button
                  type="button"
                  disabled={busy || !linkUrl.trim()}
                  onClick={onAddLink}
                >
                  Add link
                </button>
              </div>
            </div>
          </div>
        </details>
      </article>
    </div>
  )
}

function PrimaryLinkPreviews(props: {
  links: EntityLink[]
  onOpenLink: (url: string) => void
}): React.JSX.Element {
  const { links, onOpenLink } = props
  const [expandedId, setExpandedId] = useState<string | null>(links[0]?.id ?? null)

  useEffect(() => {
    setExpandedId((prev) => {
      if (prev && links.some((l) => l.id === prev)) return prev
      return links[0]?.id ?? null
    })
  }, [links])

  return (
    <div className="link-preview-stack">
      {links.map((link) => (
        <LinkPreviewCard
          key={link.id}
          link={link}
          expanded={expandedId === link.id}
          onToggle={() =>
            setExpandedId((id) => (id === link.id ? null : link.id))
          }
          onOpen={() => onOpenLink(link.url)}
        />
      ))}
    </div>
  )
}

function LinkPreviewCard(props: {
  link: EntityLink
  expanded: boolean
  onToggle: () => void
  onOpen: () => void
}): React.JSX.Element {
  const { link, expanded, onToggle, onOpen } = props
  const [preview, setPreview] = useState<LinkPreview | null>(null)
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [imgBroken, setImgBroken] = useState(false)

  useEffect(() => {
    let cancelled = false
    setStatus('loading')
    setError(null)
    setImgBroken(false)
    void window.browserNotes
      .linksPreview({ url: link.url })
      .then((p) => {
        if (cancelled) return
        setPreview(p)
        setStatus('ready')
      })
      .catch((err) => {
        if (cancelled) return
        const msg = err instanceof Error ? err.message : String(err)
        setError(msg)
        setStatus('error')
        setPreview({
          url: link.url,
          title: link.label || domainOf(link.url),
          domain: domainOf(link.url),
          description: '',
          faviconUrl: '',
          imageUrl: null,
          screenshotDataUrl: null,
          source: 'fallback',
          fetchedAt: new Date().toISOString(),
          error: msg
        })
      })
    return () => {
      cancelled = true
    }
  }, [link.url, link.label])

  async function refreshPreview(): Promise<void> {
    setStatus('loading')
    setError(null)
    setImgBroken(false)
    try {
      const p = await window.browserNotes.linksPreview({ url: link.url, force: true })
      setPreview(p)
      setStatus('ready')
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setError(msg)
      setStatus('error')
    }
  }

  const title = preview?.title || link.label || domainOf(link.url)
  const domain = preview?.domain || domainOf(link.url)
  const visual = !imgBroken
    ? preview?.screenshotDataUrl || preview?.imageUrl || null
    : null
  const favicon = preview?.faviconUrl || ''

  return (
    <article className={`link-preview-card${expanded ? ' expanded' : ''}`}>
      <button type="button" className="link-preview-row" onClick={onToggle}>
        <span className="link-preview-favicon" aria-hidden="true">
          {favicon ? (
            <img
              src={favicon}
              alt=""
              width={16}
              height={16}
              onError={(e) => {
                ;(e.target as HTMLImageElement).style.display = 'none'
              }}
            />
          ) : (
            <span className="link-preview-favicon-fallback" />
          )}
        </span>
        <span className="link-preview-row-text">
          <span className="link-preview-title">{title}</span>
          <span className="link-preview-domain">{domain}</span>
        </span>
        <span className="link-preview-chevron" aria-hidden="true">
          {expanded ? '▴' : '▾'}
        </span>
      </button>

      {expanded ? (
        <div className="link-preview-body">
          {status === 'loading' && !visual ? (
            <div className="link-preview-skeleton" aria-live="polite">
              Loading preview…
            </div>
          ) : null}

          {visual ? (
            <button
              type="button"
              className="link-preview-thumb"
              onClick={onOpen}
              title="Open in browser"
            >
              <img
                src={visual}
                alt={`Preview of ${title}`}
                onError={() => setImgBroken(true)}
              />
            </button>
          ) : status !== 'loading' ? (
            <button
              type="button"
              className="link-preview-thumb link-preview-thumb-empty"
              onClick={onOpen}
            >
              <span>{domain}</span>
              <span className="field-hint">No thumbnail yet — open in browser</span>
            </button>
          ) : null}

          {preview?.description ? (
            <p className="link-preview-excerpt">{preview.description}</p>
          ) : null}

          {(error || preview?.error) && !visual ? (
            <p className="link-preview-warn">{error || preview?.error}</p>
          ) : null}

          <div className="link-preview-actions">
            <button type="button" className="submit-btn" onClick={onOpen}>
              Open in Browser
            </button>
            <button
              type="button"
              className="ghost"
              disabled={status === 'loading'}
              onClick={() => void refreshPreview()}
            >
              {status === 'loading' ? 'Fetching…' : 'Refresh preview'}
            </button>
          </div>
        </div>
      ) : null}
    </article>
  )
}
