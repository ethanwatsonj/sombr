export type AppMode = 'browser' | 'entity' | 'design-system'

export type NavRailProps = {
  mode: AppMode
  onModeChange: (mode: AppMode) => void
}

function GlobeIcon(): React.JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M3 12h18M12 3c2.5 2.8 3.8 5.8 3.8 9s-1.3 6.2-3.8 9c-2.5-2.8-3.8-5.8-3.8-9s1.3-6.2 3.8-9Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function LayersIcon(): React.JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3.5 3.5 8 12 12.5 20.5 8 12 3.5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M3.5 12.5 12 17l8.5-4.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M3.5 16.5 12 21l8.5-4.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function SwatchIcon(): React.JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect
        x="3.5"
        y="3.5"
        width="8"
        height="8"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <rect
        x="12.5"
        y="3.5"
        width="8"
        height="8"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <rect
        x="3.5"
        y="12.5"
        width="8"
        height="8"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <rect
        x="12.5"
        y="12.5"
        width="8"
        height="8"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </svg>
  )
}

export function NavRail(props: NavRailProps): React.JSX.Element {
  const { mode, onModeChange } = props

  return (
    <nav className="nav-rail" aria-label="App mode">
      <div className="nav-rail-traffic" aria-hidden="true" />
      <div className="nav-rail-items">
        <button
          type="button"
          className={`nav-rail-btn${mode === 'browser' ? ' active' : ''}`}
          aria-label="Browser"
          aria-current={mode === 'browser' ? 'page' : undefined}
          title="Browser"
          onClick={() => onModeChange('browser')}
        >
          <GlobeIcon />
        </button>
        <button
          type="button"
          className={`nav-rail-btn${mode === 'entity' ? ' active' : ''}`}
          aria-label="Entity"
          aria-current={mode === 'entity' ? 'page' : undefined}
          title="Entity"
          onClick={() => onModeChange('entity')}
        >
          <LayersIcon />
        </button>
        <button
          type="button"
          className={`nav-rail-btn${mode === 'design-system' ? ' active' : ''}`}
          aria-label="Design System"
          aria-current={mode === 'design-system' ? 'page' : undefined}
          title="Design System"
          onClick={() => onModeChange('design-system')}
        >
          <SwatchIcon />
        </button>
      </div>
    </nav>
  )
}
