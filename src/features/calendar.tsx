import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { usePreferences, useRows, useUniverses } from '@/data/hooks'
import { insert } from '@/data/repo'
import { addDays, addMonths, daysBetween, endOfMonth, formatLong, formatMonth, formatRelative, formatShort, formatWeekday, startOfMonth, startOfWeek, today, type Day } from '@/lib/dates'
import { nextOccurrence, occurrences } from '@/lib/recurrence'
import { Button, cx, Dot, IconButton, Segmented } from '@/ui/basics'
import { useSheet, type SheetType } from './sheet'

export interface CalendarItem { key: string; day: Day; time: string | null; endTime: string | null; title: string; kind: string; color: string; done: boolean; open: { type: SheetType; id: string } }

const NEUTRAL = '#A5A1AF'

/** Everything with a date between two days: events, tasks, milestones, and goal and project dates. */
export function useCalendar(from: Day, to: Day, universeId?: string): CalendarItem[] | undefined {
  const events = useRows('events'), tasks = useRows('tasks'), goals = useRows('goals'), milestones = useRows('milestones'), projects = useRows('projects'), universes = useUniverses({ archived: true })
  return useMemo(() => {
    if (!events || !tasks || !goals || !milestones || !projects || !universes) return undefined
    const hidden = new Set(universes.filter((u) => u.archived_at).map((u) => u.id))
    const color = (id: string | null) => universes.find((u) => u.id === id)?.color ?? NEUTRAL
    const shown = (id: string | null) => (universeId ? id === universeId : !id || !hidden.has(id))
    const out: CalendarItem[] = []
    const add = (type: SheetType, id: string, day: Day, title: string, kind: string, universe: string | null, done = false, time: string | null = null, endTime: string | null = null) => {
      if (day >= from && day <= to && shown(universe)) out.push({ key: `${type}:${id}:${day}`, day, time, endTime, title: title || 'Untitled', kind, color: color(universe), done, open: { type, id } })
    }
    for (const e of events) {
      const length = e.end_date && e.end_date > e.start_date ? daysBetween(e.start_date, e.end_date) : 0
      for (const start of occurrences(e.start_date, e.recurrence, addDays(from, -length), to))
        for (let i = 0; i <= length; i++) add('event', e.id, addDays(start, i), e.title, { event: 'Event', deadline: 'Deadline', reminder: 'Reminder' }[e.kind], e.universe_id, false, i === 0 ? e.start_time : null, i === length ? e.end_time : null)
    }
    for (const t of tasks) {
      if (!t.due_date) continue
      add('task', t.id, t.due_date, t.title, 'Task', t.universe_id, !!t.completed_at)
      if (t.recurrence && !t.completed_at) {
        const next = nextOccurrence(t.due_date, t.recurrence, t.due_date)
        if (next) for (const d of occurrences(t.due_date, t.recurrence, next > from ? next : from, to)) add('task', t.id, d, t.title, 'Task', t.universe_id)
      }
    }
    for (const g of goals) if (g.target_date) add('goal', g.id, g.target_date, g.title, 'Goal', g.universe_id, g.status === 'completed')
    for (const p of projects) if (p.target_date) add('project', p.id, p.target_date, p.title, 'Project', p.universe_id, p.status === 'completed')
    for (const m of milestones) {
      const g = goals.find((x) => x.id === m.goal_id)
      if (g && m.due_date) add('goal', g.id, m.due_date, m.title, 'Milestone', g.universe_id, !!m.completed_at)
    }
    // A goal may hold several milestones on one day.
    out.forEach((i, n) => { i.key += `:${n}` })
    return out.sort((a, b) => a.day.localeCompare(b.day) || (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title))
  }, [events, tasks, goals, milestones, projects, universes, from, to, universeId])
}

type View = 'month' | 'week' | 'day'

