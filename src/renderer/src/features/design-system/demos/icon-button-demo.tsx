import { IconButton, Surface, Text } from '@renderer/ui'

export function IconButtonDemo(): React.JSX.Element {
  return (
    <Surface className="design-system-card">
      <Text as="h3" variant="kicker">
        IconButton
      </Text>
      <div className="design-system-row">
        <IconButton aria-label="Back">←</IconButton>
        <IconButton aria-label="Forward">→</IconButton>
        <IconButton aria-label="Reload">↻</IconButton>
        <IconButton aria-label="Close" disabled>
          ×
        </IconButton>
      </div>
    </Surface>
  )
}
