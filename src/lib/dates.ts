/** Calendar days are plain 'YYYY-MM-DD' strings; they sort correctly and carry no timezone. */
export type Day = string

const pad = (n: number) => String(n).padStart(2, '0')
export const toDay = (d: Date): Day => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
/** Noon avoids any daylight-saving edge when doing arithmetic. */
export const fromDay = (d: Day) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y!, m! - 1, dd!, 12) }
export const today = (): Day => toDay(new Date())
export const addDays = (d: Day, n: number): Day => { const x = fromDay(d); x.setDate(x.getDate() + n); return toDay(x) }

/** Clamps to the end of shorter months: 31 January + 1 month is 28 or 29 February. */
export function addMonths(d: Day, n: number): Day {
  const x = fromDay(d)
  const wanted = x.getDate()
  x.setDate(1)
  x.setMonth(x.getMonth() + n)
  x.setDate(Math.min(wanted, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()))
  return toDay(x)
}
export const daysBetween = (a: Day, b: Day) => Math.round((fromDay(b).getTime() - fromDay(a).getTime()) / 86_400_000)
export const startOfMonth = (d: Day): Day => `${d.slice(0, 7)}-01`
export const endOfMonth = (d: Day): Day => addDays(addMonths(startOfMonth(d), 1), -1)
export const startOfWeek = (d: Day, weekStart: number): Day => addDays(d, -((fromDay(d).getDay() - weekStart + 7) % 7))
export const startOfYear = (d: Day): Day => `${d.slice(0, 4)}-01-01`

const fmt = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat(undefined, o); return (d: Day) => f.format(fromDay(d)) }
export const formatDay = fmt({ day: 'numeric', month: 'short', year: 'numeric' })
export const formatShort = fmt({ day: 'numeric', month: 'short' })
export const formatLong = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const formatMonth = fmt({ month: 'long', year: 'numeric' })
export const formatMonthShort = fmt({ month: 'short' })
export const formatWeekday = fmt({ weekday: 'short' })

/** Neutral wording for any date: near days by name, others by date. Never "overdue". */
export function formatRelative(d: Day): string {
  const n = daysBetween(today(), d)
  if (n === 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  if (n === -1) return 'Yesterday'
  return d.slice(0, 4) === today().slice(0, 4) ? formatShort(d) : formatDay(d)
}

export function formatDuration(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000))
  const h = Math.floor(min / 60)
  return h ? (min % 60 ? `${h} h ${min % 60} min` : `${h} h`) : `${min} min`
}
