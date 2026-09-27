import { useState } from 'react'
import { Input, Surface, Text } from '@renderer/ui'

export function InputDemo(): React.JSX.Element {
  const [value, setValue] = useState('Ethan Watson')

  return (
    <Surface className="design-system-card">
      <Text as="h3" variant="kicker">
        Input
      </Text>
      <div className="design-system-stack">
        <Input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label="Demo name"
        />
        <Input placeholder="Placeholder…" aria-label="Placeholder demo" />
        <Input disabled value="Disabled" aria-label="Disabled demo" />
      </div>
    </Surface>
  )
}
