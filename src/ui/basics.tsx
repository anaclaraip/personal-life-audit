import type { LucideIcon } from 'lucide-react'
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react'
import { inkOn } from '@/lib/color'

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')

const LOOK = {
  solid: 'bg-ink text-page hover:opacity-90',
  universe: 'bg-u text-u-ink hover:brightness-95',
  soft: 'bg-sunken text-ink hover:brightness-95',
  outline: 'border border-line bg-surface text-ink hover:border-muted',
  ghost: 'text-ink hover:bg-sunken',
  danger: 'text-danger hover:bg-sunken',
}
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof LOOK; icon?: LucideIcon; small?: boolean }

export function Button({ look = 'outline', icon: Icon, small, className, children, ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} className={cx('inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-medium transition', small ? 'min-h-9 px-3.5 text-sm' : 'min-h-11 px-5', LOOK[look], className)}>
      {Icon && <Icon size={small ? 16 : 18} aria-hidden />}
      {children}
    </button>
  )
}

export function IconButton({ label, icon: Icon, active, size = 18, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: LucideIcon; active?: boolean; size?: number }) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={active} {...rest}
      className={cx('inline-grid size-10 shrink-0 place-items-center rounded-full transition hover:bg-sunken', active && 'bg-sunken', className)}>
      <Icon size={size} aria-hidden />
    </button>
  )
}

/** Gives everything inside the colour of one universe. */
export function UniverseScope({ color, className, style, children }: { color: string; className?: string; style?: CSSProperties; children: ReactNode }) {
  return <div className={cx('universe-scope', className)} style={{ ...style, '--u': color, '--u-ink': inkOn(color) } as CSSProperties}>{children}</div>
}

export function Dot({ color, size = 10 }: { color: string; size?: number }) {
  return <span aria-hidden className="inline-block shrink-0 rounded-full" style={{ background: color, width: size, height: size }} />
}

/** An empty space that explains itself and offers the next step. */
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 py-2 text-muted">
      <p className="max-w-[52ch]">{children}</p>
      {action}
    </div>
  )
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return <p role="status" className="py-6 text-muted">{label}…</p>
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100} className="h-2 w-full overflow-hidden rounded-full bg-u-tint">
      <div className="h-full rounded-full bg-u-strong transition-[width] duration-500" style={{ width: `${value}%` }} />
    </div>
  )
}

export function Segmented<V extends string>({ value, options, onChange, label }: { value: V; options: { value: V; label: string }[]; onChange: (v: V) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap rounded-full bg-sunken p-1">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={cx('min-h-9 rounded-full px-3.5 text-sm font-medium transition', o.value === value ? 'bg-raised shadow-card' : 'text-muted hover:text-ink')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Chip({ active, onClick, children }: { active?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={cx('inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition', active ? 'border-ink bg-ink text-page' : 'border-line bg-surface hover:border-muted')}>
      {children}
    </button>
  )
}

export function PageHeader({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-8 sm:pt-12">
      <div className="min-w-0">
        <h1 className="font-display text-4xl leading-tight sm:text-5xl">{title}</h1>
        {children && <p className="mt-2 max-w-[60ch] text-muted">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
export const Page = ({ children, wide }: { children: ReactNode; wide?: boolean }) => <main className={cx('mx-auto w-full px-4 pb-36 sm:px-8', wide ? 'max-w-6xl' : 'max-w-4xl')}>{children}</main>
