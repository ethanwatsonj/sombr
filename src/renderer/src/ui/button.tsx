import { cva, type VariantProps } from 'class-variance-authority'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@renderer/lib/cn'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1 rounded-md text-sm font-medium leading-[1.2] tracking-[-0.01em] cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-default [-webkit-app-region:no-drag]',
  {
    variants: {
      variant: {
        primary:
          'h-7 px-3 border border-primary bg-primary text-primary-fg hover:opacity-90',
        ghost:
          'border-none bg-transparent text-muted px-1 py-0.5 font-medium hover:text-fg',
        quiet:
          'border-none bg-transparent text-muted px-1 py-0.5 font-medium hover:text-fg',
        outline:
          'h-7 px-3 border border-border bg-surface text-fg hover:bg-hover',
        submit:
          'h-7 px-3 border-none bg-primary text-primary-fg font-[560] hover:opacity-90'
      }
    },
    defaultVariants: {
      variant: 'outline'
    }
  }
)

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>

export function Button({
  className,
  variant,
  type = 'button',
  ...props
}: ButtonProps): React.JSX.Element {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant }), className)}
      {...props}
    />
  )
}

export { buttonVariants }
