import { DsPageHeader } from '../DsPageHeader'
import { TypographyDemo } from '../demos/typography-demo'

export function TypographyPage(): React.JSX.Element {
  return (
    <>
      <DsPageHeader
        title="Typography"
        path="ui/text.tsx · styles/tokens.css"
        lede="Plus Jakarta Sans type scale. Prefer Text variants when possible."
      />
      <TypographyDemo detailed />
    </>
  )
}
