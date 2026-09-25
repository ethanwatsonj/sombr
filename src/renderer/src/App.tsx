import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import DOMPurify from 'dompurify'
import type {
  CollectFinding,
  Entity,
  EntityAiProfile,
  EntityLink,
  EntityType,
  EntitiesStore,
  LinkPreview,
  NavState,
  PageDigest
} from '../../preload/index'

type ReaderState =
  | null
  | {
      title: string
      byline: string
      contentHtml: string
      url: string
    }
  | { error: string; title: string; url: string }

type EntityDraft = {
  name: string
  type: EntityType | null
  summary: string
  linkUrl: string
  linkLabel: string
  pageTitle: string
  digestMode: 'heuristic' | 'ai' | 'gemini' | null
  candidateCount: number
}

type ProfileUiState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; profile: EntityAiProfile; aiConfigured: boolean }
  | { status: 'error'; message: string; profile?: EntityAiProfile | null }

type QuickLinkKind =
  | 'linkedin'
  | 'youtube'
  | 'x'
  | 'github'
  | 'substack'
  | 'portfolio'
  | 'other'

const QUICK_LINK_ORDER: QuickLinkKind[] = [
  'linkedin',
  'youtube',
  'x',
  'github',
  'substack',
  'portfolio',
  'other'
]

const QUICK_LINK_LABELS: Record<QuickLinkKind, string> = {
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  x: 'X',
  github: 'GitHub',
  substack: 'Substack',
  portfolio: 'Portfolio',
  other: 'Link'
}

function typeLabel(type: EntityType | null): string {
  if (type === 'person') return 'Person'
  if (type === 'project') return 'Project'
  if (type === 'area') return 'Area'
  return 'Untyped'
}

function classifyLink(url: string): QuickLinkKind {
  let host = ''
  try {
    host = new URL(url).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    host = url.toLowerCase()
  }
  if (/(^|\.)linkedin\.com$/.test(host)) return 'linkedin'
  if (/(^|\.)youtube\.com$/.test(host) || /(^|\.)youtu\.be$/.test(host)) return 'youtube'
  if (/(^|\.)x\.com$/.test(host) || /(^|\.)twitter\.com$/.test(host)) return 'x'
  if (/(^|\.)github\.com$/.test(host)) return 'github'
  if (/(^|\.)substack\.com$/.test(host)) return 'substack'
  if (
    /portfolio|read\.cv|notion\.site|about\.me|carrd\.co|behance\.net|dribbble\.com/i.test(
      host
    ) ||
    /\/(portfolio|about|work|projects)\b/i.test(url)
  ) {
    return 'portfolio'
  }
  return 'other'
}

function wireKicker(kind: CollectFinding['kind']): string {
  if (kind === 'created') return 'New work'
  if (kind === 'about') return 'About them'
  if (kind === 'presence') return 'On the internet'
  return 'Note'
}

function deckFromEntity(
  entity: Entity,
  profile: EntityAiProfile | null | undefined
): string {
  const blurb = profile?.blurb?.trim()
  if (blurb) return blurb
  const desc = entity.description.trim()
  if (!desc) return ''
  const first = desc.split(/\n+/).map((l) => l.trim()).find(Boolean) || ''
  return first.length > 220 ? `${first.slice(0, 217)}…` : first
}

function sortQuickLinks(links: EntityLink[]): EntityLink[] {
  return [...links].sort((a, b) => {
    const ka = QUICK_LINK_ORDER.indexOf(classifyLink(a.url))
    const kb = QUICK_LINK_ORDER.indexOf(classifyLink(b.url))
    return ka - kb
  })
}

