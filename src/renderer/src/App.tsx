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

type EntityDraft = {
  name: string
  type: EntityType | null
  description: string
  linkUrl: string
  linkLabel: string
  imageName: string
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

function looksLikeUrl(value: string): boolean {
  const t = value.trim()
  if (/^https?:\/\//i.test(t)) return true
  if (/^www\./i.test(t)) return true
  try {
    const u = new URL(t.includes('://') ? t : `https://${t}`)
    return Boolean(u.hostname.includes('.'))
  } catch {
    return false
  }
}

function normalizeDroppedUrl(raw: string): string {
  const t = raw.trim()
  if (/^https?:\/\//i.test(t)) return t
  if (/^www\./i.test(t)) return `https://${t}`
  return `https://${t}`
}

function humanizeSlug(slug: string): string {
  return slug
    .replace(/[-_+.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function inferNameFromUrl(url: string): { name: string; type: EntityType | null } {
  try {
    const u = new URL(url)
    const host = u.hostname.replace(/^www\./, '')
    const parts = u.pathname.split('/').filter(Boolean)

    if (host.includes('linkedin.com')) {
      const inIdx = parts.findIndex((p) => p === 'in' || p === 'company' || p === 'school')
      if (inIdx >= 0 && parts[inIdx + 1]) {
        const slug = decodeURIComponent(parts[inIdx + 1])
        return {
          name: humanizeSlug(slug),
          type: parts[inIdx] === 'in' ? 'person' : 'project'
        }
      }
    }

    if (host.includes('twitter.com') || host.includes('x.com')) {
      const handle = parts[0]
      if (handle && !['home', 'i', 'search', 'explore'].includes(handle.toLowerCase())) {
        return { name: `@${handle.replace(/^@/, '')}`, type: 'person' }
      }
    }

    if (host.includes('github.com') && parts[0]) {
      return {
        name: parts[1] ? `${parts[0]}/${parts[1]}` : parts[0],
        type: parts[1] ? 'project' : 'person'
      }
    }

    if (parts.length > 0) {
      const last = decodeURIComponent(parts[parts.length - 1]).replace(/\.[a-z0-9]+$/i, '')
      if (last && last.length > 1 && last.length < 60) {
        return { name: humanizeSlug(last), type: null }
      }
    }

    return { name: host, type: null }
  } catch {
    return { name: 'Untitled', type: null }
  }
}

function inferDraftFromDrop(data: DataTransfer): EntityDraft {
  const uri = data.getData('text/uri-list').split(/\r?\n/).find((l) => l && !l.startsWith('#'))
  const plain = data.getData('text/plain').trim()
  const html = data.getData('text/html')
  const file = data.files?.[0]

  let linkUrl = ''
  if (uri && looksLikeUrl(uri)) linkUrl = normalizeDroppedUrl(uri)
  else if (plain && looksLikeUrl(plain.split(/\s+/)[0] || '')) {
    linkUrl = normalizeDroppedUrl(plain.split(/\s+/)[0] || plain)
  } else if (html) {
    const hrefMatch = html.match(/href=["']([^"']+)["']/i)
    if (hrefMatch?.[1] && looksLikeUrl(hrefMatch[1])) {
      linkUrl = normalizeDroppedUrl(hrefMatch[1])
    }
  }

  if (linkUrl) {
    const inferred = inferNameFromUrl(linkUrl)
    let name = inferred.name
    const titleMatch = html?.match(/<[^>]+title=["']([^"']+)["']/i)
    if (titleMatch?.[1]?.trim()) name = titleMatch[1].trim()
    return {
      name,
      type: inferred.type,
      description: '',
      linkUrl,
      linkLabel: '',
      imageName: ''
    }
  }

  if (file && file.type.startsWith('image/')) {
    const base = file.name.replace(/\.[^.]+$/, '') || 'Image'
    return {
      name: humanizeSlug(base) || 'Image',
      type: null,
      description: `Dropped image: ${file.name}`,
      linkUrl: '',
      linkLabel: '',
      imageName: file.name
    }
  }

  if (plain) {
    const firstLine = plain.split(/\r?\n/).find((l) => l.trim()) || plain
    const name = firstLine.trim().slice(0, 80) || 'Untitled'
    return {
      name,
      type: null,
      description: plain.length > 80 ? plain : '',
      linkUrl: '',
      linkLabel: '',
      imageName: ''
    }
  }

  if (file) {
    const base = file.name.replace(/\.[^.]+$/, '') || file.name
    return {
      name: humanizeSlug(base) || 'Untitled',
      type: null,
      description: `Dropped file: ${file.name}`,
      linkUrl: '',
      linkLabel: '',
      imageName: file.type.startsWith('image/') ? file.name : ''
    }
  }

  return {
    name: 'Untitled',
    type: null,
    description: '',
    linkUrl: '',
    linkLabel: '',
    imageName: ''
  }
}

const emptyDraft = (): EntityDraft => ({
  name: 'Untitled',
  type: null,
  description: '',
  linkUrl: '',
  linkLabel: '',
  imageName: ''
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
  const [dragOver, setDragOver] = useState(false)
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
  const dragDepth = useRef(0)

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
    if (draftOpen) {
      requestAnimationFrame(() => {
        draftNameRef.current?.focus()
        draftNameRef.current?.select()
      })
    }
  }, [draftOpen])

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

  async function createUntitledEntity(): Promise<void> {
    setBusy(true)
    try {
      const next = await window.browserNotes.entitiesCreate({ name: 'Untitled' })
      setEntitiesStore(next)
      const created = next.entities[0]
      if (created) {
        setSelectedEntityId(created.id)
        setRenamingId(created.id)
        setRenameDraft(created.name)
      }
    } finally {
      setBusy(false)
    }
  }

  function openDraft(seed?: Partial<EntityDraft>): void {
    setEntityDraft({ ...emptyDraft(), ...seed })
    setDraftOpen(true)
    setSelectedEntityId(null)
  }

  async function submitEntityDraft(): Promise<void> {
    const name = entityDraft.name.trim() || 'Untitled'
    setBusy(true)
    try {
      const links: EntityLink[] = entityDraft.linkUrl.trim()
        ? [
            {
              id: crypto.randomUUID(),
              url: normalizeDroppedUrl(entityDraft.linkUrl.trim()),
              label: entityDraft.linkLabel.trim()
            }
          ]
        : []
      const next = await window.browserNotes.entitiesCreate({
        name,
        type: entityDraft.type,
        description: entityDraft.description,
        links
      })
      setEntitiesStore(next)
      const created = next.entities[0]
      if (created) setSelectedEntityId(created.id)
      setDraftOpen(false)
      setEntityDraft(emptyDraft())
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

  function onSidebarDragEnter(e: React.DragEvent): void {
    e.preventDefault()
    dragDepth.current += 1
    setDragOver(true)
  }

  function onSidebarDragLeave(e: React.DragEvent): void {
    e.preventDefault()
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setDragOver(false)
  }

  function onSidebarDragOver(e: React.DragEvent): void {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  }

  function onSidebarDrop(e: React.DragEvent): void {
    e.preventDefault()
    dragDepth.current = 0
    setDragOver(false)
    openDraft(inferDraftFromDrop(e.dataTransfer))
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
      <aside
        className={`entities-column${dragOver ? ' drop-active' : ''}`}
        onDragEnter={onSidebarDragEnter}
        onDragLeave={onSidebarDragLeave}
        onDragOver={onSidebarDragOver}
        onDrop={onSidebarDrop}
      >
        <header className="entities-header">
          <h2>Entities</h2>
          <button
            type="button"
            className="icon-btn"
            disabled={busy}
            aria-label="New entity"
            title="New entity"
            onClick={() => void createUntitledEntity()}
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

        {dragOver ? (
          <div className="drop-affordance" aria-live="polite">
            Drop to create entity
          </div>
        ) : null}

        {draftOpen ? (
          <div className="entity-draft">
            <div className="entity-draft-title">New entity</div>
            <label className="field">
              <span>Name</span>
              <input
                ref={draftNameRef}
                value={entityDraft.name}
                onChange={(e) =>
                  setEntityDraft((d) => ({ ...d, name: e.target.value }))
                }
                disabled={busy}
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
                disabled={busy}
              >
                <option value="">No type</option>
                <option value="person">Person</option>
                <option value="project">Project</option>
                <option value="area">Area</option>
              </select>
            </label>
            {entityDraft.linkUrl ? (
              <label className="field">
                <span>Link</span>
                <input
                  value={entityDraft.linkUrl}
                  onChange={(e) =>
                    setEntityDraft((d) => ({ ...d, linkUrl: e.target.value }))
                  }
                  disabled={busy}
                />
              </label>
            ) : null}
            {entityDraft.description ? (
              <label className="field">
                <span>Notes</span>
                <textarea
                  value={entityDraft.description}
                  onChange={(e) =>
                    setEntityDraft((d) => ({ ...d, description: e.target.value }))
                  }
                  rows={3}
                  disabled={busy}
                />
              </label>
            ) : null}
            {entityDraft.imageName ? (
              <p className="field-hint">Image: {entityDraft.imageName}</p>
            ) : null}
            <div className="entity-draft-actions">
              <button
                type="button"
                className="ghost"
                disabled={busy}
                onClick={() => {
                  setDraftOpen(false)
                  setEntityDraft(emptyDraft())
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="submit-btn"
                disabled={busy || !entityDraft.name.trim()}
                onClick={() => void submitEntityDraft()}
              >
                Submit
              </button>
            </div>
          </div>
        ) : null}

        <div className="entity-list">
          {visibleEntities.length === 0 && !draftOpen ? (
            <div className="empty">Drop a link or press + to add an entity.</div>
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
