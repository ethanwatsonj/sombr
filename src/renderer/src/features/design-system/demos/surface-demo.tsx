import { Surface, Text } from '@renderer/ui'

export function SurfaceDemo(): React.JSX.Element {
  return (
    <Surface className="design-system-card">
      <Text as="h3" variant="kicker">
        Surface
      </Text>
      <Text as="p" variant="muted">
        Default surface: white panel, hairline border,{' '}
        <code className="design-system-code">rounded-lg</code>. This card is a Surface.
      </Text>
    </Surface>
  )
}
