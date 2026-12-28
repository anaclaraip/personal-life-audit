import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { cx } from './basics'

/**
 * Small SVG charts. All follow the same rules: one axis, hairline grid, thin
 * marks, values on hover, focus and in a table, and text in ink not in colour.
 */

export interface Series { name: string; color: string; values: (number | null)[] }

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current!
    setWidth(el.clientWidth)
    const o = new ResizeObserver(() => setWidth(el.clientWidth))
    o.observe(el)
    return () => o.disconnect()
  }, [])
  return [ref, width] as const
}

/** Round tick values covering the data. Bars must include zero; lines may zoom in. */
function ticks(min: number, max: number, count = 4): number[] {
  if (min === max) { min -= Math.abs(min) * 0.1 || 1; max += Math.abs(max) * 0.1 || 1 }
  const raw = (max - min) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!
  const out: number[] = []
  for (let v = Math.floor(min / step) * step; ; v += step) { out.push(Number(v.toPrecision(12))); if (v >= max - step * 1e-6) return out }
}
const compact = (n: number) => new Intl.NumberFormat(undefined, { notation: Math.abs(n) >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: 2 }).format(n)

const H = 190, TOP = 12, BOTTOM = 26

export function TimeChart({ labels, series, kind, format, title }: { labels: string[]; series: Series[]; kind: 'line' | 'bar'; format: (n: number) => string; title: string }) {
  const [ref, width] = useWidth()
  const [at, setAt] = useState<number | null>(null)
  const all = series.flatMap((s) => s.values).filter((v) => v !== null)
  const lo = Math.min(...all), hi = Math.max(...all)
  const scale = ticks(kind === 'bar' ? Math.min(0, lo) : lo, kind === 'bar' ? Math.max(0, hi) : hi)
  const [bottom, top] = [scale[0]!, scale.at(-1)!]
  const left = Math.max(...scale.map((t) => compact(t).length)) * 7.5 + 10
  const band = Math.max(1, (width - left) / labels.length)
  const x = (i: number) => left + band * (i + 0.5)
  const y = (v: number) => TOP + (1 - (v - bottom) / (top - bottom)) * (H - TOP - BOTTOM)
  const barW = Math.min(24, (band * 0.7 - 2 * (series.length - 1)) / series.length)
  const every = Math.ceil(labels.length / Math.max(1, Math.floor((width - left) / 54)))

  return (
    <figure>
      {series.length > 1 && <Legend items={series} />}
      <div ref={ref} className="relative" style={{ height: H }}>
        {width > 0 && (
          <svg width={width} height={H} role="img" aria-label={`${title}. Values are listed in the table below.`} tabIndex={0} className="block rounded-lg"
            onPointerMove={(e) => { const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - left) / band); setAt(i >= 0 && i < labels.length ? i : null) }}
            onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onFocus={() => setAt((v) => v ?? labels.length - 1)}
            onKeyDown={(e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); setAt((v) => Math.max(0, Math.min(labels.length - 1, (v ?? 0) + d))) } }}>
            {scale.map((t) => (
              <g key={t}>
                <line x1={left} x2={width} y1={y(t)} y2={y(t)} stroke="var(--line)" />
                <text x={left - 8} y={y(t) + 4} textAnchor="end" fontSize="12" fill="var(--muted)" className="tabular-nums">{compact(t)}</text>
              </g>
            ))}
            {labels.map((l, i) => (labels.length - 1 - i) % every === 0 && <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="12" fill="var(--muted)">{l}</text>)}
            {at !== null && kind === 'line' && <line x1={x(at)} x2={x(at)} y1={TOP} y2={H - BOTTOM} stroke="var(--muted)" />}
            {kind === 'line' ? series.map((s) => <Line key={s.name} s={s} x={x} y={y} at={at} />) : series.map((s, k) => s.values.map((v, i) => v !== null && v !== 0 && (
              <Bar key={`${k}-${i}`} x={x(i) - (series.length * barW + (series.length - 1) * 2) / 2 + k * (barW + 2)} w={barW} from={y(0)} to={y(v)} color={s.color} dim={at !== null && at !== i} />
            )))}
          </svg>
        )}
        {at !== null && (
          <div role="status" className="pointer-events-none absolute top-0 z-10 rounded-xl border border-line bg-surface px-3 py-2 text-sm shadow-card" style={x(at) > width / 2 ? { right: width - x(at) + 12 } : { left: x(at) + 12 }}>
            <p className="text-muted">{labels[at]}</p>
            {series.map((s) => <p key={s.name} className="flex items-center gap-2 whitespace-nowrap"><Key color={s.color} /><strong className="font-semibold">{s.values[at] == null ? 'Nothing recorded' : format(s.values[at]!)}</strong>{series.length > 1 && <span className="text-muted">{s.name}</span>}</p>)}
          </div>
        )}
      </div>
      <DataTable caption={title} head={['Period', ...series.map((s) => s.name)]} rows={labels.map((l, i) => [l, ...series.map((s) => (s.values[i] == null ? '' : format(s.values[i]!)))])} />
    </figure>
  )
}

