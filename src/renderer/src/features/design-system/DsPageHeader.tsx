import { Text } from '@renderer/ui'

export type DsPageHeaderProps = {
  title: string
  lede?: React.ReactNode
  path?: string
}

/** Compact title bar for focused design-system pages. */
export function DsPageHeader(props: DsPageHeaderProps): React.JSX.Element {
  const { title, lede, path } = props
  return (
    <header className="design-system-page-header">
      <Text as="h1" variant="title" className="design-system-page-title">
        {title}
      </Text>
      {path ? (
        <code className="design-system-code design-system-page-path">{path}</code>
      ) : null}
      {lede ? (
        <Text as="p" variant="muted" className="design-system-section-lede">
          {lede}
        </Text>
      ) : null}
    </header>
  )
}
