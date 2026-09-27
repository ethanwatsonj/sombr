import { DsPageHeader } from '../DsPageHeader'
import { GettingStartedDemo } from '../demos/getting-started-demo'

export function GettingStartedPage(): React.JSX.Element {
  return (
    <>
      <DsPageHeader
        title="Getting started"
        lede="How to extend Sombr’s local design system as a design engineer."
      />
      <GettingStartedDemo />
    </>
  )
}
