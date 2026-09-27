import { DsPageHeader } from '../DsPageHeader'
import { ButtonDemo } from '../demos/button-demo'

export function ButtonPage(): React.JSX.Element {
  return (
    <>
      <DsPageHeader
        title="Button"
        path="ui/button.tsx"
        lede="Variants: primary, outline, submit, ghost, quiet. Built with cva."
      />
      <div className="design-system-gallery">
        <ButtonDemo />
      </div>
    </>
  )
}
