import { Text } from '@renderer/ui'

export function GettingStartedDemo(): React.JSX.Element {
  return (
    <section className="design-system-section" aria-labelledby="ds-howto">
      <Text as="h2" id="ds-howto" variant="title">
        How to extend
      </Text>
      <ol className="design-system-steps">
        <li>
          Edit or add CSS variables in{' '}
          <code className="design-system-code">src/renderer/src/styles/tokens.css</code>.
        </li>
        <li>
          Create <code className="design-system-code">ui/my-thing.tsx</code> — Tailwind + tokens via
          utilities like <code className="design-system-code">bg-primary</code>,{' '}
          <code className="design-system-code">text-muted</code>, or scale steps like{' '}
          <code className="design-system-code">bg-gray-200</code> /{' '}
          <code className="design-system-code">text-red-800</code>. Use{' '}
          <code className="design-system-code">cn()</code> /{' '}
          <code className="design-system-code">cva</code> for variants.
        </li>
        <li>
          Export from <code className="design-system-code">ui/index.ts</code>, add a demo under{' '}
          <code className="design-system-code">features/design-system/demos/</code>, a page under{' '}
          <code className="design-system-code">pages/</code>, then register it in{' '}
          <code className="design-system-code">registry.ts</code>.
        </li>
      </ol>
    </section>
  )
}