function normalizeUrl(raw: string): string {
  const t = raw.trim()
  if (!t) return ''
  if (/^https?:\/\//i.test(t)) return t
  if (/^www\./i.test(t)) return `https://${t}`
  return `https://${t}`
}

function draftFromDigest(digest: PageDigest): EntityDraft {
  return {
    name: digest.name || digest.title || 'Untitled',
    type: digest.type,
    summary: digest.summary,
    linkUrl: digest.linkUrl || digest.url,
    linkLabel: digest.linkLabel || '',
    pageTitle: digest.title,
    digestMode: digest.mode,
    candidateCount: digest.candidateLinks?.length ?? 0
  }
}

const emptyDraft = (): EntityDraft => ({
  name: 'Untitled',
  type: null,
  summary: '',
  linkUrl: '',
  linkLabel: '',
  pageTitle: '',
  digestMode: null,
  candidateCount: 0
})

function formatGeneratedAt(iso: string): string {
  try {
    return new Date(iso).toLocaleString()
  } catch {
    return iso
  }
}

export default function App(): React.JSX.Element {
  const [nav, setNav] = useState<NavState>({
    url: 'https://example.com/',
    canGoBack: false,
    canGoForward: false,
    isLoading: false
  })
  const [urlDraft, setUrlDraft] = useState(nav.url)
  const [entitiesStore, setEntitiesStore] = useState<EntitiesStore>({ entities: [] })
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [draftOpen, setDraftOpen] = useState(false)
  const [entityDraft, setEntityDraft] = useState<EntityDraft>(emptyDraft)
  const [digestError, setDigestError] = useState<string | null>(null)
  const [digesting, setDigesting] = useState(false)
  const [presenceStatus, setPresenceStatus] = useState<string | null>(null)
  const [linkUrl, setLinkUrl] = useState('')
  const [linkLabel, setLinkLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [readerOpen, setReaderOpen] = useState(false)
  const [reader, setReader] = useState<ReaderState>(null)
  const [profileUi, setProfileUi] = useState<ProfileUiState>({ status: 'idle' })
  const [aiConfigured, setAiConfigured] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const renameInputRef = useRef<HTMLInputElement>(null)
  const draftNameRef = useRef<HTMLInputElement>(null)
  const profileRequestRef = useRef(0)

  const entityPageOpen = Boolean(selectedEntityId) && !draftOpen

  useEffect(() => {
    void window.browserNotes.entitiesLoad().then(setEntitiesStore)
    void window.browserNotes.navGetState().then((s) => {
      setNav(s)
      setUrlDraft(s.url)
    })
    void window.browserNotes.aiStatus().then((s) => setAiConfigured(s.configured))
    const offNav = window.browserNotes.onNavState((s) => {
      setNav(s)
      setUrlDraft(s.url)
    })
    const offArchive = window.browserNotes.onOpenArchive(() => {
      setDraftOpen(false)
      setDigestError(null)
      setPresenceStatus(null)
      setArchiveOpen(true)
      setSelectedEntityId(null)
      setProfileUi({ status: 'idle' })
      void window.browserNotes.browserSetVisible(true)
    })
    const offSettings = window.browserNotes.onOpenSettings(() => {
      setSettingsOpen(true)
    })
    return () => {
      offNav()
      offArchive()
      offSettings()
    }
  }, [])

  useEffect(() => {
    if (renamingId) renameInputRef.current?.focus()
  }, [renamingId])

  useEffect(() => {
    if (draftOpen && !digesting) {
      requestAnimationFrame(() => {
        draftNameRef.current?.focus()
        draftNameRef.current?.select()
      })
    }
  }, [draftOpen, digesting])

  // Hide BrowserView while the entity dossier occupies the main pane.
  useEffect(() => {
    void window.browserNotes.browserSetVisible(!entityPageOpen)
    return () => {
      void window.browserNotes.browserSetVisible(true)
    }
  }, [entityPageOpen])

  const visibleEntities = useMemo(
    () =>
      entitiesStore.entities.filter((e) => (archiveOpen ? e.archived : !e.archived)),
    [entitiesStore.entities, archiveOpen]
  )

  const archivedCount = useMemo(
    () => entitiesStore.entities.filter((e) => e.archived).length,
    [entitiesStore.entities]
  )

  const selectedEntity =
    entitiesStore.entities.find((e) => e.id === selectedEntityId) ?? null

  function closeArchive(): void {
    setArchiveOpen(false)
    const stillArchived = entitiesStore.entities.find(
      (e) => e.id === selectedEntityId && e.archived
    )
    if (stillArchived) {
      setSelectedEntityId(null)
      setProfileUi({ status: 'idle' })
      void window.browserNotes.browserSetVisible(true)
    }
  }

  async function loadEntityProfile(entityId: string, force = false): Promise<void> {
    const req = ++profileRequestRef.current
    setProfileUi({ status: 'loading' })
    try {
      const result = await window.browserNotes.entitiesProfile({ entityId, force })
      if (req !== profileRequestRef.current) return
      setEntitiesStore(result.store)
      setAiConfigured(result.aiConfigured)
      setProfileUi({
        status: 'ready',
        profile: result.profile,
        aiConfigured: result.aiConfigured
      })
    } catch (err) {
      if (req !== profileRequestRef.current) return
      const msg = err instanceof Error ? err.message : String(err)
      const cached =
        entitiesStore.entities.find((e) => e.id === entityId)?.aiProfile ?? null
      setProfileUi({ status: 'error', message: msg, profile: cached })
    }
  }

  useEffect(() => {
    if (!selectedEntityId || draftOpen) {
      setProfileUi({ status: 'idle' })
      return
    }
    const entity = entitiesStore.entities.find((e) => e.id === selectedEntityId)
    if (!entity) return
    if (entity.aiProfile?.blurb) {
      setProfileUi({
        status: 'ready',
        profile: entity.aiProfile,
        aiConfigured
      })
      return
    }
    void loadEntityProfile(selectedEntityId, false)
    // Only re-fetch when selection changes; store updates after profile save shouldn't loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEntityId, draftOpen])

  async function submitUrl(e: FormEvent): Promise<void> {
    e.preventDefault()
    setSelectedEntityId(null)
    setReaderOpen(false)
    setReader(null)
    await window.browserNotes.browserSetVisible(true)
    await window.browserNotes.navGo(urlDraft)
  }

  function returnToBrowser(): void {
    setSelectedEntityId(null)
    setProfileUi({ status: 'idle' })
    void window.browserNotes.browserSetVisible(true)
  }

  async function toggleReader(): Promise<void> {
    if (entityPageOpen) returnToBrowser()
    if (readerOpen) {
      setReaderOpen(false)
      return
    }
    setBusy(true)
    try {
      const result = await window.browserNotes.pageReader()
      if (!result.ok) {
        setReader({ error: result.error, title: result.title, url: result.url })
      } else {
        setReader({
          title: result.title,
          byline: result.byline,
          contentHtml: DOMPurify.sanitize(result.content),
          url: result.url
        })
      }
      setReaderOpen(true)
    } finally {
      setBusy(false)
    }
  }

  async function startCaptureFromTab(): Promise<void> {
    setArchiveOpen(false)
    setSelectedEntityId(null)
    setDigestError(null)
    setPresenceStatus(null)
    setDraftOpen(true)
    setDigesting(true)
    setEntityDraft(emptyDraft())
    setBusy(true)
    void window.browserNotes.browserSetVisible(true)
    try {
      const result = await window.browserNotes.pageDigest()
      if (!result.ok) {
        setDigestError(result.error || 'Could not read the current tab.')
        setEntityDraft({
          ...emptyDraft(),
          name: 'Untitled',
          linkUrl: nav.url,
          pageTitle: nav.url
        })
        return
      }
      setEntityDraft(draftFromDigest(result.digest))
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setDigestError(msg)
      setEntityDraft({
        ...emptyDraft(),
        linkUrl: nav.url,
        pageTitle: nav.url
      })
    } finally {
      setDigesting(false)
      setBusy(false)
    }
  }

  async function confirmEntityDraft(): Promise<void> {
    const name = entityDraft.name.trim() || 'Untitled'
    const seedUrl = entityDraft.linkUrl.trim()
      ? normalizeUrl(entityDraft.linkUrl.trim())
      : ''
    setBusy(true)
    setPresenceStatus(null)
    try {
      const links: EntityLink[] = seedUrl
        ? [
            {
              id: crypto.randomUUID(),
              url: seedUrl,
              label: entityDraft.linkLabel.trim() || 'Captured page'
            }
          ]
        : []
      const next = await window.browserNotes.entitiesCreate({
        name,
        type: entityDraft.type,
        description: entityDraft.summary.trim(),
        links
      })
      setEntitiesStore(next)
      const created = next.entities[0]
      setDraftOpen(false)
      setEntityDraft(emptyDraft())
      if (!created) return
      setSelectedEntityId(created.id)

      setPresenceStatus('Scanning for online presence…')
      try {
        const presence = await window.browserNotes.entitiesCollectPresence({
          entityId: created.id,
          seedUrl: seedUrl || undefined
        })
        setEntitiesStore(presence.store)
        if (presence.added.length) {
          setPresenceStatus(
            `Added ${presence.added.length} presence link${presence.added.length === 1 ? '' : 's'}: ${presence.added.map((a) => a.label).join(', ')}.`
          )
        } else {
          setPresenceStatus('Presence scan done — no extra links found on the page.')
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        setPresenceStatus(`Presence scan skipped: ${msg}`)
      }
      // Build dossier after presence so the digest includes scan notes/links.
      await loadEntityProfile(created.id, true)
    } finally {
      setBusy(false)
    }
  }

  async function commitRename(id: string): Promise<void> {
    const next = renameDraft.trim() || 'Untitled'
    setRenamingId(null)
    const entity = entitiesStore.entities.find((e) => e.id === id)
    if (!entity || next === entity.name) return
    setBusy(true)
    try {
      setEntitiesStore(await window.browserNotes.entitiesUpdate({ id, name: next }))
    } finally {
      setBusy(false)
    }
  }

  async function patchEntity(
    id: string,
    patch: {
      name?: string
      type?: EntityType | null
      description?: string
      links?: EntityLink[]
      archived?: boolean
      pinnedFindingIds?: string[]
    }
  ): Promise<void> {
    setBusy(true)
    try {
      const next = await window.browserNotes.entitiesUpdate({ id, ...patch })
      setEntitiesStore(next)
    } finally {
      setBusy(false)
    }
  }

  async function addLink(): Promise<void> {
    if (!selectedEntity) return
    const url = linkUrl.trim()
    if (!url) return
    const links: EntityLink[] = [
      ...selectedEntity.links,
      {
        id: crypto.randomUUID(),
        url: normalizeUrl(url) || url,
        label: linkLabel.trim()
      }
    ]
    await patchEntity(selectedEntity.id, { links })
    setLinkUrl('')
    setLinkLabel('')
  }

  async function removeLink(linkId: string): Promise<void> {
    if (!selectedEntity) return
    await patchEntity(selectedEntity.id, {
      links: selectedEntity.links.filter((l) => l.id !== linkId)
    })
  }

  async function runManualCollect(entityId: string): Promise<void> {
    setBusy(true)
    try {
      const result = await window.browserNotes.entitiesManualCollect({ entityId })
      setEntitiesStore(result.store)
      setAiConfigured(result.aiConfigured)
    } finally {
      setBusy(false)
    }
  }

  function selectEntity(id: string): void {
    setDraftOpen(false)
    setReaderOpen(false)
    setReader(null)
    setSelectedEntityId(id)
  }

  return (
    <div className="app">
      <aside className="entities-column">
        <header className="entities-header">
          {archiveOpen ? (
            <>
              <h2>Archive</h2>
              <button
                type="button"
                className="ghost header-done"
                onClick={closeArchive}
              >
                Done
              </button>
            </>
          ) : (
            <>
              <h2>Entities</h2>
              <button
                type="button"
                className="icon-btn"
                disabled={busy || digesting}
                aria-label="Capture current tab as entity"
                title="Capture current tab"
                onClick={() => void startCaptureFromTab()}
              >
                {/* Exploded asterisk — irregular rays, gaps at center (not a clean +) */}
                <svg
                  className="icon-asterisk"
                  width="14"
                  height="14"
                  viewBox="0 0 14 14"
                  aria-hidden="true"
                >
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.35"
                    strokeLinecap="round"
                  >
                    <path d="M7.15 1.35 L6.9 4.85" />
                    <path d="M7.05 9.05 L6.8 12.55" />
                    <path d="M1.45 6.9 L4.95 7.2" />
                    <path d="M9.0 6.8 L12.5 7.15" />
                    <path d="M3.05 2.95 L5.35 5.45" />
                    <path d="M8.7 8.5 L11.15 11.2" />
                    <path d="M11.0 3.15 L8.45 5.35" />
                    <path d="M5.55 8.55 L2.9 10.95" />
                  </g>
                </svg>
              </button>
            </>
          )}
        </header>

        {archiveOpen && !draftOpen ? (
          <p className="archive-banner" aria-live="polite">
            {archivedCount === 0
              ? 'No archived entities.'
              : `${archivedCount} archived entit${archivedCount === 1 ? 'y' : 'ies'}.`}
          </p>
        ) : null}

        {draftOpen ? (
          <div className="entity-draft">
            <div className="entity-draft-title">Capture draft</div>
            {digesting ? (
              <p className="field-hint">Reading current tab…</p>
            ) : null}
            {digestError ? <p className="draft-error">{digestError}</p> : null}
            {!digesting && entityDraft.pageTitle ? (
              <p className="field-hint draft-source">
                From: {entityDraft.pageTitle}
                {entityDraft.digestMode
                  ? ` · ${entityDraft.digestMode === 'heuristic' ? 'heuristic' : 'AI'}`
                  : ''}
              </p>
            ) : null}
            <label className="field">
              <span>Name</span>
              <input
                ref={draftNameRef}
                value={entityDraft.name}
                onChange={(e) =>
                  setEntityDraft((d) => ({ ...d, name: e.target.value }))
                }
                disabled={busy || digesting}
              />
            </label>
            <label className="field">
              <span>Type</span>
              <select
                value={entityDraft.type ?? ''}
                onChange={(e) => {
                  const v = e.target.value
                  setEntityDraft((d) => ({
                    ...d,
                    type: v === '' ? null : (v as EntityType)
                  }))
                }}
                disabled={busy || digesting}
              >
                <option value="">No type</option>
                <option value="person">Person</option>
                <option value="project">Project</option>
                <option value="area">Area</option>
              </select>
            </label>
            <label className="field">
              <span>Link (capture hook)</span>
              <input
                value={entityDraft.linkUrl}
                onChange={(e) =>
                  setEntityDraft((d) => ({ ...d, linkUrl: e.target.value }))
                }
                disabled={busy || digesting}
                placeholder="https://…"
              />
            </label>
            <label className="field">
              <span>Breakdown</span>
              <textarea
                value={entityDraft.summary}
                onChange={(e) =>
                  setEntityDraft((d) => ({ ...d, summary: e.target.value }))
                }
                rows={4}
                disabled={busy || digesting}
                placeholder="What this page appears to be…"
              />
            </label>
            {entityDraft.candidateCount > 0 ? (
              <p className="field-hint">
                {entityDraft.candidateCount} presence link
                {entityDraft.candidateCount === 1 ? '' : 's'} spotted — will scan on
                confirm.
              </p>
            ) : null}
            <div className="entity-draft-actions">
              <button
                type="button"
                className="ghost"
                disabled={busy || digesting}
                onClick={() => {
                  setDraftOpen(false)
                  setEntityDraft(emptyDraft())
                  setDigestError(null)
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="submit-btn"
                disabled={busy || digesting || !entityDraft.name.trim()}
                onClick={() => void confirmEntityDraft()}
              >
                Confirm
              </button>
            </div>
          </div>
        ) : null}

        {presenceStatus && !draftOpen ? (
          <p className="presence-status" aria-live="polite">
            {presenceStatus}
          </p>
        ) : null}

        <div className="entity-list">
          {visibleEntities.length === 0 && !draftOpen ? (
            <div className="empty">
              {archiveOpen
                ? 'Archive is empty. Archive an entity from its dossier page.'
                : 'Open a page, then press + to capture it as an entity.'}
            </div>
          ) : (
            visibleEntities.map((entity) => {
              const isRenaming = renamingId === entity.id
              return (
                <div
                  key={entity.id}
                  className={`entity-row${selectedEntityId === entity.id ? ' selected' : ''}`}
                  onClick={() => {
                    if (!isRenaming) selectEntity(entity.id)
                  }}
                  onDoubleClick={() => {
                    setRenamingId(entity.id)
                    setRenameDraft(entity.name)
                  }}
                >
                  {isRenaming ? (
                    <input
                      ref={renameInputRef}
                      className="entity-rename"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onBlur={() => void commitRename(entity.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void commitRename(entity.id)
                        }
                        if (e.key === 'Escape') {
                          setRenamingId(null)
                          setRenameDraft(entity.name)
                        }
                      }}
                      onClick={(e) => e.stopPropagation()}
                    />
                  ) : (
                    <>
                      <span className="entity-row-name">{entity.name}</span>
                      {entity.type ? (
                        <span className="entity-row-type">{typeLabel(entity.type)}</span>
                      ) : null}
                    </>
                  )}
                </div>
              )
            })
          )}
        </div>
      </aside>

      <section className="browser-column">
        <div className="chrome">
          {entityPageOpen ? (
            <>
              <button type="button" className="primary" onClick={returnToBrowser}>
                Browser
              </button>
              <div className="chrome-entity-label" title={selectedEntity?.name}>
                {selectedEntity?.name || 'Entity'}
              </div>
              <button
                type="button"
                disabled={busy || profileUi.status === 'loading' || !selectedEntity}
                onClick={() => {
                  if (selectedEntity) void loadEntityProfile(selectedEntity.id, true)
                }}
              >
                Refresh
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={!nav.canGoBack}
                onClick={() => void window.browserNotes.navBack()}
                aria-label="Back"
              >
                ←
              </button>
              <button
                type="button"
                disabled={!nav.canGoForward}
                onClick={() => void window.browserNotes.navForward()}
                aria-label="Forward"
              >
                →
              </button>
              <button
                type="button"
                onClick={() => void window.browserNotes.navReload()}
                aria-label="Reload"
              >
                ↻
              </button>
              <form className="url-form" onSubmit={(e) => void submitUrl(e)}>
                <input
                  value={urlDraft}
                  onChange={(e) => setUrlDraft(e.target.value)}
                  spellCheck={false}
                  aria-label="Address"
                />
              </form>
              <button
                type="button"
                className={readerOpen ? 'primary' : undefined}
                disabled={busy}
                onClick={() => void toggleReader()}
              >
                Reader
              </button>
            </>
          )}
        </div>

        {entityPageOpen && selectedEntity ? (
          <EntityPage
            entity={selectedEntity}
            busy={busy}
            profileUi={profileUi}
            aiConfigured={aiConfigured}
            linkUrl={linkUrl}
            linkLabel={linkLabel}
            onLinkUrl={setLinkUrl}
            onLinkLabel={setLinkLabel}
            onRename={(name) => void patchEntity(selectedEntity.id, { name })}
            onType={(type) => void patchEntity(selectedEntity.id, { type })}
            onDescription={(description) =>
              void patchEntity(selectedEntity.id, { description })
            }
            onAddLink={() => void addLink()}
            onRemoveLink={(id) => void removeLink(id)}
            onOpenLink={(url) => {
              returnToBrowser()
              void window.browserNotes.navGo(url)
            }}
            onArchive={() => {
              const wasArchived = selectedEntity.archived
              void patchEntity(selectedEntity.id, {
                archived: !selectedEntity.archived
              }).then(() => {
                if (!wasArchived) {
                  // Just archived — leave dossier; open Archive if wanted via File menu.
                  returnToBrowser()
                } else {
                  // Unarchived from Archive view — return to active Entities list.
                  setArchiveOpen(false)
                }
              })
            }}
            onRefresh={() => void loadEntityProfile(selectedEntity.id, true)}
            onManualCollect={() => runManualCollect(selectedEntity.id)}
            onPinFinding={(findingId) => {
              const pinned = selectedEntity.pinnedFindingIds ?? []
              if (pinned.includes(findingId) || pinned.length >= 3) return
              void patchEntity(selectedEntity.id, {
                pinnedFindingIds: [...pinned, findingId].slice(0, 3)
              })
            }}
            onUnpinFinding={(findingId) => {
              const pinned = selectedEntity.pinnedFindingIds ?? []
              void patchEntity(selectedEntity.id, {
                pinnedFindingIds: pinned.filter((id) => id !== findingId)
              })
            }}
            onBack={returnToBrowser}
          />
        ) : (
          <>
            <div className={`browser-slot${nav.isLoading ? ' loading' : ''}`} />
            {readerOpen && reader ? (
              <div className="reader-pane">
                {'error' in reader ? (
                  <div className="reader-error">
                    <strong>{reader.title || 'Reader'}</strong>
                    <p>{reader.error}</p>
                    <p className="reader-meta">{reader.url}</p>
                  </div>
                ) : (
                  <>
                    <h1>{reader.title}</h1>
                    <div className="reader-meta">
                      {reader.byline ? `${reader.byline} · ` : null}
                      {reader.url}
                    </div>
                    <div
                      className="reader-body"
                      dangerouslySetInnerHTML={{ __html: reader.contentHtml }}
                    />
                  </>
                )}
              </div>
            ) : null}
          </>
        )}
      </section>

      {settingsOpen ? (
        <SettingsModal
          onClose={() => setSettingsOpen(false)}
          onSaved={(configured) => setAiConfigured(configured)}
        />
      ) : null}
    </div>
  )
}

function EntityPage(props: {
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

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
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

function SettingsModal(props: {
  onClose: () => void
  onSaved: (configured: boolean) => void
}): React.JSX.Element {
  const { onClose, onSaved } = props
  const [apiKey, setApiKey] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [model, setModel] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [encryptionAvailable, setEncryptionAvailable] = useState(false)
  const [activeHint, setActiveHint] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void window.browserNotes
      .settingsGet()
      .then((s) => {
        if (cancelled) return
        setApiKey(s.apiKey)
        setBaseUrl(s.baseUrl)
        setModel(s.model)
        setEncryptionAvailable(s.encryptionAvailable)
        if (s.activeSource === 'env' && !s.apiKey) {
          setActiveHint(
            `Using env fallback (${s.activeModel || 'model'} @ ${s.activeBaseUrl || 'default'}). Saving a key here takes priority.`
          )
        } else if (s.configured && s.activeSource === 'settings') {
          setActiveHint(`Active: ${s.activeModel || 'model'} @ ${s.activeBaseUrl || 'default'}`)
        } else {
          setActiveHint(null)
        }
        setLoading(false)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : String(err))
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function save(): Promise<void> {
    setSaving(true)
    setError(null)
    try {
      const saved = await window.browserNotes.settingsSave({
        apiKey,
        baseUrl,
        model
      })
      onSaved(saved.configured)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="settings-overlay" role="dialog" aria-modal="true" aria-label="Settings">
      <div className="settings-modal">
        <header className="settings-modal-header">
          <h2>Settings</h2>
          <button type="button" className="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </button>
        </header>

        <p className="settings-lead">
          Provider-agnostic AI credentials (OpenAI-compatible). Works with OpenAI, Gemini
          OpenAI-compat proxies, LM Studio, Ollama, and similar gateways.
        </p>

        {loading ? (
          <p className="field-hint">Loading…</p>
        ) : (
          <div className="settings-fields">
            <label className="field">
              <span>API key</span>
              <div className="settings-key-row">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="sk-… or provider key"
                  disabled={saving}
                />
                <button
                  type="button"
                  className="ghost"
                  onClick={() => setShowKey((v) => !v)}
                  disabled={saving}
                >
                  {showKey ? 'Hide' : 'Show'}
                </button>
              </div>
            </label>

            <label className="field">
              <span>Base URL (optional)</span>
              <input
                type="text"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                spellCheck={false}
                placeholder="https://api.openai.com/v1"
                disabled={saving}
              />
            </label>

            <label className="field">
              <span>Model (optional)</span>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                spellCheck={false}
                placeholder="gpt-4o-mini"
                disabled={saving}
              />
            </label>

            <p className="field-hint">
              {encryptionAvailable
                ? 'API key is stored encrypted with the OS keychain (safeStorage).'
                : 'OS encryption unavailable — key is stored in local settings JSON.'}
            </p>
            {activeHint ? <p className="field-hint">{activeHint}</p> : null}
            {error ? <p className="draft-error">{error}</p> : null}
          </div>
        )}

        <footer className="settings-modal-footer">
          <button type="button" className="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button
            type="button"
            className="submit-btn"
            disabled={loading || saving}
            onClick={() => void save()}
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </footer>
      </div>
    </div>
  )
}
