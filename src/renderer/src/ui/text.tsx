import { cva, type VariantProps } from 'class-variance-authority'
import type { HTMLAttributes } from 'react'
import { cn } from '@renderer/lib/cn'

const textVariants = cva('text-fg', {
  variants: {
    variant: {
      body: 'text-[13px] leading-[1.45]',
      muted: 'text-[12px] text-muted leading-[1.45]',
      kicker:
        'text-[11px] font-[560] uppercase tracking-[0.08em] text-muted',
      masthead:
        'text-[40px] font-semibold tracking-[-0.04em] leading-[1.08]',
      title: 'text-[16px] font-[560] tracking-[-0.02em]',
      hint: 'text-[11px] text-muted'
    }
  },
  defaultVariants: {
    variant: 'body'
  }
})

export type TextProps = HTMLAttributes<HTMLElement> &
  VariantProps<typeof textVariants> & {
    as?: 'p' | 'span' | 'h1' | 'h2' | 'h3' | 'div' | 'label'
  }

export function Text({
  as: Comp = 'p',
  className,
  variant,
  ...props
}: TextProps): React.JSX.Element {
  return (
    <Comp className={cn(textVariants({ variant }), className)} {...props} />
  )
}

export { textVariants }
