import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import DOMPurify from 'dompurify'
import type {
  Entity,
  EntityLink,
  EntityType,
  EntitiesStore,
  NoteMessage,
  NotesStore,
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
  digestMode: 'heuristic' | 'gemini' | null
  candidateCount: number
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString()
  } catch {
    return iso
  }
}

function typeLabel(type: EntityType | null): string {
  if (type === 'person') return 'Person'
  if (type === 'project') return 'Project'
  if (type === 'area') return 'Area'
  return 'Untyped'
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

export default function App(): React.JSX.Element {
  const [nav, setNav] = useState<NavState>({
    url: 'https://example.com/',
    canGoBack: false,
    canGoForward: false,
    isLoading: false
  })
  const [urlDraft, setUrlDraft] = useState(nav.url)
  const [store, setStore] = useState<NotesStore>({ messages: [] })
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
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [agentMode, setAgentMode] = useState('offline stub')
  const [readerOpen, setReaderOpen] = useState(false)
  const [reader, setReader] = useState<ReaderState>(null)
  const threadEnd = useRef<HTMLDivElement>(null)
  const renameInputRef = useRef<HTMLInputElement>(null)
  const draftNameRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void window.browserNotes.notesLoad().then(setStore)
    void window.browserNotes.entitiesLoad().then(setEntitiesStore)
    void window.browserNotes.navGetState().then((s) => {
      setNav(s)
      setUrlDraft(s.url)
    })
    void window.browserNotes.agentStatus().then((s) => setAgentMode(s.mode))
    return window.browserNotes.onNavState((s) => {
      setNav(s)
      setUrlDraft(s.url)
    })
  }, [])

  useEffect(() => {
    threadEnd.current?.scrollIntoView({ behavior: 'smooth' })
  }, [store.messages.length])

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

  const visibleEntities = useMemo(
    () => entitiesStore.entities.filter((e) => !e.archived),
    [entitiesStore.entities]
  )

  const selectedEntity =
    entitiesStore.entities.find((e) => e.id === selectedEntityId) ?? null

  async function submitUrl(e: FormEvent): Promise<void> {
    e.preventDefault()
    setReaderOpen(false)
    setReader(null)
    await window.browserNotes.navGo(urlDraft)
  }

  async function toggleReader(): Promise<void> {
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

  async function capture(mode: 'page' | 'selection'): Promise<void> {
    setBusy(true)
    try {
      setStore(await window.browserNotes.pageCapture(mode))
    } finally {
      setBusy(false)
    }
  }

  async function sendNote(): Promise<void> {
    const body = draft.trim()
    if (!body) return
    setBusy(true)
    try {
      const next = await window.browserNotes.notesAdd({ kind: 'user', body })
      setStore(next)
      setDraft('')
    } finally {
      setBusy(false)
    }
  }

  async function runAgent(mode: 'summarize' | 'outline' | 'draft'): Promise<void> {
    setBusy(true)
    try {
      const result = await window.browserNotes.agentRun({
        mode,
        prompt: draft.trim()
      })
      setStore(result.store)
      setAgentMode(result.agentMode)
      if (mode === 'draft') setDraft('')
    } finally {
      setBusy(false)
    }
  }

  async function startCaptureFromTab(): Promise<void> {
    setSelectedEntityId(null)
    setDigestError(null)
    setPresenceStatus(null)
    setDraftOpen(true)
    setDigesting(true)
    setEntityDraft(emptyDraft())
    setBusy(true)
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
        url,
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

  function renderMessage(msg: NoteMessage): React.JSX.Element {
    return (
      <article key={msg.id} className={`msg ${msg.kind}`}>
        <div className="msg-kind">{msg.kind.toUpperCase()}</div>
        {msg.title ? <div className="msg-title">{msg.title}</div> : null}
        {msg.url ? <div className="msg-url">{msg.url}</div> : null}
        <div className="msg-body">{msg.body}</div>
        <div className="msg-time">{formatTime(msg.createdAt)}</div>
      </article>
    )
  }

  return (
    <div className="app">
      <aside className="entities-column">
        <header className="entities-header">
          <h2>Entities</h2>
          <button
            type="button"
            className="icon-btn"
            disabled={busy || digesting}
            aria-label="Capture current tab as entity"
            title="Capture current tab"
            onClick={() => void startCaptureFromTab()}
          >
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path
                d="M7 1.5v11M1.5 7h11"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>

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
                  ? ` · ${entityDraft.digestMode === 'gemini' ? 'Gemini' : 'heuristic'}`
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
              Open a page, then press + to capture it as an entity.
            </div>
          ) : (
            visibleEntities.map((entity) => {
              const isRenaming = renamingId === entity.id
              return (
                <div
                  key={entity.id}
                  className={`entity-row${selectedEntityId === entity.id ? ' selected' : ''}`}
                  onClick={() => {
                    if (!isRenaming) {
                      setSelectedEntityId(entity.id)
                      setDraftOpen(false)
                    }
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

        {selectedEntity && !draftOpen ? (
          <EntityDetail
            entity={selectedEntity}
            busy={busy}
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
            onArchive={() =>
              void patchEntity(selectedEntity.id, {
                archived: !selectedEntity.archived
              })
            }
            onClose={() => setSelectedEntityId(null)}
          />
        ) : null}
      </aside>

      <section className="browser-column">
        <div className="chrome">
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
        </div>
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
      </section>

      <aside className="notes-column">
        <header className="notes-header">
          <h2>Notes</h2>
          <p>
            {selectedEntity
              ? `Global thread · space for ${selectedEntity.name} later`
              : 'Single space · local JSON · messaging-style'}
          </p>
        </header>

        <div className="thread">
          {store.messages.length === 0 ? (
            <div className="empty">
              Capture a page or write a note to start the thread.
            </div>
          ) : (
            store.messages.map(renderMessage)
          )}
          <div ref={threadEnd} />
        </div>

        <div className="composer">
          <div className="actions">
            <button type="button" disabled={busy} onClick={() => void capture('page')}>
              Capture page
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void capture('selection')}
            >
              Capture selection
            </button>
            <button type="button" disabled={busy} onClick={() => void runAgent('summarize')}>
              Summarize
            </button>
            <button type="button" disabled={busy} onClick={() => void runAgent('outline')}>
              Outline
            </button>
            <button type="button" disabled={busy} onClick={() => void runAgent('draft')}>
              Draft note
            </button>
          </div>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a note or a draft tone/prompt for the agent..."
          />
          <div className="composer-row">
            <span className="agent-status">Agent: {agentMode}</span>
            <button
              type="button"
              className="send"
              disabled={busy || !draft.trim()}
              onClick={() => void sendNote()}
            >
              Send note
            </button>
          </div>
        </div>
      </aside>
    </div>
  )
}

function EntityDetail(props: {
  entity: Entity
  busy: boolean
  linkUrl: string
  linkLabel: string
  onLinkUrl: (v: string) => void
  onLinkLabel: (v: string) => void
  onRename: (name: string) => void
  onType: (type: EntityType | null) => void
  onDescription: (description: string) => void
  onAddLink: () => void
  onRemoveLink: (id: string) => void
  onArchive: () => void
  onClose: () => void
}): React.JSX.Element {
  const {
    entity,
    busy,
    linkUrl,
    linkLabel,
    onLinkUrl,
    onLinkLabel,
    onRename,
    onType,
    onDescription,
    onAddLink,
    onRemoveLink,
    onArchive,
    onClose
  } = props
  const [nameDraft, setNameDraft] = useState(entity.name)
  const [descDraft, setDescDraft] = useState(entity.description)

  useEffect(() => {
    setNameDraft(entity.name)
    setDescDraft(entity.description)
  }, [entity.id, entity.name, entity.description])

  return (
    <div className="entity-detail">
      <div className="entity-detail-top">
        <strong>Detail</strong>
        <button type="button" className="ghost" onClick={onClose}>
          Close
        </button>
      </div>

      <label className="field">
        <span>Name</span>
        <input
          value={nameDraft}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={() => {
            const next = nameDraft.trim()
            if (next && next !== entity.name) onRename(next)
            else setNameDraft(entity.name)
          }}
          disabled={busy}
        />
      </label>

      <label className="field">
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

      <label className="field">
        <span>Description</span>
        <textarea
          value={descDraft}
          onChange={(e) => setDescDraft(e.target.value)}
          onBlur={() => {
            if (descDraft !== entity.description) onDescription(descDraft)
          }}
          rows={3}
          disabled={busy}
          placeholder="Optional notes about this entity…"
        />
      </label>

      <div className="field">
        <span>Links</span>
        {entity.links.length === 0 ? (
          <p className="field-hint">No links yet.</p>
        ) : (
          <ul className="link-list">
            {entity.links.map((link) => (
              <li key={link.id}>
                <div className="link-meta">
                  <span className="link-label">{link.label || 'Link'}</span>
                  <button
                    type="button"
                    className="link-url"
                    title={link.url}
                    onClick={() => void window.browserNotes.navGo(link.url)}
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
          <button type="button" disabled={busy || !linkUrl.trim()} onClick={onAddLink}>
            Add link
          </button>
        </div>
      </div>

      <button type="button" className="archive-btn" disabled={busy} onClick={onArchive}>
        {entity.archived ? 'Unarchive' : 'Archive'}
      </button>
    </div>
  )
}