function Line({ s, x, y, at }: { s: Series; x: (i: number) => number; y: (v: number) => number; at: number | null }) {
  const pts = s.values.flatMap((v, i) => (v === null ? [] : [{ i, v }]))
  const end = pts.at(-1)
  const shown = at !== null && s.values[at] != null ? [{ i: at, v: s.values[at]! }] : pts.length === 1 || end ? [end!] : []
  return (
    <g>
      <path d={pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i)} ${y(p.v)}`).join('')} fill="none" stroke={s.color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      {shown.map((p) => <circle key={p.i} cx={x(p.i)} cy={y(p.v)} r={5} fill={s.color} stroke="var(--surface)" strokeWidth={2} />)}
    </g>
  )
}

/** Rounded at the value end, square at the baseline. */
function Bar({ x, w, from, to, color, dim }: { x: number; w: number; from: number; to: number; color: string; dim: boolean }) {
  const r = Math.min(4, w / 2, Math.abs(to - from))
  const s = to < from ? 1 : -1
  return <path d={`M${x} ${from}V${to + s * r}Q${x} ${to} ${x + r} ${to}H${x + w - r}Q${x + w} ${to} ${x + w} ${to + s * r}V${from}Z`} fill={color} opacity={dim ? 0.45 : 1} />
}

const Key = ({ color }: { color: string }) => <span aria-hidden className="h-[3px] w-3.5 shrink-0 rounded-full" style={{ background: color }} />
const Legend = ({ items }: { items: Series[] }) => <ul className="mb-2 flex flex-wrap gap-x-4 text-sm">{items.map((s) => <li key={s.name} className="flex items-center gap-2"><Key color={s.color} />{s.name}</li>)}</ul>

function DataTable({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) {
  return (
    <details className="mt-1 text-sm text-muted">
      <summary className="w-fit rounded py-1 hover:text-ink">Show as table</summary>
      <div className="mt-2 max-h-64 overflow-auto">
        <table className="w-full text-left tabular-nums">
          <caption className="sr-only">{caption}</caption>
          <thead><tr>{head.map((h, i) => <th key={h} scope="col" className={cx('border-b border-line py-1.5 pr-4 font-medium', i > 0 && 'text-right')}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={cx('border-b border-line py-1.5 pr-4', j > 0 && 'text-right text-ink')}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </details>
  )
}

/** Ranked amounts. Every row is labelled, so colour is never the only way to tell them apart. */
export function BarList({ items, format, label }: { items: { key: string; name: ReactNode; value: number; color?: string; of?: number | null }[]; format: (n: number) => string; label: string }) {
  const max = Math.max(...items.map((i) => Math.max(i.value, i.of ?? 0)), 0) || 1
  return (
    <ul aria-label={label} className="grid gap-3.5">
      {items.map((i) => (
        <li key={i.key}>
          <div className="mb-1.5 flex items-baseline justify-between gap-4"><span className="min-w-0 truncate">{i.name}</span><span className="shrink-0 tabular-nums">{format(i.value)}{i.of != null && <span className="text-muted"> of {format(i.of)}</span>}</span></div>
          <div className="relative h-2.5">
            {i.of != null && <div className="absolute inset-y-0 left-0 rounded-r-sm bg-sunken" style={{ width: `${(i.of / max) * 100}%` }} />}
            <div className="absolute inset-y-0 left-0 rounded-r-sm" style={{ width: `${(i.value / max) * 100}%`, background: i.color ?? 'var(--u-strong)' }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
