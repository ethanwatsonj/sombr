import { DsPageHeader } from '../DsPageHeader'
import { ExplodedAsteriskDemo } from '../demos/exploded-asterisk-demo'

export function ExplodedAsteriskPage(): React.JSX.Element {
  return (
    <>
      <DsPageHeader
        title="ExplodedAsterisk"
        path="ui/exploded-asterisk.tsx"
        lede="Decorative mark — wheel-angled spokes with a gap at the center. Inherits currentColor."
      />
      <div className="design-system-gallery">
        <ExplodedAsteriskDemo />
      </div>
    </>
  )
}
