type ExplodedAsteriskProps = {
  className?: string
  size?: number
}

/** Exploded asterisk — wheel-angled spokes with a gap at the center. */
export function ExplodedAsterisk({ className, size = 14 }: ExplodedAsteriskProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 14 14"
      aria-hidden="true"
    >
      <g fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round">
        <path d="M9.70 6.99 L11.35 9.85" />
        <path d="M8.93 8.92 L8.07 12.15" />
        <path d="M7.00 9.68 L4.17 11.32" />
        <path d="M5.07 8.95 L1.81 8.07" />
        <path d="M4.33 7.00 L2.71 4.19" />
        <path d="M5.07 5.09 L5.93 1.86" />
        <path d="M7.00 4.33 L9.82 2.70" />
        <path d="M8.91 5.08 L12.12 5.94" />
      </g>
    </svg>
  )
}
