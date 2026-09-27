import { DsPageHeader } from '../DsPageHeader'
import { SurfaceDemo } from '../demos/surface-demo'

export function SurfacePage(): React.JSX.Element {
  return (
    <>
      <DsPageHeader
        title="Surface"
        path="ui/surface.tsx"
        lede="White panel with hairline border and rounded-lg — base for cards and panels."
      />
      <div className="design-system-gallery">
        <SurfaceDemo />
      </div>
    </>
  )
}
