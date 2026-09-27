import {
  DS_GROUP_LABELS,
  DS_NAV,
  type DsNavGroup,
  type DsPageId
} from './registry'

export type DesignSystemSidebarProps = {
  activeId: DsPageId
  onSelect: (id: DsPageId) => void
}

const GROUPS: Array<DsNavGroup | undefined> = [undefined, 'foundations', 'components']

export function DesignSystemSidebar(props: DesignSystemSidebarProps): React.JSX.Element {
  const { activeId, onSelect } = props

  return (
    <aside className="design-system-column" aria-label="Design system">
      <div className="design-system-nav-header">
        <h2>Design System</h2>
      </div>
      <nav className="design-system-nav" aria-label="Design system pages">
        {GROUPS.map((group) => {
          const items = DS_NAV.filter((item) => item.group === group)
          if (items.length === 0) return null
          return (
            <div key={group ?? 'top'} className="design-system-nav-group">
              {group ? (
                <div className="design-system-nav-group-label">{DS_GROUP_LABELS[group]}</div>
              ) : null}
              <ul className="design-system-nav-list">
                {items.map((item) => {
                  const active = item.id === activeId
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`design-system-nav-item${active ? ' active' : ''}`}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => onSelect(item.id)}
                      >
                        {item.label}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </nav>
    </aside>
  )
}
