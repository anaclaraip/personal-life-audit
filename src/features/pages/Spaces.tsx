import { Search as SearchIcon } from 'lucide-react'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { byOrder, useRows, useUniverses } from '@/data/hooks'
import { insert } from '@/data/repo'
import type { Dimension } from '@/data/schema'
import { formatDay } from '@/lib/dates'
import { Button, Chip, Dot, Empty, Loading, Page, PageHeader } from '@/ui/basics'
import { QuickAdd, UniverseSelect } from '@/ui/fields'
import { moveToUniverse } from '../actions'
import { AiButton } from '../ai/AiDialog'
import { Calendar } from '../calendar'
import { MetricChart } from '../metrics'
import { Journal, Timeline } from '../moments'
import { DIMENSION_NAMES, GoalCard, TaskList } from '../parts'
import { NoteWall } from '../sections/Sections'
import { useSheet, type SheetType } from '../sheet'
import { TimeSpace } from '../time'
import { VisionBoard } from '../vision/VisionBoard'

export const CalendarPage = () => <Page wide><PageHeader title="Calendar">Dates from every universe, side by side.</PageHeader><Calendar /></Page>
export const JournalPage = () => <Page><PageHeader title="Journal">A place to look back, whenever you feel like it.</PageHeader><Journal /></Page>
export const TimelinePage = () => <Page><PageHeader title="Timeline">How your life has unfolded, one moment at a time.</PageHeader><Timeline /></Page>
export const TimePage = () => <Page><PageHeader title="Time">A simple picture of where your hours went.</PageHeader><TimeSpace /></Page>
export const LifeBoardPage = () => <Page wide><PageHeader title="Life vision board">The whole picture, across every universe.</PageHeader><VisionBoard universeId={null} /></Page>

const KIND: Record<string, string> = { note: 'Note', idea: 'Idea', checklist: 'Checklist', link: 'Link' }

/** Everything that has not been given a universe yet. */
export function useInbox() {
  const notes = useRows('notes'), tasks = useRows('tasks'), goals = useRows('goals'), projects = useRows('projects'), events = useRows('events'), metrics = useRows('metrics')
  return useMemo(() => {
    if (!notes || !tasks || !goals || !projects || !events || !metrics) return undefined
    const loose = <T extends { universe_id: string | null; dimension: Dimension | null }>(l: T[]) => l.filter((x) => !x.universe_id && !x.dimension)
    return [
      ...loose(notes).map((n) => ({ type: 'note' as const, table: 'notes' as const, id: n.id, at: n.created_at, kind: KIND[n.kind]!, title: n.title || n.plain_text.split('\n')[0] || n.url || 'Untitled', note: n })),
      ...loose(tasks).filter((t) => !t.parent_task_id && !t.completed_at).map((t) => ({ type: 'task' as const, table: 'tasks' as const, id: t.id, at: t.created_at, kind: 'Task', title: t.title, note: null })),
      ...loose(goals).map((g) => ({ type: 'goal' as const, table: 'goals' as const, id: g.id, at: g.created_at, kind: 'Goal', title: g.title, note: null })),
      ...loose(projects).map((g) => ({ type: 'project' as const, table: 'projects' as const, id: g.id, at: g.created_at, kind: 'Project', title: g.title, note: null })),
      ...loose(events).map((e) => ({ type: 'event' as const, table: 'events' as const, id: e.id, at: e.created_at, kind: e.kind === 'reminder' ? 'Reminder' : 'Event', title: e.title, note: null })),
      ...loose(metrics).map((m) => ({ type: 'metric' as const, table: 'metrics' as const, id: m.id, at: m.created_at, kind: 'Metric', title: m.name, note: null })),
    ].sort((a, b) => b.at.localeCompare(a.at))
  }, [notes, tasks, goals, projects, events, metrics])
}

