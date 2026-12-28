import type { Metric, MetricEntry } from '../data/schema'
import { addDays, addMonths, formatMonthShort, formatShort, startOfMonth, startOfWeek, today, type Day } from './dates'

export type Period = 'week' | 'month' | 'year'
export interface Bucket { start: Day; end: Day; label: string; value: number | null }

export function combine(entries: MetricEntry[], how: Metric['aggregation']): number | null {
  if (!entries.length) return null
  if (how === 'latest') return [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.updated_at.localeCompare(b.updated_at)).at(-1)!.value
  const sum = entries.reduce((s, e) => s + e.value, 0)
  return how === 'sum' ? sum : sum / entries.length
}

/** Week: 7 days. Month: last 5 weeks. Year: last 12 months. Always ending today. */
export function buckets(entries: MetricEntry[], how: Metric['aggregation'], period: Period, weekStart: number, now = today()): Bucket[] {
  const ranges: [Day, Day, string][] = []
  if (period === 'week') for (let i = 6; i >= 0; i--) { const d = addDays(now, -i); ranges.push([d, d, formatShort(d)]) }
  if (period === 'month') for (let i = 4; i >= 0; i--) { const s = addDays(startOfWeek(now, weekStart), -7 * i); ranges.push([s, addDays(s, 6), formatShort(s)]) }
  if (period === 'year') for (let i = 11; i >= 0; i--) { const s = addMonths(startOfMonth(now), -i); ranges.push([s, addDays(addMonths(s, 1), -1), formatMonthShort(s)]) }
  return ranges.map(([start, end, label]) => ({ start, end, label, value: combine(entries.filter((e) => e.date >= start && e.date <= end), how) }))
}

/** This period against the one before it, using the metric's own way of combining entries. */
export function comparison(entries: MetricEntry[], how: Metric['aggregation'], period: Period, now = today()) {
  const start = period === 'week' ? addDays(now, -6) : period === 'month' ? addDays(addMonths(now, -1), 1) : addDays(addMonths(now, -12), 1)
  const before = period === 'week' ? addDays(start, -7) : addMonths(start, period === 'month' ? -1 : -12)
  return {
    current: combine(entries.filter((e) => e.date >= start && e.date <= now), how),
    previous: combine(entries.filter((e) => e.date >= before && e.date < start), how),
  }
}

export const formatNumber = (n: number) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(n)