export function Calendar({ universeId }: { universeId?: string }) {
  const { week_starts_on: ws } = usePreferences()
  const [view, setView] = useState<View>('month')
  const [day, setDay] = useState(today())
  const { open } = useSheet()
  const from = view === 'month' ? startOfWeek(startOfMonth(day), ws) : view === 'week' ? startOfWeek(day, ws) : day
  const to = view === 'month' ? addDays(startOfWeek(endOfMonth(day), ws), 6) : view === 'week' ? addDays(from, 6) : day
  const items = useCalendar(from, to, universeId) ?? []
  const days = Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => addDays(from, i))
  const on = (d: Day) => items.filter((i) => i.day === d)
  const move = (n: number) => setDay(view === 'month' ? addMonths(day, n) : addDays(day, view === 'week' ? 7 * n : n))
  const create = async (d: Day) => open('event', (await insert('events', { start_date: d, universe_id: universeId ?? null })).id)
  const heading = view === 'month' ? formatMonth(day) : view === 'week' ? `${formatShort(from)} to ${formatShort(to)}` : formatLong(day)

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex items-center">
          <IconButton label={`Previous ${view}`} icon={ChevronLeft} onClick={() => move(-1)} />
          <IconButton label={`Next ${view}`} icon={ChevronRight} onClick={() => move(1)} />
        </div>
        <h3 aria-live="polite" className="mr-auto font-display text-xl">{heading}</h3>
        {day !== today() && <Button small look="ghost" onClick={() => setDay(today())}>Today</Button>}
        <Segmented label="Calendar view" value={view} onChange={setView} options={[{ value: 'month', label: 'Month' }, { value: 'week', label: 'Week' }, { value: 'day', label: 'Day' }]} />
        <Button small icon={Plus} onClick={() => void create(view === 'month' && day.slice(0, 7) === today().slice(0, 7) ? today() : day)}>Event</Button>
      </div>

      {view === 'month' && (
        <>
          <div className="grid grid-cols-7 text-center text-sm text-muted" aria-hidden>{days.slice(0, 7).map((d) => <span key={d} className="pb-2">{formatWeekday(d)}</span>)}</div>
          <div className="grid grid-cols-7 gap-px overflow-hidden rounded-card border border-line bg-line">
            {days.map((d) => {
              const list = on(d)
              return (
                <div key={d} className={cx('relative flex min-h-14 flex-col p-1 sm:min-h-28 sm:p-1.5', d.slice(0, 7) === day.slice(0, 7) ? 'bg-surface' : 'bg-page')}>
                  <button type="button" aria-label={`${formatLong(d)}, ${list.length} ${list.length === 1 ? 'item' : 'items'}`} onClick={() => { setDay(d); setView('day') }} className="absolute inset-0 hover:bg-sunken/50" />
                  <span aria-hidden className={cx('pointer-events-none relative mx-auto grid size-7 place-items-center rounded-full text-sm sm:mx-0', d === today() && 'bg-ink font-semibold text-page', d.slice(0, 7) !== day.slice(0, 7) && 'text-muted')}>{Number(d.slice(8))}</span>
                  <span className="pointer-events-none relative mt-1 flex flex-wrap justify-center gap-0.5 sm:hidden">{list.slice(0, 4).map((i) => <Dot key={i.key} color={i.color} size={7} />)}</span>
                  <span className="relative mt-1 hidden gap-0.5 sm:grid">
                    {list.slice(0, 3).map((i) => <button key={i.key} type="button" onClick={() => open(i.open.type, i.open.id)} className={cx('flex min-h-6 min-w-0 items-center gap-1.5 rounded-md px-1 text-left text-[13px] leading-tight hover:bg-sunken', i.done && 'text-muted line-through')}><Dot color={i.color} size={7} /><span className="truncate">{i.title}</span></button>)}
                    {list.length > 3 && <span className="pointer-events-none px-1 text-[13px] text-muted">{list.length - 3} more</span>}
                  </span>
                </div>
              )
            })}
          </div>
        </>
      )}

      {view === 'week' && (
        <div className="grid gap-2 lg:grid-cols-7">
          {days.map((d) => (
            <section key={d} aria-label={formatLong(d)} className={cx('rounded-2xl bg-surface p-3 lg:min-h-64', d === today() && 'outline-2 outline-ink')}>
              <button type="button" onClick={() => { setDay(d); setView('day') }} className="mb-1 flex w-full items-baseline gap-2 rounded text-left hover:underline lg:block"><span className="text-sm text-muted">{formatWeekday(d)}</span><span className="text-xl font-semibold lg:block">{Number(d.slice(8))}</span></button>
              <ul className="grid gap-1">{on(d).map((i) => <Entry key={i.key} item={i} />)}</ul>
            </section>
          ))}
        </div>
      )}

      {view === 'day' && (
        <div className="card p-5">
          {on(day).length ? <ul className="grid gap-1">{on(day).map((i) => <Entry key={i.key} item={i} roomy />)}</ul> : <p className="text-muted">Nothing planned. That is fine too.</p>}
        </div>
      )}
    </div>
  )
}

function Entry({ item: i, roomy }: { item: CalendarItem; roomy?: boolean }) {
  const { open } = useSheet()
  return (
    <li>
      <button type="button" onClick={() => open(i.open.type, i.open.id)} className={cx('flex w-full min-w-0 items-start gap-2.5 rounded-lg px-1.5 py-1.5 text-left hover:bg-sunken', roomy && 'min-h-12 items-center')}>
        <span className={cx(!roomy && 'pt-1.5')}><Dot color={i.color} /></span>
        <span className="min-w-0 flex-1">
          <span className={cx('block wrap-anywhere', i.done && 'text-muted line-through', !roomy && 'text-[15px] leading-snug')}>{i.title}</span>
          <span className="block text-sm text-muted">{i.time ? `${i.time}${i.endTime ? ` to ${i.endTime}` : ''}` : i.kind}</span>
        </span>
      </button>
    </li>
  )
}

/** The next few dated things, kept deliberately short. */
export function Upcoming({ universeId, limit = 4 }: { universeId?: string; limit?: number }) {
  const { open } = useSheet()
  const items = useCalendar(today(), addDays(today(), 60), universeId)?.filter((i) => !i.done)
  const seen = new Set<string>()
  const next = items?.filter((i) => { const k = `${i.open.type}:${i.open.id}:${i.title}`; return !seen.has(k) && !!seen.add(k) }).slice(0, limit)
  if (!next?.length) return <p className="text-muted">Nothing dated in the next two months.</p>
  return (
    <ul className="-mx-2">
      {next.map((i) => <li key={i.key}><button type="button" onClick={() => open(i.open.type, i.open.id)} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-sunken"><Dot color={i.color} /><span className="min-w-0 flex-1 truncate">{i.title}</span><span className="shrink-0 text-sm text-muted">{formatRelative(i.day)}{i.time && `, ${i.time}`}</span></button></li>)}
    </ul>
  )
}

