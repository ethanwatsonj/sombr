import type { NavState } from '../../../../preload/index'

export type TabsSidebarProps = {
  nav: NavState
}

function tabLabel(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '')
    return host || url
  } catch {
    return url || 'New tab'
  }
}

export function TabsSidebar(props: TabsSidebarProps): React.JSX.Element {
  const { nav } = props
  const label = tabLabel(nav.url)

  return (
    <aside className="tabs-column">
      <div className="tabs-list">
        <button
          type="button"
          className="tab-row active"
          title={nav.url}
          aria-current="page"
        >
          <span className="tab-row-title">{label}</span>
          <span className="tab-row-url">{nav.url}</span>
        </button>
      </div>
    </aside>
  )
}
