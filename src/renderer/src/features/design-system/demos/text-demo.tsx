import { Surface, Text } from '@renderer/ui'

export function TextDemo(): React.JSX.Element {
  return (
    <Surface className="design-system-card">
      <Text as="h3" variant="kicker">
        Text
      </Text>
      <div className="design-system-stack">
        <Text variant="masthead" as="span" className="!text-[28px]">
          Masthead
        </Text>
        <Text variant="title">Title</Text>
        <Text variant="body">Body — reading copy at 13px.</Text>
        <Text variant="muted">Muted — secondary detail.</Text>
        <Text variant="kicker">Kicker</Text>
        <Text variant="hint">Hint — captions and helper text.</Text>
      </div>
    </Surface>
  )
}
