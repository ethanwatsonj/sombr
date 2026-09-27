import { DsPageHeader } from '../DsPageHeader'
import { TextareaDemo } from '../demos/textarea-demo'

export function TextareaPage(): React.JSX.Element {
  return (
    <>
      <DsPageHeader
        title="Textarea"
        path="ui/textarea.tsx"
        lede="Multi-line text field for notes and descriptions."
      />
      <div className="design-system-gallery">
        <TextareaDemo />
      </div>
    </>
  )
}
