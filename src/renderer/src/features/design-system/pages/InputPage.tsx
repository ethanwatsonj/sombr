import { DsPageHeader } from '../DsPageHeader'
import { InputDemo } from '../demos/input-demo'

export function InputPage(): React.JSX.Element {
  return (
    <>
      <DsPageHeader
        title="Input"
        path="ui/input.tsx"
        lede="Single-line text field. Default, placeholder, and disabled states."
      />
      <div className="design-system-gallery">
        <InputDemo />
      </div>
    </>
  )
}
