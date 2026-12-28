import { Plus, Square, Timer, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { usePreferences, useRows, useUniverses } from '@/data/hooks'
import { insert, update } from '@/data/repo'
import type { TimeEntry } from '@/data/schema'
import { addDays, addMonths, formatDay, formatDuration, startOfMonth, startOfWeek, startOfYear, toDay, today } from '@/lib/dates'
import { Button, Dot, Empty, Segmented } from '@/ui/basics'
import { BarList } from '@/ui/charts'
import { Dialog } from '@/ui/dialog'
import { Field, Select, UniverseSelect } from '@/ui/fields'
import { removeWithUndo } from '@/ui/toast'
import { Elapsed, startTimer, stopTimer, useRunningTimer } from './timer'

type Range = 'week' | 'month' | 'year'
const HOUR = 3_600_000

export function TimeSpace({ universeId }: { universeId?: string }) {
  const { week_starts_on } = usePreferences()
  const [range, setRange] = useState<Range>('week'), [editing, setEditing] = useState<TimeEntry | 'new' | null>(null), [shown, setShown] = useState(12)
  const all = useRows('time_entries'), universes = useUniverses({ archived: true }) ?? [], projects = useRows('projects', { archived: true }) ?? [], tasks = useRows('tasks', { archived: true }) ?? []
  const since = range === 'week' ? startOfWeek(today(), week_starts_on) : range === 'month' ? startOfMonth(today()) : startOfYear(today())
  const before = range === 'week' ? addDays(since, -7) : addMonths(since, range === 'month' ? -1 : -12)
  const done = (all ?? []).filter((t) => t.ended_at && (!universeId || t.universe_id === universeId)).sort((a, b) => b.started_at.localeCompare(a.started_at))
  const day = (t: TimeEntry) => toDay(new Date(t.started_at)), ms = (t: TimeEntry) => Date.parse(t.ended_at!) - Date.parse(t.started_at)
  const now = done.filter((t) => day(t) >= since), total = now.reduce((s, t) => s + ms(t), 0)
  const earlier = done.filter((t) => day(t) >= before && day(t) < since).reduce((s, t) => s + ms(t), 0)
  const groups = new Map<string, number>()
  for (const t of now) { const k = (universeId ? t.project_id : t.universe_id) ?? ''; groups.set(k, (groups.get(k) ?? 0) + ms(t)) }
  const name = (t: TimeEntry) => t.description || tasks.find((x) => x.id === t.task_id)?.title || projects.find((x) => x.id === t.project_id)?.title || universes.find((x) => x.id === t.universe_id)?.name || 'Time'
  return (
    <div>
      <TimerCard universeId={universeId} />
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Period" value={range} onChange={setRange} options={[{ value: 'week', label: 'This week' }, { value: 'month', label: 'This month' }, { value: 'year', label: 'This year' }]} />
        <Button small icon={Plus} onClick={() => setEditing('new')}>Add time</Button>
      </div>
      {all && !done.length ? <div className="mt-4"><Empty>Record time only when you are curious about it. Unrecorded time is just time.</Empty></div> : (
        <>
          <p className="mt-5 text-3xl font-semibold">{formatDuration(total)}</p>
          {earlier > 0 && <p className="text-sm text-muted">{formatDuration(earlier)} in the {range} before</p>}
          {now.length > 0 && <div className="mt-5"><BarList label="Time by area" format={(h) => formatDuration(h * HOUR)} items={[...groups].sort((a, b) => b[1] - a[1]).map(([id, v]) => {
            const u = universes.find((x) => x.id === id)
            return { key: id || 'none', value: v / HOUR, color: universeId ? undefined : (u?.color ?? '#A5A1AF'), name: universeId ? projects.find((p) => p.id === id)?.title || 'Without a project' : u?.name ?? 'Without a universe' }
          })} /></div>}
          <ul className="mt-6 divide-y divide-line">
            {done.slice(0, shown).map((t) => <li key={t.id}><button type="button" onClick={() => setEditing(t)} className="flex min-h-12 w-full items-center gap-3 rounded-lg px-1 text-left hover:bg-sunken/60"><Dot color={universes.find((u) => u.id === t.universe_id)?.color ?? '#A5A1AF'} /><span className="min-w-0 flex-1 truncate">{name(t)}</span><span className="text-sm text-muted">{formatDay(day(t))}</span><span className="w-24 text-right tabular-nums">{formatDuration(ms(t))}</span></button></li>)}
          </ul>
          {done.length > shown && <Button small className="mt-3" onClick={() => setShown(shown + 30)}>Show more</Button>}
        </>
      )}
      {editing && <TimeDialog entry={editing === 'new' ? null : editing} universeId={universeId ?? null} onClose={() => setEditing(null)} />}
    </div>
  )
}

function TimerCard({ universeId }: { universeId?: string }) {
  const running = useRunningTimer()
  const [text, setText] = useState(''), [universe, setUniverse] = useState<string | null>(universeId ?? null), [project, setProject] = useState<string | null>(null)
  const universes = useUniverses() ?? [], projects = (useRows('projects') ?? []).filter((p) => !universe || p.universe_id === universe)
  if (running) return (
    <div className="card flex flex-wrap items-center gap-4 p-5">
      <p className="text-4xl font-semibold"><Elapsed since={running.started_at} /></p>
      <p className="min-w-0 flex-1 text-muted">{running.description || universes.find((u) => u.id === running.universe_id)?.name || 'Running'}</p>
      <Button look="solid" icon={Square} onClick={() => void stopTimer()}>Stop</Button>
    </div>
  )
  return (
    <form className="card grid gap-3 p-5 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void startTimer({ universe_id: universe, project_id: project, description: text.trim() }); setText('') }}>
      <input value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder="What are you doing? (optional)" aria-label="Description" className="control sm:col-span-2" />
      {!universeId && <UniverseSelect label="Universe" none="No universe" value={universe} onChange={(u) => { setUniverse(u); setProject(null) }} />}
      <Select aria-label="Project" value={project ?? ''} onChange={(e) => setProject(e.target.value || null)}><option value="">No project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.title || 'Untitled'}</option>)}</Select>
      <Button type="submit" look="solid" icon={Timer} className="sm:justify-self-start">Start timer</Button>
    </form>
  )
}