export function InboxPage() {
  const items = useInbox(), { open } = useSheet()
  return (
    <Page>
      <PageHeader title="Inbox">Thoughts that have not found a place yet. They can stay here as long as you like.</PageHeader>
      {!items ? <Loading /> : !items.length ? <Empty>Nothing waiting. Anything you capture without choosing a universe will rest here.</Empty> : (
        <ul className="grid gap-2">
          {items.map((i) => (
            <li key={i.id} className="card grid items-center gap-x-3 gap-y-2 p-3 sm:grid-cols-[1fr_auto_13rem]">
              <button type="button" onClick={() => open(i.type, i.id)} className="min-h-11 min-w-0 px-2 text-left hover:underline"><span className="line-clamp-2 wrap-anywhere">{i.title || 'Untitled'}</span><span className="block text-sm text-muted">{i.kind}, {formatDay(i.at.slice(0, 10))}</span></button>
              <span>{i.note && <AiButton small look="ghost" request={{ action: 'organise_note', note: i.note }}>Suggest</AiButton>}</span>
              <UniverseSelect label={`Move "${i.title}" to`} none="Move to…" value={null} onChange={(u) => { if (u) void moveToUniverse(i.table, i.id, u) }} />
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}

/* ---------- Personal growth and life admin ---------- */

const ABOUT: Record<Dimension, string> = {
  personal_growth: 'Learning, reading and becoming, gathered from all your universes.',
  life_admin: 'Appointments, paperwork, errands and renewals, gathered from all your universes.',
}

export function DimensionPage() {
  const { dimension } = useParams(), { open } = useSheet()
  const d = dimension === 'growth' ? 'personal_growth' : dimension === 'admin' ? 'life_admin' : null
  const universes = useUniverses({ archived: true }) ?? []
  const goals = (useRows('goals') ?? []).filter((x) => x.dimension === d).sort(byOrder), projects = (useRows('projects') ?? []).filter((x) => x.dimension === d).sort(byOrder), tasks = (useRows('tasks') ?? []).filter((x) => x.dimension === d && !x.parent_task_id)
  const metrics = (useRows('metrics') ?? []).filter((x) => x.dimension === d).sort(byOrder), entries = useRows('metric_entries') ?? [], notes = (useRows('notes') ?? []).filter((x) => x.dimension === d), events = (useRows('events') ?? []).filter((x) => x.dimension === d).sort((a, b) => a.start_date.localeCompare(b.start_date))
  if (!d) return <Navigate to="/" replace />
  const base = { dimension: d as Dimension, sort_order: Date.now() }
  const heading = (t: string) => <h2 className="mt-10 mb-3 font-display text-2xl">{t}</h2>
  return (
    <Page>
      <PageHeader title={DIMENSION_NAMES[d]}>{ABOUT[d]}</PageHeader>
      {heading(d === 'life_admin' ? 'Errands and paperwork' : 'Things to do')}
      <div className="card p-5"><TaskList tasks={tasks} context={(t) => { const u = universes.find((x) => x.id === t.universe_id); return u && <><Dot color={u.color} size={8} />{u.name}</> }} /><div className="mt-2"><QuickAdd placeholder={d === 'life_admin' ? 'Renew passport, call the landlord…' : 'Finish chapter three, book a course…'} onAdd={(title) => insert('tasks', { ...base, title })} /></div></div>
      {heading(d === 'life_admin' ? 'Appointments and renewals' : 'Dates')}
      <ul className="mb-3 grid gap-1">{events.map((e) => <li key={e.id}><button type="button" onClick={() => open('event', e.id)} className="flex min-h-11 w-full justify-between gap-3 rounded-xl bg-surface px-4 py-2.5 text-left hover:underline"><span className="truncate">{e.title || 'Untitled'}</span><span className="shrink-0 text-muted">{formatDay(e.start_date)}</span></button></li>)}</ul>
      <Button small onClick={async () => open('event', (await insert('events', { dimension: d, start_date: new Date().toLocaleDateString('sv') })).id)}>Add a date</Button>
      {heading('Goals')}
      {goals.length > 0 && <ul className="mb-3 grid gap-4 sm:grid-cols-2">{goals.map((g) => <li key={g.id} className="flex"><GoalCard goal={g} /></li>)}</ul>}
      <QuickAdd placeholder="Add a goal" onAdd={(title) => insert('goals', { ...base, title })} />
      {heading('Projects and courses')}
      <ul className="mb-3 grid gap-1">{projects.map((p) => <li key={p.id}><button type="button" onClick={() => open('project', p.id)} className="min-h-11 w-full rounded-xl bg-surface px-4 text-left hover:underline">{p.title || 'Untitled'}</button></li>)}</ul>
      <QuickAdd placeholder="Add a project" onAdd={(title) => insert('projects', { ...base, title })} />
      {heading('Metrics')}
      <ul className="mb-3 grid gap-4">{metrics.map((m) => <li key={m.id} className="card p-5"><button type="button" onClick={() => open('metric', m.id)} className="mb-3 font-semibold hover:underline">{m.name || 'Untitled'}</button><MetricChart metric={m} entries={entries.filter((e) => e.metric_id === m.id)} /></li>)}</ul>
      <QuickAdd placeholder={d === 'life_admin' ? 'Add a metric' : 'Pages read, new words learned…'} onAdd={async (name) => open('metric', (await insert('metrics', { ...base, name: name.slice(0, 100), aggregation: 'sum' })).id)} />
      {heading('Notes')}
      <NoteWall notes={notes} />
      <Button small onClick={async () => open('note', (await insert('notes', { dimension: d })).id)}>Write a note</Button>
    </Page>
  )
}

/* ---------- Search ---------- */

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
type Hit = { key: string; type: SheetType | 'universe'; id: string; title: string; text: string; universe: string | null; at: string; archived: boolean }
const TYPES: [Hit['type'], string][] = [['universe', 'Universes'], ['note', 'Notes'], ['goal', 'Goals'], ['project', 'Projects'], ['task', 'Tasks'], ['event', 'Events'], ['journal', 'Journal'], ['achievement', 'Timeline'], ['metric', 'Metrics']]

export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? '', [text, setText] = useState(q), [type, setType] = useState<Hit['type'] | null>(null)
  const query = useDeferredValue(text)
  const navigate = useNavigate(), { open } = useSheet()
  const all = { archived: true }
  const universes = useUniverses(all), notes = useRows('notes', all), goals = useRows('goals', all), projects = useRows('projects', all), tasks = useRows('tasks', all), events = useRows('events', all), journal = useRows('journal_entries', all), moments = useRows('achievements', all), metrics = useRows('metrics', all), milestones = useRows('milestones'), tags = useRows('tags'), taggings = useRows('taggings')
  useEffect(() => { const t = setTimeout(() => setParams((p) => { if (text) p.set('q', text); else p.delete('q'); return p }, { replace: true }), 400); return () => clearTimeout(t) }, [text]) // eslint-disable-line react-hooks/exhaustive-deps

  const index = useMemo<(Hit & { hay: string })[]>(() => {
    const tagText = new Map<string, string>()
    for (const t of taggings ?? []) tagText.set(t.entity_id, `${tagText.get(t.entity_id) ?? ''} ${tags?.find((x) => x.id === t.tag_id)?.name ?? ''}`)
    const hit = (type: Hit['type'], r: { id: string; updated_at: string; archived_at: string | null; universe_id?: string | null }, title: string, body: string) => ({ key: `${type}:${r.id}`, type, id: r.id, title: title || body.slice(0, 80) || 'Untitled', text: body, universe: r.universe_id ?? null, at: r.updated_at, archived: !!r.archived_at, hay: fold(`${title} ${body} ${tagText.get(r.id) ?? ''}`) })
    return [
      ...(universes ?? []).map((u) => hit('universe', u, u.name, u.description)),
      ...(notes ?? []).map((n) => hit('note', n, n.title, [n.plain_text, n.url].filter(Boolean).join(' '))),
      ...(goals ?? []).map((g) => hit('goal', g, g.title, [g.description, ...(milestones ?? []).filter((m) => m.goal_id === g.id).map((m) => m.title)].join(' '))),
      ...(projects ?? []).map((p) => hit('project', p, p.title, p.description)), ...(tasks ?? []).map((t) => hit('task', t, t.title, t.description)),
      ...(events ?? []).map((e) => hit('event', e, e.title, e.description)), ...(journal ?? []).map((j) => hit('journal', j, j.title || formatDay(j.date), [j.body, ...j.answers.map((a) => a.answer)].join(' '))),
      ...(moments ?? []).map((a) => hit('achievement', a, a.title, a.description)), ...(metrics ?? []).map((m) => hit('metric', m, m.name, '')),
    ]
  }, [universes, notes, goals, projects, tasks, events, journal, moments, metrics, milestones, tags, taggings])

  const words = fold(query).split(/\s+/).filter(Boolean)
  const matches = words.length ? index.filter((h) => words.every((w) => h.hay.includes(w))).sort((a, b) => Number(fold(b.title).includes(words[0]!)) - Number(fold(a.title).includes(words[0]!)) || b.at.localeCompare(a.at)) : []
  const hits = matches.filter((h) => !type || h.type === type)
  return (
    <Page>
      <PageHeader title="Search" />
      <div className="relative"><SearchIcon size={20} aria-hidden className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" /><input type="search" autoFocus value={text} onChange={(e) => setText(e.target.value)} aria-label="Search everything" placeholder="Words, tags, names" className="control min-h-14 pl-12 text-lg" /></div>
      {matches.length > 0 && <div className="mt-4 flex flex-wrap gap-1.5">{TYPES.map(([t, l]) => { const n = matches.filter((h) => h.type === t).length; return n > 0 && <Chip key={t} active={type === t} onClick={() => setType(type === t ? null : t)}>{l} {n}</Chip> })}</div>}
      <p role="status" className="sr-only">{words.length ? `${hits.length} results` : ''}</p>
      {words.length > 0 && !hits.length && <p className="mt-6 text-muted">Nothing found for “{query}”.</p>}
      <ul className="mt-4 divide-y divide-line">
        {hits.slice(0, 80).map((h) => {
          const u = universes?.find((x) => x.id === (h.type === 'universe' ? h.id : h.universe))
          return <li key={h.key}><button type="button" onClick={() => (h.type === 'universe' ? navigate(`/u/${h.id}`) : open(h.type, h.id))} className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-sunken/60"><Dot color={u?.color ?? '#A5A1AF'} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{h.title}</span>{h.text && h.text !== h.title && <span className="line-clamp-1 text-sm text-muted">{h.text}</span>}</span><span className="shrink-0 text-sm text-muted">{TYPES.find(([t]) => t === h.type)![1]}{h.archived && ', archived'}</span></button></li>
        })}
      </ul>
    </Page>
  )
}
