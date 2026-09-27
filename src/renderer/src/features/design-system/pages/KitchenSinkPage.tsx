import { Text } from '@renderer/ui'
import { ButtonDemo } from '../demos/button-demo'
import { ColorsDemo } from '../demos/colors-demo'
import { ExplodedAsteriskDemo } from '../demos/exploded-asterisk-demo'
import { GettingStartedDemo } from '../demos/getting-started-demo'
import { IconButtonDemo } from '../demos/icon-button-demo'
import { InputDemo } from '../demos/input-demo'
import { SurfaceDemo } from '../demos/surface-demo'
import { TextDemo } from '../demos/text-demo'
import { TextareaDemo } from '../demos/textarea-demo'
import { TypographyDemo } from '../demos/typography-demo'

export function KitchenSinkPage(): React.JSX.Element {
  return (
    <>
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
          Open anytime from the nav rail or <strong>File → Design System</strong> (⌘⇧D).
        </Text>
      </header>

      <GettingStartedDemo />
      <ColorsDemo />
      <TypographyDemo />

      <section className="design-system-section" aria-labelledby="ds-components">
        <Text as="h2" id="ds-components" variant="title">
          Components
        </Text>
        <Text as="p" variant="muted" className="design-system-section-lede">
          Live examples from <code className="design-system-code">ui/</code>.
        </Text>
        <div className="design-system-gallery">
          <ButtonDemo />
          <IconButtonDemo />
          <InputDemo />
          <TextareaDemo />
          <SurfaceDemo />
          <TextDemo />
          <ExplodedAsteriskDemo />
        </div>
      </section>
    </>
  )
}
