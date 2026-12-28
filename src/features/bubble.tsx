import type { Universe } from '@/data/schema'

/** The mark drawn inside a bubble: flat shapes in darker and lighter tones of its own colour. */
export function BubbleArt({ pattern }: { pattern: Universe['pattern'] }) {
  const dark = 'rgb(35 34 43 / 0.09)', light = 'rgb(255 255 255 / 0.3)'
  if (pattern === 'plain') return null
  return (
    <svg aria-hidden viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full">
      {pattern === 'crescent' && <path fillRule="evenodd" fill={dark} d="M50 0a50 50 0 1 1 0 100a50 50 0 1 1 0-100ZM42 -4a47 47 0 1 0 0 94a47 47 0 1 0 0-94Z" />}
      {pattern === 'rings' && <g fill="none" stroke={light} strokeWidth="2.5"><ellipse cx="50" cy="50" rx="66" ry="17" transform="rotate(-24 50 50)" /><ellipse cx="50" cy="50" rx="76" ry="25" transform="rotate(-24 50 50)" /></g>}
      {pattern === 'dots' && <g fill={dark}><circle cx="22" cy="28" r="8" /><circle cx="78" cy="20" r="4.5" /><circle cx="84" cy="66" r="9" /><circle cx="28" cy="84" r="6" /><circle cx="56" cy="91" r="3.5" /><circle cx="10" cy="56" r="3.5" /></g>}
    </svg>
  )
}

/** A quiet ring just inside the edge. */
export function ProgressRing({ value, r, ink }: { value: number; r: number; ink: string }) {
  const radius = r - 7, length = 2 * Math.PI * radius
  return (
    <svg aria-hidden width={r * 2} height={r * 2} className="pointer-events-none absolute inset-0 -rotate-90">
      <circle cx={r} cy={r} r={radius} fill="none" stroke={ink} strokeOpacity={0.14} strokeWidth={3} />
      {value > 0 && <circle cx={r} cy={r} r={radius} fill="none" stroke={ink} strokeOpacity={0.75} strokeWidth={3} strokeLinecap="round" strokeDasharray={`${(value / 100) * length} ${length}`} />}
    </svg>
  )
}
