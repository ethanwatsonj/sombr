import { Button, Surface, Text } from '@renderer/ui'

export function ButtonDemo(): React.JSX.Element {
  return (
    <Surface className="design-system-card">
      <Text as="h3" variant="kicker">
        Button
      </Text>
      <div className="design-system-row">
        <Button variant="primary">Primary</Button>
        <Button variant="outline">Outline</Button>
        <Button variant="submit">Submit</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="quiet">Quiet</Button>
        <Button variant="outline" disabled>
          Disabled
        </Button>
      </div>
    </Surface>
  )
}
