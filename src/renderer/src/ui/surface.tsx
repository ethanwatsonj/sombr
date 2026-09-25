import type { HTMLAttributes } from 'react'
import { cn } from '@renderer/lib/cn'

export type SurfaceProps = HTMLAttributes<HTMLDivElement> & {
  as?: 'div' | 'aside' | 'section' | 'article'
}

export function Surface({
  as: Comp = 'div',
  className,
  ...props
}: SurfaceProps): React.JSX.Element {
  return (
    <Comp
      className={cn(
        'rounded-lg border border-border bg-surface text-fg',
        className
      )}
      {...props}
    />
  )
}
