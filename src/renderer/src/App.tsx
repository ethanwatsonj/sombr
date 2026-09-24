import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import DOMPurify from 'dompurify'
import type {
  Entity,
  EntityLink,
  EntityType,
  EntitiesStore,
  NoteMessage,
  NotesStore,
  NavState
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

type EntityFilter = 'all' | EntityType | 'untyped' | 'archived'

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
  const [entityFilter, setEntityFilter] = useState<EntityFilter>('all')
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null)
  const [createName, setCreateName] = useState('')
  const [linkUrl, setLinkUrl] = useState('')
  const [linkLabel, setLinkLabel] = useState('')
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [agentMode, setAgentMode] = useState('offline stub')
  const [readerOpen, setReaderOpen] = useState(false)
  const [reader, setReader] = useState<ReaderState>(null)
  const threadEnd = useRef<HTMLDivElement>(null)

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

  const filteredEntities = useMemo(() => {
    return entitiesStore.entities.filter((e) => {
      if (entityFilter === 'archived') return e.archived
      if (e.archived) return false
      if (entityFilter === 'all') return true
      if (entityFilter === 'untyped') return e.type === null
      return e.type === entityFilter
    })
  }, [entitiesStore.entities, entityFilter])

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

  async function createEntity(e: FormEvent): Promise<void> {
    e.preventDefault()
    const name = createName.trim()
    if (!name) return
    setBusy(true)
    try {
      const next = await window.browserNotes.entitiesCreate({ name })
      setEntitiesStore(next)
      setCreateName('')
      const created = next.entities[0]
      if (created) setSelectedEntityId(created.id)
      if (entityFilter === 'archived') setEntityFilter('all')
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

  const filters: { id: EntityFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'person', label: 'People' },
    { id: 'project', label: 'Projects' },
    { id: 'area', label: 'Areas' },
    { id: 'untyped', label: 'Untyped' },
    { id: 'archived', label: 'Archived' }
  ]

  return (
    <div className="app">
      <aside className="entities-column">
        <header className="entities-header">
          <h2>Entities</h2>
          <p>People · projects · areas</p>
        </header>

        <form className="entity-create" onSubmit={(e) => void createEntity(e)}>
          <input
            value={createName}
            onChange={(e) => setCreateName(e.target.value)}
            placeholder="New entity name…"
            aria-label="New entity name"
          />
          <button type="submit" disabled={busy || !createName.trim()}>
            Add
          </button>
        </form>

        <div className="entity-filters" role="tablist" aria-label="Entity filters">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={entityFilter === f.id}
              className={entityFilter === f.id ? 'active' : undefined}
              onClick={() => setEntityFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="entity-list">
          {filteredEntities.length === 0 ? (
            <div className="empty">
              {entityFilter === 'archived'
                ? 'No archived entities.'
                : entitiesStore.entities.length === 0
                  ? 'No entities yet. Add a person, project, or area to follow later.'
                  : 'Nothing in this filter.'}
            </div>
          ) : (
            filteredEntities.map((entity) => (
              <button
                key={entity.id}
                type="button"
                className={`entity-row${selectedEntityId === entity.id ? ' selected' : ''}${entity.archived ? ' archived' : ''}`}
                onClick={() => setSelectedEntityId(entity.id)}
              >
                <span className="entity-row-name">{entity.name}</span>
                <span className="entity-row-type">{typeLabel(entity.type)}</span>
              </button>
            ))
          )}
        </div>

        {selectedEntity ? (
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
          <p className="field-hint">No links yet. Add social or site URLs for later capture.</p>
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
