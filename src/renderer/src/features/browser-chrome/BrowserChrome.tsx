import type { FormEvent, ReactNode } from 'react'
import type { NavState } from '../../../../preload/index'
import type { ProfileUiState, ReaderState } from '@renderer/lib/entity-helpers'
import { Button, Input } from '@renderer/ui'

export type BrowserChromeProps = {
  entityPageOpen: boolean
  entityEmptyOpen: boolean
  designSystemOpen: boolean
  entityName: string | undefined
  busy: boolean
  profileUi: ProfileUiState
  nav: NavState
  urlDraft: string
  readerOpen: boolean
  reader: ReaderState
  onUrlDraft: (value: string) => void
  onSubmitUrl: (e: FormEvent) => void
  onRefreshProfile: () => void
  onToggleReader: () => void
  children?: ReactNode
}

export function BrowserChrome(props: BrowserChromeProps): React.JSX.Element {
  const {
    entityPageOpen,
    entityEmptyOpen,
    designSystemOpen,
    entityName,
    busy,
    profileUi,
    nav,
    urlDraft,
    readerOpen,
    reader,
    onUrlDraft,
    onSubmitUrl,
    onRefreshProfile,
    onToggleReader,
    children
  } = props

  const overlayOpen = entityPageOpen || entityEmptyOpen || designSystemOpen

  return (
    <section className="browser-column">
      <div className="chrome">
        {overlayOpen ? (
          <>
            <div
              className="chrome-entity-label"
              title={
                designSystemOpen
                  ? 'Design System'
                  : entityPageOpen
                    ? entityName
                    : 'Entities'
              }
            >
              {designSystemOpen
                ? 'Design System'
                : entityPageOpen
                  ? entityName || 'Entity'
                  : 'Entities'}
            </div>
            {entityPageOpen ? (
              <Button
                variant="outline"
                className="chrome-refresh"
                disabled={busy || profileUi.status === 'loading' || !entityName}
                onClick={onRefreshProfile}
              >
                Refresh
              </Button>
            ) : null}
          </>
        ) : (
          <>
            <Button
              variant="outline"
              disabled={!nav.canGoBack}
              onClick={() => void window.browserNotes.navBack()}
              aria-label="Back"
            >
              ←
            </Button>
            <Button
              variant="outline"
              disabled={!nav.canGoForward}
              onClick={() => void window.browserNotes.navForward()}
              aria-label="Forward"
            >
              →
            </Button>
            <Button
              variant="outline"
              onClick={() => void window.browserNotes.navReload()}
              aria-label="Reload"
            >
              ↻
            </Button>
            <form className="url-form" onSubmit={onSubmitUrl}>
              <Input
                value={urlDraft}
                onChange={(e) => onUrlDraft(e.target.value)}
                spellCheck={false}
                aria-label="Address"
              />
            </form>
            <Button
              variant={readerOpen ? 'primary' : 'outline'}
              disabled={busy}
              onClick={onToggleReader}
            >
              Reader
            </Button>
          </>
        )}
      </div>

      {children}

      {!overlayOpen ? (
        <>
          <div className={`browser-slot${nav.isLoading ? ' loading' : ''}`} />
          {readerOpen && reader ? <ReaderPane reader={reader} /> : null}
        </>
      ) : null}
    </section>
  )
}

function ReaderPane(props: { reader: NonNullable<ReaderState> }): React.JSX.Element {
  const { reader } = props
  return (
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
  )
}
