import { useState } from 'react'
import { Button, IconButton, Input, Surface, Text, Textarea } from '@renderer/ui'

const COLOR_TOKENS: Array<{ name: string; varName: string; hex: string; note: string }> = [
  { name: 'Background', varName: '--color-bg', hex: '#fafafa', note: 'App canvas' },
  { name: 'Foreground', varName: '--color-fg', hex: '#0a0a0a', note: 'Primary text' },
  { name: 'Muted', varName: '--color-muted', hex: '#666666', note: 'Secondary text' },
  { name: 'Border', varName: '--color-border', hex: '#eaeaea', note: 'Hairlines' },
  { name: 'Border strong', varName: '--color-border-strong', hex: '#d4d4d4', note: 'Focus rings' },
  { name: 'Primary', varName: '--color-primary', hex: '#0a0a0a', note: 'Actions / chrome' },
  { name: 'Primary fg', varName: '--color-primary-fg', hex: '#fafafa', note: 'On primary' },
  { name: 'Surface', varName: '--color-surface', hex: '#ffffff', note: 'Cards / panels' },
  { name: 'Hover', varName: '--color-hover', hex: '#f2f2f2', note: 'Row hover' },
  { name: 'Selected', varName: '--color-selected', hex: '#ebebeb', note: 'Active row' },
  { name: 'Danger', varName: '--color-danger', hex: '#b91c1c', note: 'Destructive' },
  { name: 'Warn', varName: '--color-warn', hex: '#9a3412', note: 'Caution' }
]

const TYPE_SCALE: Array<{
  name: string
  sample: string
  size: string
  weight: string
  tracking: string
  className: string
}> = [
  {
    name: 'Masthead',
    sample: 'Sombr',
    size: '40px',
    weight: '600',
    tracking: '-0.04em',
    className: 'text-[40px] font-semibold tracking-[-0.04em] leading-[1.08]'
  },
  {
    name: 'Display',
    sample: 'Design System',
    size: '28px',
    weight: '600',
    tracking: '-0.03em',
    className: 'text-[28px] font-semibold tracking-[-0.03em] leading-[1.15]'
  },
  {
    name: 'Title',
    sample: 'Component gallery',
    size: '16px',
    weight: '560',
    tracking: '-0.02em',
    className: 'text-[16px] font-[560] tracking-[-0.02em]'
  },
  {
    name: 'Body',
    sample: 'Plus Jakarta Sans at 13px for reading copy.',
    size: '13px',
    weight: '400',
    tracking: '0',
    className: 'text-[13px] leading-[1.45]'
  },
  {
    name: 'UI / chrome',
    sample: 'Browser · Refresh · Reader',
    size: '12px',
    weight: '500',
    tracking: '-0.01em',
    className: 'text-[12px] font-medium tracking-[-0.01em]'
  },
  {
    name: 'Kicker',
    sample: 'TOKENS',
    size: '11px',
    weight: '560',
    tracking: '0.08em',
    className: 'text-[11px] font-[560] uppercase tracking-[0.08em] text-muted'
  },
  {
    name: 'Hint',
    sample: 'Edit styles/tokens.css to restyle.',
    size: '11px',
    weight: '400',
    tracking: '0',
    className: 'text-[11px] text-muted'
  }
]

export function DesignSystemPage(props: { onBack: () => void }): React.JSX.Element {
  const { onBack } = props
  const [inputDemo, setInputDemo] = useState('Ethan Watson')
  const [areaDemo, setAreaDemo] = useState('Short note about this entity…')

  return (
    <div className="design-system-page">
      <div className="design-system-inner">
        <header className="design-system-hero">
          <Text as="p" variant="kicker">
            Sombr · UI
          </Text>
          <Text as="h1" variant="masthead" className="design-system-brand">
            Sombr
          </Text>
          <Text as="p" variant="body" className="design-system-lede">
            Local design system — tokens in{' '}
            <code className="design-system-code">styles/tokens.css</code>, primitives in{' '}
            <code className="design-system-code">ui/</code>. Near-black chrome, Plus Jakarta Sans.
            Open anytime via <strong>File → Design System</strong>.
          </Text>
          <div className="design-system-hero-actions">
            <Button variant="primary" onClick={onBack}>
              Back to Browser
            </Button>
            <Text as="span" variant="hint">
              ⌘⇧D
            </Text>
          </div>
        </header>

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
              Create <code className="design-system-code">ui/my-thing.tsx</code> — Tailwind + tokens
              via utilities like <code className="design-system-code">bg-primary</code>,{' '}
              <code className="design-system-code">text-muted</code>. Use{' '}
              <code className="design-system-code">cn()</code> / <code className="design-system-code">cva</code>{' '}
              for variants.
            </li>
            <li>
              Export from <code className="design-system-code">ui/index.ts</code>, then use from{' '}
              <code className="design-system-code">features/</code>.
            </li>
          </ol>
        </section>

        <section className="design-system-section" aria-labelledby="ds-colors">
          <Text as="h2" id="ds-colors" variant="title">
            Color tokens
          </Text>
          <Text as="p" variant="muted" className="design-system-section-lede">
            Semantic colors from <code className="design-system-code">tokens.css</code>. Prefer these
            over hard-coded hex in components.
          </Text>
          <div className="design-system-swatches">
            {COLOR_TOKENS.map((token) => (
              <div key={token.varName} className="design-system-swatch">
                <div
                  className="design-system-swatch-chip"
                  style={{ background: `var(${token.varName})` }}
                  title={token.hex}
                />
                <div className="design-system-swatch-meta">
                  <span className="design-system-swatch-name">{token.name}</span>
                  <code className="design-system-code">{token.varName}</code>
                  <span className="design-system-swatch-hex">{token.hex}</span>
                  <span className="design-system-swatch-note">{token.note}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="design-system-section" aria-labelledby="ds-type">
          <Text as="h2" id="ds-type" variant="title">
            Type scale
          </Text>
          <Text as="p" variant="muted" className="design-system-section-lede">
            Plus Jakarta Sans — wired as <code className="design-system-code">--font-sans</code>.
            Prefer <code className="design-system-code">Text</code> variants when possible.
          </Text>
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

        <section className="design-system-section" aria-labelledby="ds-components">
          <Text as="h2" id="ds-components" variant="title">
            Components
          </Text>
          <Text as="p" variant="muted" className="design-system-section-lede">
            Live examples from <code className="design-system-code">ui/</code>.
          </Text>

          <div className="design-system-gallery">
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

            <Surface className="design-system-card">
              <Text as="h3" variant="kicker">
                Input
              </Text>
              <div className="design-system-stack">
                <Input
                  value={inputDemo}
                  onChange={(e) => setInputDemo(e.target.value)}
                  aria-label="Demo name"
                />
                <Input placeholder="Placeholder…" aria-label="Placeholder demo" />
                <Input disabled value="Disabled" aria-label="Disabled demo" />
              </div>
            </Surface>

            <Surface className="design-system-card">
              <Text as="h3" variant="kicker">
                Textarea
              </Text>
              <Textarea
                value={areaDemo}
                onChange={(e) => setAreaDemo(e.target.value)}
                rows={3}
                aria-label="Demo notes"
              />
            </Surface>

            <Surface className="design-system-card">
              <Text as="h3" variant="kicker">
                Surface
              </Text>
              <Text as="p" variant="muted">
                Default surface: white panel, hairline border,{' '}
                <code className="design-system-code">rounded-lg</code>. This card is a Surface.
              </Text>
            </Surface>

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
          </div>
        </section>
      </div>
    </div>
  )
}