const local = (iso: string) => { const d = new Date(iso); return `${toDay(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }

function TimeDialog({ entry, universeId, onClose }: { entry: TimeEntry | null; universeId: string | null; onClose: () => void }) {
  const [start, setStart] = useState(() => local(entry?.started_at ?? new Date(Date.now() - HOUR).toISOString())), [end, setEnd] = useState(() => local(entry?.ended_at ?? new Date().toISOString()))
  const [universe_id, setUniverse] = useState(entry?.universe_id ?? universeId), [project_id, setProject] = useState(entry?.project_id ?? null), [task_id, setTask] = useState(entry?.task_id ?? null), [description, setDescription] = useState(entry?.description ?? '')
  const [error, setError] = useState('')
  const projects = useRows('projects') ?? [], tasks = (useRows('tasks') ?? []).filter((t) => !t.parent_task_id && (!project_id || t.project_id === project_id))
  const save = async () => {
    if (!start || !end) return setError('Fill in both the start and the end.')
    if (end <= start) return setError('The end should be after the start.')
    const row = { universe_id, project_id, task_id, description: description.trim(), started_at: new Date(start).toISOString(), ended_at: new Date(end).toISOString() }
    if (entry) await update('time_entries', entry.id, row); else await insert('time_entries', row)
    onClose()
  }
  return (
    <Dialog title={entry ? 'Edit time' : 'Add time'} onClose={onClose}>
      <div className="grid gap-4">
        <Field label="Start">{(id) => <input id={id} type="datetime-local" value={start} onChange={(e) => { setStart(e.target.value); setError('') }} className="control" />}</Field>
        <Field label="End" error={error}>{(id) => <input id={id} type="datetime-local" value={end} onChange={(e) => { setEnd(e.target.value); setError('') }} className="control" />}</Field>
        <Field label="Description">{(id) => <input id={id} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} className="control" />}</Field>
        <Field label="Universe">{(id) => <UniverseSelect id={id} none="No universe" value={universe_id} onChange={setUniverse} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Project">{(id) => <Select id={id} value={project_id ?? ''} onChange={(e) => { setProject(e.target.value || null); setTask(null) }}><option value="">None</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.title || 'Untitled'}</option>)}</Select>}</Field>
          <Field label="Task">{(id) => <Select id={id} value={task_id ?? ''} onChange={(e) => setTask(e.target.value || null)}><option value="">None</option>{tasks.map((t) => <option key={t.id} value={t.id}>{t.title || 'Untitled'}</option>)}</Select>}</Field>
        </div>
      </div>
      <div className="mt-6 flex justify-end gap-2">
        {entry && <Button look="danger" icon={Trash2} className="mr-auto" onClick={() => { onClose(); void removeWithUndo('time_entries', entry.id, 'Time entry') }}>Delete</Button>}
        <Button look="solid" onClick={() => void save()}>Save</Button>
      </div>
    </Dialog>
  )
}
