import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@renderer/lib/cn'

export type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement>

export function IconButton({
  className,
  type = 'button',
  ...props
}: IconButtonProps): React.JSX.Element {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-transparent bg-transparent text-fg cursor-pointer [-webkit-app-region:no-drag] hover:border-border hover:bg-hover disabled:opacity-40 disabled:cursor-default',
        className
      )}
      {...props}
    />
  )
}
