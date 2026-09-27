export const SCALE_STEPS = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000] as const

export const STEP_ROLES: Array<{ step: (typeof SCALE_STEPS)[number]; role: string }> = [
  { step: 100, role: 'Default background' },
  { step: 200, role: 'Hover background' },
  { step: 300, role: 'Active background' },
  { step: 400, role: 'Default border' },
  { step: 500, role: 'Hover border' },
  { step: 600, role: 'Active border' },
  { step: 700, role: 'High-contrast background' },
  { step: 800, role: 'Hover high-contrast background' },
  { step: 900, role: 'Secondary text / icons' },
  { step: 1000, role: 'Primary text / icons' }
]

export const COLOR_SCALES: Array<{ name: string; prefix: string; note: string }> = [
  { name: 'Gray', prefix: 'gray', note: 'Neutrals — surfaces, chrome, type' },
  { name: 'Gray alpha', prefix: 'gray-alpha', note: 'Translucent overlays on any surface' },
  { name: 'Blue', prefix: 'blue', note: 'Info · focus · links' },
  { name: 'Red', prefix: 'red', note: 'Danger · errors' },
  { name: 'Amber', prefix: 'amber', note: 'Warning · caution' },
  { name: 'Green', prefix: 'green', note: 'Success · positive' }
]

export const COLOR_TOKENS: Array<{ name: string; varName: string; scale: string; note: string }> = [
  { name: 'Background', varName: '--color-bg', scale: 'gray-100', note: 'App canvas' },
  { name: 'Foreground', varName: '--color-fg', scale: 'gray-1000', note: 'Primary text' },
  { name: 'Muted', varName: '--color-muted', scale: 'gray-600', note: 'Secondary text' },
  { name: 'Border', varName: '--color-border', scale: 'gray-300', note: 'Hairlines' },
  { name: 'Border strong', varName: '--color-border-strong', scale: 'gray-400', note: 'Focus rings' },
  { name: 'Primary', varName: '--color-primary', scale: 'gray-1000', note: 'Actions / chrome' },
  { name: 'Primary fg', varName: '--color-primary-fg', scale: 'gray-100', note: 'On primary' },
  { name: 'Surface', varName: '--color-surface', scale: '#fff', note: 'Cards / panels' },
  { name: 'Hover', varName: '--color-hover', scale: 'gray-200', note: 'Row hover' },
  { name: 'Selected', varName: '--color-selected', scale: 'gray-300', note: 'Active row' },
  { name: 'Danger', varName: '--color-danger', scale: 'red-800', note: 'Destructive' },
  { name: 'Warn', varName: '--color-warn', scale: 'amber-900', note: 'Caution' },
  { name: 'Info', varName: '--color-info', scale: 'blue-800', note: 'Informational' },
  { name: 'Success', varName: '--color-success', scale: 'green-800', note: 'Positive' }
]

export const TYPE_SCALE: Array<{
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
    sample: 'Browser · Check for updates',
    size: '12px',
    weight: '500',
    tracking: '-0.01em',
    className: 'text-[12px] font-medium tracking-[-0.01em]'
  },
  {
    name: 'Kicker',
    sample: 'Tokens',
    size: '11px',
    weight: '560',
    tracking: '-0.01em',
    className: 'text-[11px] font-[560] tracking-[-0.01em] text-muted'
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
