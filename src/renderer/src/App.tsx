import { FormEvent, useEffect, useRef, useState } from 'react'
import DOMPurify from 'dompurify'
import type { NoteMessage, NotesStore, NavState } from '../../preload/index'

type ReaderState =
  | null
  | {
      title: string
      byline: string
      contentHtml: string
      url: string
    }
  | { error: string; title: string; url: string }

function formatTime(iso: string): string {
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
  const [store, setStore] = useState<NotesStore>({ messages: [] })
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [agentMode, setAgentMode] = useState('offline stub')
  const [readerOpen, setReaderOpen] = useState(false)
  const [reader, setReader] = useState<ReaderState>(null)
  const threadEnd = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void window.browserNotes.notesLoad().then(setStore)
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
          <p>Single space · local JSON · messaging-style</p>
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
