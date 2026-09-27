import { DsPageHeader } from '../DsPageHeader'
import { IconButtonDemo } from '../demos/icon-button-demo'

export function IconButtonPage(): React.JSX.Element {
  return (
    <>
      <DsPageHeader
        title="IconButton"
        path="ui/icon-button.tsx"
        lede="Compact chrome controls. Always pass an accessible label."
      />
      <div className="design-system-gallery">
        <IconButtonDemo />
      </div>
    </>
  )
}
