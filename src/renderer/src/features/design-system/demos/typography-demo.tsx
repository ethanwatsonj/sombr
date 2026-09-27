import { Text } from '@renderer/ui'
import { TYPE_SCALE } from '../data'

export type TypographyDemoProps = {
  detailed?: boolean
}

export function TypographyDemo(props: TypographyDemoProps = {}): React.JSX.Element {
  const { detailed = false } = props

  return (
    <section className="design-system-section" aria-labelledby="ds-type">
      <Text as="h2" id="ds-type" variant="title">
        Type scale
      </Text>
      {detailed ? (
        <Text as="p" variant="muted" className="design-system-section-lede">
          Plus Jakarta Sans — wired as <code className="design-system-code">--font-sans</code>.
          Prefer <code className="design-system-code">Text</code> variants when possible.
        </Text>
      ) : null}
      <div className="design-system-type-list">
        {TYPE_SCALE.map((row) => (
          <div key={row.name} className="design-system-type-row">
            <div className="design-system-type-meta">
              <span className="design-system-type-name">{row.name}</span>
              <code className="design-system-code">
                {row.size} · {row.weight} · {row.tracking}
              </code>
            </div>
            <p className={`design-system-type-sample ${row.className}`}>{row.sample}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
