import { ExplodedAsterisk, Surface, Text } from '@renderer/ui'

export function ExplodedAsteriskDemo(): React.JSX.Element {
  return (
    <Surface className="design-system-card">
      <Text as="h3" variant="kicker">
        ExplodedAsterisk
      </Text>
      <div className="design-system-row">
        <ExplodedAsterisk size={14} />
        <ExplodedAsterisk size={20} />
        <ExplodedAsterisk size={28} />
        <span className="text-muted">
          <ExplodedAsterisk size={20} />
        </span>
      </div>
    </Surface>
  )
}
