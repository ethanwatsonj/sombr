import { useEffect, useState } from 'react'
import type {
  CollectFinding,
  Entity,
  EntityAiProfile,
  EntityLink,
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
  onRename: (name: string) => void
  onOpenLink: (url: string) => void
  onCheckForUpdates: () => Promise<void>
  onPinFinding: (findingId: string) => void
  onUnpinFinding: (findingId: string) => void
}): React.JSX.Element {
  const {
    entity,
    busy,
    profileUi,
    aiConfigured,
    onRename,
    onOpenLink,
    onCheckForUpdates,
    onPinFinding,
    onUnpinFinding
  } = props
  const [nameDraft, setNameDraft] = useState(entity.name)
  const [updateBusy, setUpdateBusy] = useState(false)
  const [updateError, setUpdateError] = useState<string | null>(null)

  useEffect(() => {
    setNameDraft(entity.name)
    setUpdateError(null)
  }, [entity.id, entity.name])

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

  async function handleCheckForUpdates(): Promise<void> {
    setUpdateBusy(true)
    setUpdateError(null)
    try {
      await onCheckForUpdates()
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : String(err))
    } finally {
      setUpdateBusy(false)
    }
  }

  return (
    <div className="entity-page">
      <article className="entity-dossier entity-newspaper">
        <header className="entity-masthead">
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
              <button
                type="button"
                className="submit-btn"
                onClick={() => void handleCheckForUpdates()}
              >
                Try again
              </button>
            </div>
          ) : null}

          {deck ? <p className="entity-deck">{deck}</p> : null}

          {!deck && !loading && profileUi.status !== 'error' ? (
            <p className="entity-deck entity-deck-empty">
              No deck yet — check for updates or add a capture digest.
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
          </div>

          {updateBusy ? (
            <div className="entity-state entity-state-loading" aria-live="polite">
              Checking for updates…
            </div>
          ) : null}

          {updateError ? (
            <div className="entity-state entity-state-error" role="alert">
              <p>{updateError}</p>
              <button
                type="button"
                className="submit-btn"
                onClick={() => void handleCheckForUpdates()}
              >
                Try again
              </button>
            </div>
          ) : null}

          {!updateBusy && !updateError && feedFindings.length > 0 ? (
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

          {!updateBusy && !updateError && findings.length === 0 ? (
            <div className="entity-state">
              <p className="field-hint">
                No updates yet — use Check for updates in the bar above to surface created
                work and coverage.
              </p>
            </div>
          ) : null}

          {!updateBusy &&
          !updateError &&
          findings.length > 0 &&
          feedFindings.length === 0 ? (
            <p className="field-hint">All findings are pinned.</p>
          ) : null}

          {collect && !updateBusy ? (
            <p className="entity-profile-meta">
              {collect.mode === 'heuristic' ? 'Heuristic' : 'AI'}
              {collect.collectedAt ? ` · ${formatGeneratedAt(collect.collectedAt)}` : ''}
            </p>
          ) : null}
        </section>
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
