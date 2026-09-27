import { DsPageHeader } from '../DsPageHeader'
import { ColorsDemo } from '../demos/colors-demo'

export function ColorsPage(): React.JSX.Element {
  return (
    <>
      <DsPageHeader
        title="Colors"
        path="styles/tokens.css"
        lede="Scale ramps and semantic role tokens. Prefer semantic names in components."
      />
      <ColorsDemo detailed />
    </>
  )
}
