import { Text } from '@renderer/ui'
import { COLOR_SCALES, COLOR_TOKENS, SCALE_STEPS, STEP_ROLES } from '../data'

export type ColorsDemoProps = {
  /** When true, show step-role legend and full semantic grid (focused page). */
  detailed?: boolean
}

export function ColorsDemo(props: ColorsDemoProps = {}): React.JSX.Element {
  const { detailed = false } = props

  return (
    <>
      <section className="design-system-section" aria-labelledby="ds-scales">
        <Text as="h2" id="ds-scales" variant="title">
          Color scales
        </Text>
        {detailed ? (
          <Text as="p" variant="muted" className="design-system-section-lede">
            Ten steps per hue — Geist / Tailwind style. Use{' '}
            <code className="design-system-code">bg-gray-100</code>,{' '}
            <code className="design-system-code">text-red-800</code>, or{' '}
            <code className="design-system-code">var(--color-blue-700)</code>. Prefer semantic
            tokens below for app chrome.
          </Text>
        ) : null}

        {detailed ? (
          <div className="design-system-step-roles">
            {STEP_ROLES.map((row) => (
              <div key={row.step} className="design-system-step-role">
                <code className="design-system-code">{row.step}</code>
                <span>{row.role}</span>
              </div>
            ))}
          </div>
        ) : null}

        <div className="design-system-scales">
          {COLOR_SCALES.map((scale) => (
            <div key={scale.prefix} className="design-system-scale">
              <div className="design-system-scale-header">
                <span className="design-system-scale-name">{scale.name}</span>
                {detailed ? (
                  <span className="design-system-swatch-note">{scale.note}</span>
                ) : null}
              </div>
              <div
                className="design-system-scale-ramp"
                role="list"
                aria-label={`${scale.name} scale`}
              >
                {SCALE_STEPS.map((step) => {
                  const varName = `--color-${scale.prefix}-${step}`
                  const darkLabel = step >= 600
                  return (
                    <div
                      key={step}
                      className="design-system-scale-swatch"
                      role="listitem"
                      style={{ background: `var(${varName})` }}
                      title={varName}
                    >
                      <span
                        className={
                          darkLabel
                            ? 'design-system-scale-step design-system-scale-step-on-dark'
                            : 'design-system-scale-step'
                        }
                      >
                        {step}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="design-system-section" aria-labelledby="ds-colors">
        <Text as="h2" id="ds-colors" variant="title">
          Semantic tokens
        </Text>
        {detailed ? (
          <Text as="p" variant="muted" className="design-system-section-lede">
            Role-named aliases (Kumo-style) that resolve to scale steps. Prefer these over raw
            scale values in components.
          </Text>
        ) : null}
        <div className="design-system-swatches">
          {COLOR_TOKENS.map((token) => (
            <div key={token.varName} className="design-system-swatch">
              <div
                className="design-system-swatch-chip"
                style={{ background: `var(${token.varName})` }}
                title={token.scale}
              />
              <div className="design-system-swatch-meta">
                <span className="design-system-swatch-name">{token.name}</span>
                <code className="design-system-code">{token.varName}</code>
                {detailed ? (
                  <>
                    <span className="design-system-swatch-hex">{token.scale}</span>
                    <span className="design-system-swatch-note">{token.note}</span>
                  </>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
