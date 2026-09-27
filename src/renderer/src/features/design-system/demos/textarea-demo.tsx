import { useState } from 'react'
import { Surface, Text, Textarea } from '@renderer/ui'

export function TextareaDemo(): React.JSX.Element {
  const [value, setValue] = useState('Short note about this entity…')

  return (
    <Surface className="design-system-card">
      <Text as="h3" variant="kicker">
        Textarea
      </Text>
      <Textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        rows={3}
        aria-label="Demo notes"
      />
    </Surface>
  )
}
