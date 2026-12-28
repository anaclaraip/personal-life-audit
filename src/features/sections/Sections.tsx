import { ArrowDown, ArrowUp, Columns2, ExternalLink, Pin, Plus, RectangleHorizontal, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { byOrder, useAttachments, useRows, useTags } from '@/data/hooks'
import { isImage } from '@/data/files'
import { insert, insertMany, transact, update } from '@/data/repo'
import { SECTION_KINDS, type Goal, type Note, type Section, type SectionKind, type Universe } from '@/data/schema'
import { presetByKey, SECTION_INFO } from '@/data/presets'
import { INK } from '@/lib/color'
import { goalProgress } from '@/lib/progress'
import { hostOf, safeUrl } from '@/lib/url'
import { Button, cx, Dot, Empty, IconButton, ProgressBar } from '@/ui/basics'
import { Dialog } from '@/ui/dialog'
import { AutoInput, AutoTextarea, QuickAdd } from '@/ui/fields'
import { removeWithUndo, toast } from '@/ui/toast'
import { Calendar, Upcoming } from '../calendar'
import { Budget, FinanceOverview, RecurringPayments, Savings, Transactions } from '../finance'
import { MetricChart } from '../metrics'
import { Journal, Timeline } from '../moments'
import { Attachments, FileButton, attachAll, GoalCard, StoredImage, TaskList, STATUS_NAMES } from '../parts'
import { useSheet } from '../sheet'
import { EntryForm } from '../sheets/MetricSheet'
import { TimeSpace } from '../time'
import { VisionBoard } from '../vision/VisionBoard'

/** `first` is true for the first section of its kind, which also shows items not filed in a particular section. */
interface SectionProps { section: Section; universe: Universe; first: boolean; ids: string[] }

const BODY: Record<SectionKind, (p: SectionProps) => ReactNode> = {
  overview: Overview, goals: Goals, projects: Projects, tasks: Tasks, notes: Notes, metrics: Metrics, resources: Resources,
  calendar: ({ universe }) => <Calendar universeId={universe.id} />,
  vision: ({ universe }) => <VisionBoard universeId={universe.id} />,
  timeline: ({ universe }) => <Timeline universeId={universe.id} />,
  journal: ({ universe }) => <Journal universeId={universe.id} />,
  time: ({ universe }) => <TimeSpace universeId={universe.id} />,
  finance_overview: () => <FinanceOverview />, budget: () => <Budget />, transactions: () => <Transactions />, recurring: () => <RecurringPayments />,
  savings: ({ universe }) => <Savings universeId={universe.id} />,
}
/** Sections with their own cards sit directly on the page; the rest get a card around them. */
const OPEN: SectionKind[] = ['goals', 'notes', 'vision', 'timeline', 'journal', 'projects', 'metrics', 'calendar']

export function Sections({ universe, sections, customising }: { universe: Universe; sections: Section[]; customising: boolean }) {
  const [adding, setAdding] = useState(false)
  const move = (i: number, d: number) => {
    const order = [...sections]
    const [s] = order.splice(i, 1)
    order.splice(i + d, 0, s!)
    void transact(async () => { for (const [n, x] of order.entries()) if (x.sort_order !== n) await update('sections', x.id, { sort_order: n }) })
  }
  return (
    <>
      {!sections.length && !customising && <div className="card p-6"><Empty action={<Button small look="universe" icon={Plus} onClick={() => setAdding(true)}>Add a section</Button>}>This universe is empty, ready for whatever you want to keep in it.</Empty></div>}
      <div className="grid grid-cols-1 items-start gap-x-6 gap-y-10 lg:grid-cols-2">
        {sections.map((s, i) => {
          const Body = BODY[s.kind]
          const framed = !OPEN.includes(s.kind)
          return (
            <section key={s.id} id={`section-${s.id}`} aria-label={s.title} className={cx('min-w-0 scroll-mt-6', s.width === 'full' && 'lg:col-span-2')}>
              {customising ? (
                <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-dashed border-muted bg-surface p-2">
                  <AutoInput required label="Section name" maxLength={80} value={s.title} onSave={(title) => update('sections', s.id, { title })} className="quiet flex-1 basis-40 px-2 py-1.5 font-display text-xl" />
                  <IconButton label={`Move ${s.title} up`} icon={ArrowUp} disabled={i === 0} onClick={() => move(i, -1)} />
                  <IconButton label={`Move ${s.title} down`} icon={ArrowDown} disabled={i === sections.length - 1} onClick={() => move(i, 1)} />
                  <IconButton label={s.width === 'full' ? 'Make half width' : 'Make full width'} icon={s.width === 'full' ? Columns2 : RectangleHorizontal} className="hidden! lg:inline-grid!" onClick={() => void update('sections', s.id, { width: s.width === 'full' ? 'half' : 'full' })} />
                  <IconButton label={`Remove ${s.title}`} icon={Trash2} onClick={() => void removeWithUndo('sections', s.id, 'Section')} />
                  <p className="basis-full px-2 pb-1 text-sm text-muted">{SECTION_INFO[s.kind].about}</p>
                </div>
              ) : (
                <>
                  <h2 className="mb-3 font-display text-2xl">
                    <button type="button" aria-expanded={!s.collapsed} title={s.collapsed ? 'Unfold' : 'Fold away'} onClick={() => void update('sections', s.id, { collapsed: !s.collapsed })} className="flex items-center gap-2.5 rounded text-left hover:opacity-75"><span aria-hidden className={cx('size-2.5 rounded-full transition', s.collapsed ? 'border-2 border-u-strong' : 'bg-u-strong')} />{s.title}</button>
                  </h2>
                  {!s.collapsed && <div className={framed ? 'card p-5 sm:p-6' : ''}><Body section={s} universe={universe} first={sections.findIndex((x) => x.kind === s.kind) === i} ids={sections.filter((x) => x.kind === s.kind).map((x) => x.id)} /></div>}
                </>
              )}
            </section>
          )
        })}
      </div>
      {customising && <Button className="mt-6 w-full border-dashed" icon={Plus} onClick={() => setAdding(true)}>Add a section</Button>}
      {adding && <AddSection universe={universe} sections={sections} onClose={() => setAdding(false)} />}
    </>
  )
}

const FINANCE: SectionKind[] = ['finance_overview', 'transactions', 'budget', 'savings', 'recurring']

function AddSection({ universe, sections, onClose }: { universe: Universe; sections: Section[]; onClose: () => void }) {
  const add = async (kind: SectionKind) => {
    const same = sections.filter((s) => s.kind === kind).length
    await insert('sections', { universe_id: universe.id, kind, title: SECTION_INFO[kind].title + (same ? ` ${same + 1}` : ''), sort_order: sections.length })
    onClose()
  }
  const list = (kinds: readonly SectionKind[]) => <ul className="grid gap-1.5 sm:grid-cols-2">{kinds.map((k) => <li key={k}><button type="button" onClick={() => void add(k)} className="h-full w-full rounded-2xl border border-line bg-surface p-4 text-left hover:border-muted"><span className="block font-semibold">{SECTION_INFO[k].title}</span><span className="mt-0.5 block text-sm text-muted">{SECTION_INFO[k].about}</span></button></li>)}</ul>
  return (
    <Dialog title="Add a section" wide onClose={onClose}>
      {list(SECTION_KINDS.filter((k) => !FINANCE.includes(k)))}
      <h3 className="mt-7 mb-2.5 font-semibold">Money</h3>
      {list(FINANCE)}
    </Dialog>
  )
}

export const createSections = (universe_id: string, kinds: SectionKind[]) => insertMany('sections', kinds.map((kind, sort_order) => ({ universe_id, kind, title: SECTION_INFO[kind].title, sort_order })))

/* ---------- Section contents ---------- */

function Overview({ section, universe }: SectionProps) {
  const goals = (useRows('goals') ?? []).filter((g) => g.universe_id === universe.id && g.status === 'active').sort(byOrder)
  return (
    <div className="grid gap-6">
      <AutoTextarea label="About this universe" value={section.body} onSave={(body) => update('sections', section.id, { body })} minRows={1} placeholder="What does this part of your life mean to you right now?" className="border-transparent! bg-transparent! px-0! text-lg" />
      <div className="grid gap-8 md:grid-cols-2">
        <div><h3 className="mb-1 font-semibold">Coming up</h3><Upcoming universeId={universe.id} /></div>
        <div><h3 className="mb-1 font-semibold">In motion</h3>{goals.length ? <GoalLines goals={goals.slice(0, 5)} /> : <p className="text-muted">Goals you are working towards appear here.</p>}</div>
      </div>
    </div>
  )
}

export function GoalLines({ goals }: { goals: Goal[] }) {
  const { open } = useSheet()
  return <ul className="grid gap-3 pt-1.5">{goals.map((g) => <li key={g.id}><button type="button" onClick={() => open('goal', g.id)} className="block w-full rounded-lg text-left hover:opacity-75"><span className="mb-1.5 flex justify-between gap-3"><span className="truncate">{g.title || 'Untitled'}</span><span className="tabular-nums text-muted">{Math.round(goalProgress(g))}%</span></span><ProgressBar value={goalProgress(g)} label={`Progress on ${g.title}`} /></button></li>)}</ul>
}

function Goals({ universe }: SectionProps) {
  const rows = useRows('goals')?.filter((g) => g.universe_id === universe.id).sort(byOrder)
  const current = rows?.filter((g) => g.status === 'active' || g.status === 'idea' || g.status === 'paused') ?? [], past = rows?.filter((g) => g.status === 'completed' || g.status === 'released') ?? []
  return (
    <div>
      {current.length > 0 && <ul className="mb-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-4">{current.map((g) => <li key={g.id} className="flex"><GoalCard goal={g} /></li>)}</ul>}
      {rows && !rows.length && <Empty>A goal can be exact, such as a sum to save, or just a direction. Dates are optional and nothing happens when they pass.</Empty>}
      <div className="max-w-lg"><QuickAdd placeholder="Add a goal" onAdd={(title) => insert('goals', { title, universe_id: universe.id, sort_order: Date.now() })} /></div>
      {past.length > 0 && <details className="mt-4"><summary className="w-fit py-1.5 text-muted hover:text-ink">{past.length} reached or let go</summary><ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-4">{past.map((g) => <li key={g.id} className="flex"><GoalCard goal={g} /></li>)}</ul></details>}
    </div>
  )
}

function Projects({ universe }: SectionProps) {
  const { open } = useSheet()
  const rows = useRows('projects')?.filter((p) => p.universe_id === universe.id).sort(byOrder), tasks = useRows('tasks') ?? []
  return (
    <div>
      {rows && !rows.length && <Empty>Anything with more than one step: a portfolio, a garden, a thesis.</Empty>}
      <ul className="mb-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-4">
        {rows?.map((p) => {
          const mine = tasks.filter((t) => t.project_id === p.id && !t.parent_task_id)
          return <li key={p.id} className="flex"><button type="button" onClick={() => open('project', p.id)} className={cx('card flex w-full flex-col p-5 text-left transition hover:shadow-lift', p.status === 'completed' && 'opacity-75')}>
            <span className="font-display text-xl leading-snug wrap-anywhere">{p.title || 'Untitled'}</span>
            {p.description && <span className="mt-1.5 line-clamp-2 text-muted">{p.description}</span>}
            <span className="mt-auto pt-4 text-sm text-muted">{[p.status === 'completed' ? 'Finished' : STATUS_NAMES[p.status], mine.length > 0 && `${mine.filter((t) => t.completed_at).length} of ${mine.length} tasks`].filter(Boolean).join(', ')}</span>
          </button></li>
        })}
      </ul>
      <div className="max-w-lg"><QuickAdd placeholder="Add a project" onAdd={(title) => insert('projects', { title, universe_id: universe.id, sort_order: Date.now() })} /></div>
    </div>
  )
}

function Tasks({ section, universe, first, ids }: SectionProps) {
  const projects = useRows('projects') ?? []
  const rows = useRows('tasks')?.filter((t) => t.universe_id === universe.id && !t.parent_task_id && (t.section_id === section.id || (first && !ids.includes(t.section_id ?? '')))) ?? []
  return (
    <div>
      {rows.length > 0 ? <TaskList tasks={rows} context={(t) => { const p = projects.find((x) => x.id === t.project_id); return p && <span>{p.title}</span> }} /> : <Empty>Small things you would like to remember. Dates and priorities are optional.</Empty>}
      <div className="mt-2"><QuickAdd placeholder="Add a task" onAdd={(title) => insert('tasks', { title, universe_id: universe.id, section_id: section.id, sort_order: Date.now() })} /></div>
    </div>
  )
}

function Notes({ section, universe, first, ids }: SectionProps) {
  const rows = useRows('notes')?.filter((n) => n.universe_id === universe.id && (n.section_id === section.id || (first && !ids.includes(n.section_id ?? ''))))
  const { open } = useSheet()
  const create = async (kind: Note['kind']) => open('note', (await insert('notes', { kind, universe_id: universe.id, section_id: section.id, sort_order: Date.now(), ...(kind === 'checklist' ? { content: { type: 'doc', content: [{ type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph' }] }] }] } } : {}) })).id)
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2"><Button small icon={Plus} onClick={() => void create('note')}>Note</Button><Button small icon={Plus} onClick={() => void create('checklist')}>Checklist</Button><Button small icon={Plus} onClick={() => void create('link')}>Link</Button></div>
      {rows && !rows.length ? <Empty>Quick thoughts and long documents both fit here.</Empty> : <NoteWall notes={rows ?? []} />}
    </div>
  )
}

export function NoteWall({ notes }: { notes: Note[] }) {
  const sorted = [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated_at.localeCompare(a.updated_at))
  return <ul className="columns-[15rem] gap-4">{sorted.map((n) => <li key={n.id} className="mb-4 break-inside-avoid"><NoteCard note={n} /></li>)}</ul>
}

interface DocNode { type?: string; attrs?: { checked?: boolean }; content?: DocNode[]; text?: string }
const textOf = (n: DocNode): string => n.text ?? (n.content ?? []).map(textOf).join(' ')

function NoteCard({ note }: { note: Note }) {
  const { open } = useSheet()
  const image = useAttachments(note.id)?.find((f) => isImage(f.mime_type)), tags = useTags({ type: 'note', id: note.id })
  const list = note.content?.type === 'doc' ? ((note.content.content as DocNode[] | undefined) ?? []).find((c) => c.type === 'taskList')?.content : undefined
  const url = safeUrl(note.url)
  return (
    <div className="card relative overflow-hidden transition hover:shadow-lift" style={note.color ? { background: note.color, color: INK } : undefined}>
      <button type="button" onClick={() => open('note', note.id)} className="block w-full text-left">
        {image && <StoredImage id={image.id} alt="" className="max-h-64 w-full object-cover" />}
        <span className="block p-5">
          {note.pinned && <Pin size={15} aria-label="Pinned" className="float-right" />}
          {note.title && <span className="mb-1.5 block font-display text-xl leading-snug wrap-anywhere">{note.title}</span>}
          {list ? list.slice(0, 7).map((i, k) => <span key={k} className="flex items-start gap-2.5 py-0.5"><span aria-hidden className={cx('mt-1.5 size-3 shrink-0 rounded-[4px] border-2 border-current', i.attrs?.checked && 'bg-current')} /><span className={cx('min-w-0 wrap-anywhere', i.attrs?.checked && 'line-through opacity-60')}>{textOf(i) || 'Empty item'}</span></span>)
            : note.plain_text && <span className="line-clamp-8 block whitespace-pre-line wrap-anywhere">{note.plain_text.slice(0, 600)}</span>}
          {list && list.length > 7 && <span className="text-sm opacity-75">and {list.length - 7} more</span>}
          {!note.title && !note.plain_text && !list && !url && <span className="opacity-60">{image ? 'Image' : 'Empty note'}</span>}
          {tags.length > 0 && <span className="mt-3 block text-sm opacity-75">{tags.map((t) => t.name).join(', ')}</span>}
        </span>
      </button>
      {url && <a href={url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2 border-t border-current/15 px-5 font-medium hover:underline"><ExternalLink size={16} aria-hidden /><span className="truncate">{hostOf(url)}</span></a>}
    </div>
  )
}

function Metrics({ universe }: SectionProps) {
  const rows = useRows('metrics')?.filter((m) => m.universe_id === universe.id).sort(byOrder), entries = useRows('metric_entries') ?? []
  const { open } = useSheet()
  const ideas = (presetByKey(universe.preset)?.metrics ?? []).filter((i) => !rows?.some((m) => m.name === i.name))
  return (
    <div>
      {rows && !rows.length && <Empty>Follow any number you are curious about: a weight, a grade, books read. You choose the unit and add values yourself.</Empty>}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,26rem),1fr))] gap-4">
        {rows?.map((m) => (
          <li key={m.id} className="card min-w-0 p-5">
            <button type="button" onClick={() => open('metric', m.id)} className="mb-3 font-semibold hover:underline">{m.name || 'Untitled'}</button>
            <MetricChart metric={m} entries={entries.filter((e) => e.metric_id === m.id)} />
            <div className="mt-4"><EntryForm metric={m} /></div>
          </li>
        ))}
      </ul>
      <div className="mt-4 max-w-lg"><QuickAdd placeholder="Add a metric" onAdd={async (name) => open('metric', (await insert('metrics', { name: name.slice(0, 100), universe_id: universe.id, sort_order: Date.now() })).id)} /></div>
      {ideas.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">Or start with{ideas.map((i) => <Button key={i.name} small onClick={() => void insert('metrics', { ...i, universe_id: universe.id, sort_order: Date.now() })}>{i.name}</Button>)}</div>}
    </div>
  )
}

function Resources({ section, universe }: SectionProps) {
  const files = useAttachments(section.id), links = (useRows('notes') ?? []).filter((n) => n.universe_id === universe.id && n.kind === 'link' && safeUrl(n.url))
  const { open } = useSheet()
  return (
    <div>
      {files && !files.length ? <Empty action={<FileButton onFiles={(f) => attachAll(f, { type: 'section', id: section.id })}>Add files</FileButton>}>Keep documents, scans and images here, up to 25 MB each.</Empty> : <div className="-mt-7"><Attachments title="Files" entity={{ type: 'section', id: section.id }} /></div>}
      <h3 className="mt-6 mb-1 font-semibold">Links</h3>
      <ul className="mb-3">{links.map((l) => <li key={l.id} className="flex items-center gap-2"><Dot color="var(--u)" /><a href={safeUrl(l.url)!} target="_blank" rel="noopener noreferrer" className="min-h-11 min-w-0 flex-1 truncate py-2.5 hover:underline">{l.title || l.plain_text || hostOf(l.url!)}</a><Button small look="ghost" onClick={() => open('note', l.id)}>Edit</Button></li>)}</ul>
      <QuickAdd placeholder="Paste a web address" onAdd={async (t) => { const url = safeUrl(t); if (url) await insert('notes', { kind: 'link', url, universe_id: universe.id, sort_order: Date.now() }); else toast('That does not look like a web address.') }} />
    </div>
  )
}
