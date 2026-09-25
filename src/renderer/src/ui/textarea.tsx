import type { TextareaHTMLAttributes } from 'react'
import { cn } from '@renderer/lib/cn'

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>

export function Textarea({
  className,
  ...props
}: TextareaProps): React.JSX.Element {
  return (
    <textarea
      className={cn(
        'min-h-14 w-full resize-y rounded-md border border-border bg-surface px-2 py-1.5 text-fg placeholder:text-muted outline-none focus:border-border-strong',
        className
      )}
      {...props}
    />
  )
}
