import { DsPageHeader } from '../DsPageHeader'
import { TextDemo } from '../demos/text-demo'

export function TextPage(): React.JSX.Element {
  return (
    <>
      <DsPageHeader
        title="Text"
        path="ui/text.tsx"
        lede="Typography primitive with variants: masthead, title, body, muted, kicker, hint."
      />
      <div className="design-system-gallery">
        <TextDemo />
      </div>
    </>
  )
}
