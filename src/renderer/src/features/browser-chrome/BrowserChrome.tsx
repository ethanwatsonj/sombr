import type { FormEvent, ReactNode } from 'react'
import type { NavState } from '../../../../preload/index'
import type { AppMode } from '@renderer/features/nav-rail/NavRail'
import { Button, ExplodedAsterisk, IconButton, Input } from '@renderer/ui'

export type WindowChromeProps = {
  mode: AppMode
  nav: NavState
  urlDraft: string
  onUrlDraft: (value: string) => void
  onSubmitUrl: (e: FormEvent) => void
  /** Entity / overlay title shown in entity and design-system modes. */
  title: string
  /** When true, Check for updates is clickable (specific entity selected). */
  canCheckForUpdates: boolean
  checkBusy: boolean
  onCheckForUpdates: () => void
  captureBusy?: boolean
  onStartCapture?: () => void
}

/** Global top bar beside traffic lights — switches with browser / entity / design-system mode. */
export function WindowChrome(props: WindowChromeProps): React.JSX.Element {
  const {
    mode,
    nav,
    urlDraft,
    onUrlDraft,
    onSubmitUrl,
    title,
    canCheckForUpdates,
    checkBusy,
    onCheckForUpdates,
    captureBusy = false,
    onStartCapture
  } = props

  if (mode === 'browser') {
    return (
      <div className="window-chrome">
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
        <IconButton
          className="chrome-capture"
          disabled={captureBusy || !onStartCapture}
          aria-label="Capture current tab as entity"
          title="Capture current tab"
          onClick={onStartCapture}
        >
          <ExplodedAsterisk className="icon-asterisk" size={18} />
        </IconButton>
      </div>
    )
  }

  if (mode === 'design-system') {
    return (
      <div className="window-chrome window-chrome-entity">
        <div className="chrome-entity-label" title={title}>
          {title}
        </div>
      </div>
    )
  }

  return (
    <div className="window-chrome window-chrome-entity">
      <div className="chrome-entity-label" title={title}>
        {title}
      </div>
      <Button
        variant="outline"
        className="chrome-refresh"
        disabled={!canCheckForUpdates || checkBusy}
        onClick={onCheckForUpdates}
      >
        {checkBusy ? 'Checking…' : 'Check for updates'}
      </Button>
    </div>
  )
}

export type BrowserChromeProps = {
  showBrowserSlot: boolean
  children?: ReactNode
  nav: NavState
}

export function BrowserChrome(props: BrowserChromeProps): React.JSX.Element {
  const { showBrowserSlot, children, nav } = props

  return (
    <section className="browser-column">
      {children}

      {showBrowserSlot ? (
        <div className={`browser-slot${nav.isLoading ? ' loading' : ''}`} />
      ) : null}
    </section>
  )
}
