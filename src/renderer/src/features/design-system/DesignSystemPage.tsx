import { getDsPage, type DsPageId } from './registry'

export type DesignSystemPageProps = {
  activeId: DsPageId
}

export function DesignSystemPage(props: DesignSystemPageProps): React.JSX.Element {
  const { activeId } = props
  const { Page } = getDsPage(activeId)

  return (
    <div className="design-system-page">
      <div className="design-system-inner">
        <Page />
      </div>
    </div>
  )
}
