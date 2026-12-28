import type { Recurrence } from '../data/schema'
import { addDays, addMonths, daysBetween, type Day } from './dates'

function nth(start: Day, r: Recurrence, n: number): Day {
  const k = n * r.interval
  switch (r.freq) {
    case 'daily': return addDays(start, k)
    case 'weekly': return addDays(start, k * 7)
    // Always counted from the start, so "the 31st" does not drift to the 28th after February.
    case 'monthly': return addMonths(start, k)
    case 'yearly': return addMonths(start, k * 12)
  }
}

const SPAN = { daily: 1, weekly: 7, monthly: 31, yearly: 366 }

/** First n whose occurrence could be on or after `from`; may be slightly early, never late. */
const firstIndex = (start: Day, r: Recurrence, from: Day) => Math.max(0, Math.floor(daysBetween(start, from) / (SPAN[r.freq] * r.interval)))

export function occurrences(start: Day, r: Recurrence | null, from: Day, to: Day): Day[] {
  if (!r) return start >= from && start <= to ? [start] : []
  const last = r.until && r.until < to ? r.until : to
  const out: Day[] = []
  for (let n = firstIndex(start, r, from); ; n++) {
    const d = nth(start, r, n)
    if (d > last) return out
    if (d >= from) out.push(d)
  }
}

/** The next occurrence strictly after `after`, or null when the series has ended. */
export function nextOccurrence(start: Day, r: Recurrence, after: Day): Day | null {
  for (let n = firstIndex(start, r, after); ; n++) {
    const d = nth(start, r, n)
    if (d > after) return r.until && d > r.until ? null : d
  }
}

export function describeRecurrence(r: Recurrence): string {
  const unit = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[r.freq]
  return r.interval === 1 ? `Every ${unit}` : `Every ${r.interval} ${unit}s`
}
