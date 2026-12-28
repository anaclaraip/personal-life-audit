import { Archive, ArchiveRestore, Check, Download, FileText, Link2, Paperclip, Plus, Target, Trash2, X, CheckSquare, FolderOpen, StickyNote } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { attachFile, formatBytes, isImage, loadBlob } from '@/data/files'
import { byOrder, useAttachments, usePreferences, useRows, useSubtasks, useTags, useFileUrl, useUniverses } from '@/data/hooks'
import { addTag, archive, link, remove, unarchive } from '@/data/repo'
import { ENTITY_TABLE, type Attachment, type Dimension, type EntityType, type Goal, type Task } from '@/data/schema'
import { formatRelative } from '@/lib/dates'
import { formatNumber } from '@/lib/metrics'
import { goalProgress } from '@/lib/progress'
import { Button, cx, IconButton, ProgressBar } from '@/ui/basics'
import { Dialog } from '@/ui/dialog'
import { Field, Select, UniverseSelect } from '@/ui/fields'
import { removeWithUndo, toast } from '@/ui/toast'
import { moveToUniverse, setTaskDone } from './actions'
import { useSheet } from './sheet'

export type Entity = { type: EntityType; id: string }

export function Block({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="mt-7">
      <div className="mb-2.5 flex min-h-9 items-center justify-between gap-3"><h3 className="font-semibold">{title}</h3>{action}</div>
      {children}
    </section>
  )
}

export const DIMENSION_NAMES: Record<Dimension, string> = { personal_growth: 'Personal growth', life_admin: 'Life admin' }

/** Universe, plus the optional app-wide spaces when they are switched on. */
export function Placement({ table, row, onDimension }: { table: Parameters<typeof moveToUniverse>[0]; row: { id: string; universe_id: string | null; dimension?: Dimension | null }; onDimension?: (d: Dimension | null) => void }) {
  const { features } = usePreferences()
  const available = (['personal_growth', 'life_admin'] as const).filter((d) => features[d] || row.dimension === d)
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Universe">{(id) => <UniverseSelect id={id} value={row.universe_id} onChange={(u) => void moveToUniverse(table, row.id, u)} />}</Field>
      {onDimension && available.length > 0 && (
        <Field label="Also show in">{(id) => (
          <Select id={id} value={row.dimension ?? ''} onChange={(e) => onDimension((e.target.value || null) as Dimension | null)}>
            <option value="">Nowhere else</option>
            {available.map((d) => <option key={d} value={d}>{DIMENSION_NAMES[d]}</option>)}
          </Select>
        )}</Field>
      )}
    </div>
  )
}

export function Tags({ entity }: { entity: Entity }) {
  const tags = useTags(entity)
  const all = useRows('tags')
  const [text, setText] = useState('')
  const add = () => { if (text.trim()) void addTag(text, entity); setText('') }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {tags.map((t) => (
        <span key={t.id} className="inline-flex min-h-8 items-center gap-1 rounded-full bg-sunken pl-3 pr-1 text-sm">
          {t.name}
          <button type="button" aria-label={`Remove tag ${t.name}`} onClick={() => void remove('taggings', t.id)} className="grid size-6 place-items-center rounded-full hover:bg-line"><X size={13} aria-hidden /></button>
        </span>
      ))}
      <input list="all-tags" value={text} maxLength={60} placeholder="Add a tag" aria-label="Add a tag" onChange={(e) => setText(e.target.value)} onBlur={add}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add() } }} className="quiet min-h-8 w-32! px-2 text-sm" />
      <datalist id="all-tags">{all?.map((t) => <option key={t.id} value={t.name} />)}</datalist>
    </div>
  )
}

export function StoredImage({ id, alt, className }: { id: string; alt: string; className?: string }) {
  const url = useFileUrl(id)
  if (url === undefined) return <div className={cx('bg-sunken', className)} />
  if (url === null) return <div className={cx('grid place-items-center bg-sunken p-3 text-center text-sm text-muted', className)}>Image not on this device yet</div>
  return <img src={url} alt={alt} className={className} />
}

export function FileButton({ onFiles, accept, children, small = true, multiple = true }: { onFiles: (files: File[]) => unknown; accept?: string; children: ReactNode; small?: boolean; multiple?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button small={small} icon={Paperclip} onClick={() => ref.current?.click()}>{children}</Button>
      <input ref={ref} type="file" hidden multiple={multiple} accept={accept} aria-label="Choose files" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) void onFiles(f) }} />
    </>
  )
}

export async function attachAll(files: File[], entity: Entity) {
  for (const f of files) {
    try { await attachFile(f, entity) } catch (e) { toast(e instanceof Error ? e.message : 'That file could not be saved.') }
  }
}

async function download(a: Attachment) {
  const blob = await loadBlob(a.id)
  if (!blob) return toast('This file is not on this device yet. Connect to fetch it.')
  const url = URL.createObjectURL(blob)
  Object.assign(document.createElement('a'), { href: url, download: a.name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function Attachments({ entity, title = 'Images and files' }: { entity: Entity; title?: string }) {
  const files = useAttachments(entity.id)
  const [viewing, setViewing] = useState<Attachment | null>(null)
  const images = files?.filter((f) => isImage(f.mime_type)) ?? [], others = files?.filter((f) => !isImage(f.mime_type)) ?? []
  return (
    <Block title={title} action={<FileButton onFiles={(f) => attachAll(f, entity)}>Attach</FileButton>}>
      {images.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {images.map((f) => (
            <li key={f.id} className="group relative">
              <button type="button" aria-label={`View ${f.name}`} className="block w-full" onClick={() => setViewing(f)}><StoredImage id={f.id} alt={f.name} className="aspect-square w-full rounded-2xl object-cover" /></button>
              <IconButton label={`Remove ${f.name}`} icon={X} size={15} className="absolute right-1.5 top-1.5 size-8! bg-surface" onClick={() => void removeWithUndo('attachments', f.id, 'Image')} />
            </li>
          ))}
        </ul>
      )}
      <ul className="mt-2 grid gap-1">
        {others.map((f) => (
          <li key={f.id} className="flex items-center gap-2 rounded-xl bg-surface py-1 pl-3 pr-1">
            <FileText size={17} aria-hidden className="shrink-0" />
            <span className="min-w-0 flex-1 truncate">{f.name}</span>
            <span className="text-sm text-muted">{formatBytes(f.size_bytes)}</span>
            <IconButton label={`Download ${f.name}`} icon={Download} onClick={() => void download(f)} />
            <IconButton label={`Remove ${f.name}`} icon={X} onClick={() => void removeWithUndo('attachments', f.id, 'File')} />
          </li>
        ))}
      </ul>
      {viewing && <Dialog title={viewing.name} wide onClose={() => setViewing(null)} actions={<IconButton label="Download" icon={Download} onClick={() => void download(viewing)} />}><StoredImage id={viewing.id} alt={viewing.name} className="mx-auto max-h-[75dvh] rounded-2xl" /></Dialog>}
    </Block>
  )
}

/* ---------- Connections between things ---------- */

const LINKABLE = [['goal', 'Goals', Target], ['project', 'Projects', FolderOpen], ['task', 'Tasks', CheckSquare], ['note', 'Notes', StickyNote]] as const
type LinkableType = (typeof LINKABLE)[number][0]

export function useLinkables() {
  const goals = useRows('goals'), projects = useRows('projects'), tasks = useRows('tasks'), notes = useRows('notes')
  return useMemo(() => {
    const named = (type: LinkableType, rows: { id: string; title: string; universe_id: string | null }[] | undefined, fallback: (r: never) => string = () => '') =>
      (rows ?? []).map((r) => ({ type, id: r.id, title: r.title || fallback(r as never) || 'Untitled', universe_id: r.universe_id }))
    return [...named('goal', goals), ...named('project', projects), ...named('task', tasks), ...named('note', notes, (n: { plain_text: string }) => n.plain_text.slice(0, 80))]
  }, [goals, projects, tasks, notes])
}

export function ItemPicker({ onPick, onClose, exclude = [], title = 'Connect to' }: { onPick: (item: { type: LinkableType; id: string }) => void; onClose: () => void; exclude?: string[]; title?: string }) {
  const items = useLinkables(), universes = useUniverses()
  const [q, setQ] = useState('')
  const found = items.filter((i) => !exclude.includes(i.id) && i.title.toLowerCase().includes(q.toLowerCase()))
  return (
    <Dialog title={title} onClose={onClose}>
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a goal, project, task or note" aria-label="Find an item" className="control" />
      <div className="mt-3 min-h-40">
        {LINKABLE.map(([type, label, Icon]) => {
          const list = found.filter((i) => i.type === type).slice(0, q ? 20 : 6)
          return list.length > 0 && (
            <div key={type} className="mt-4">
              <h3 className="mb-1 text-sm font-medium text-muted">{label}</h3>
              {list.map((i) => <button key={i.id} type="button" onClick={() => onPick(i)} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-sunken"><Icon size={17} aria-hidden className="shrink-0" /><span className="min-w-0 flex-1 truncate">{i.title}</span><span className="shrink-0 text-sm text-muted">{universes?.find((u) => u.id === i.universe_id)?.name}</span></button>)}
            </div>
          )
        })}
        {!found.length && <p className="mt-6 text-muted">{q ? 'Nothing matches that.' : 'Once you have goals, projects, tasks or notes, you can connect them here.'}</p>}
      </div>
    </Dialog>
  )
}

export function Connections({ entity }: { entity: Entity }) {
  const links = useRows('links'), items = useLinkables(), { open } = useSheet()
  const [picking, setPicking] = useState(false)
  const mine = (links ?? []).filter((l) => l.from_id === entity.id || l.to_id === entity.id).flatMap((l) => {
    const other = l.from_id === entity.id ? l.to_id : l.from_id
    const item = items.find((i) => i.id === other)
    return item ? [{ link: l.id, ...item }] : []
  })
  return (
    <Block title="Connections" action={<Button small icon={Link2} onClick={() => setPicking(true)}>Connect</Button>}>
      <ul className="grid gap-1">
        {mine.map((m) => {
          const Icon = LINKABLE.find(([t]) => t === m.type)![2]
          return (
            <li key={m.link} className="flex items-center rounded-xl bg-surface pr-1">
              <button type="button" onClick={() => open(m.type, m.id)} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 px-3 text-left hover:underline"><Icon size={17} aria-hidden className="shrink-0" /><span className="truncate">{m.title}</span></button>
              <IconButton label={`Disconnect ${m.title}`} icon={X} onClick={() => void remove('links', m.link)} />
            </li>
          )
        })}
      </ul>
      {picking && <ItemPicker exclude={[entity.id, ...mine.map((m) => m.id)]} onClose={() => setPicking(false)} onPick={(i) => { void link(entity, i); setPicking(false) }} />}
    </Block>
  )
}

export function SheetFooter({ entity, what, row, onClose }: { entity: { type: Exclude<EntityType, 'universe'>; id: string }; what: string; row: { created_at: string; updated_at: string; archived_at: string | null }; onClose: () => void }) {
  const table = ENTITY_TABLE[entity.type]
  const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  return (
    <footer className="mt-9 flex flex-wrap items-center gap-2 border-t border-line pt-4">
      <p className="mr-auto text-sm text-muted">Created {when(row.created_at)}<br />Edited {when(row.updated_at)}</p>
      {row.archived_at
        ? <Button small look="ghost" icon={ArchiveRestore} onClick={() => void unarchive(table, entity.id)}>Unarchive</Button>
        : <Button small look="ghost" icon={Archive} onClick={() => { void archive(table, entity.id); onClose(); toast(`${what} archived.`, { label: 'Undo', run: () => unarchive(table, entity.id) }) }}>Archive</Button>}
      <Button small look="danger" icon={Trash2} onClick={() => { onClose(); void removeWithUndo(table, entity.id, what) }}>Delete</Button>
    </footer>
  )
}

/* ---------- Tasks and goals in lists ---------- */

export function TaskCheck({ task }: { task: Task }) {
  const done = !!task.completed_at
  return (
    <button type="button" role="checkbox" aria-checked={done} aria-label={task.title || 'Untitled task'} onClick={() => void setTaskDone(task, !done)} className="group grid size-11 shrink-0 place-items-center">
      <span className={cx('grid size-6 place-items-center rounded-full border-2 transition', done ? 'border-u-strong bg-u-strong text-surface' : 'border-muted group-hover:border-ink')}>{done && <Check size={14} strokeWidth={3} aria-hidden />}</span>
    </button>
  )
}

const PRIORITY = { none: '', low: 'Low', medium: 'Medium', high: 'High' }
export function TaskRow({ task, context }: { task: Task; context?: ReactNode }) {
  const { open } = useSheet()
  const subs = useSubtasks(task.id) ?? []
  const details = [
    task.due_date && formatRelative(task.due_date),
    subs.length > 0 && `${subs.filter((s) => s.completed_at).length} of ${subs.length} steps`,
    task.priority !== 'none' && `${PRIORITY[task.priority]} priority`,
    task.recurrence && 'Repeats',
  ].filter(Boolean)
  return (
    <li className="flex items-start rounded-xl hover:bg-sunken/60">
      <TaskCheck task={task} />
      <button type="button" onClick={() => open('task', task.id)} className="min-h-11 min-w-0 flex-1 py-2.5 pr-3 text-left">
        <span className={cx('block wrap-anywhere', task.completed_at && 'text-muted line-through')}>{task.title || 'Untitled'}</span>
        {(details.length > 0 || context) && <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted">{context}{details.join(', ')}</span>}
      </button>
    </li>
  )
}

/** Open tasks first by their own order; finished ones tucked away. */
export function TaskList({ tasks, context }: { tasks: Task[]; context?: (t: Task) => ReactNode }) {
  const open = tasks.filter((t) => !t.completed_at).sort(byOrder)
  const done = tasks.filter((t) => t.completed_at).sort((a, b) => b.completed_at!.localeCompare(a.completed_at!))
  return (
    <>
      <ul className="-mx-2">{open.map((t) => <TaskRow key={t.id} task={t} context={context?.(t)} />)}</ul>
      {done.length > 0 && (
        <details className="mt-1">
          <summary className="w-fit rounded py-1.5 text-sm text-muted hover:text-ink">{done.length} done</summary>
          <ul className="-mx-2">{done.slice(0, 100).map((t) => <TaskRow key={t.id} task={t} context={context?.(t)} />)}</ul>
        </details>
      )}
    </>
  )
}

export const STATUS_NAMES: Record<Goal['status'], string> = { idea: 'Someday', active: 'In motion', paused: 'Resting', completed: 'Reached', released: 'Let go' }
export const goalValues = (g: Goal) => (g.progress_mode === 'measurable' && g.target_value !== null ? `${formatNumber(g.current_value)} of ${formatNumber(g.target_value)}${g.unit ? ` ${g.unit}` : ''}` : null)

export function GoalCard({ goal }: { goal: Goal }) {
  const { open } = useSheet()
  const p = goalProgress(goal)
  return (
    <button type="button" onClick={() => open('goal', goal.id)} className="card flex w-full flex-col overflow-hidden text-left transition hover:shadow-lift">
      {goal.image_attachment_id && <StoredImage id={goal.image_attachment_id} alt="" className="h-32 w-full object-cover" />}
      <span className="flex w-full flex-1 flex-col p-5">
        <span className="font-display text-xl leading-snug wrap-anywhere">{goal.title || 'Untitled'}</span>
        <span className="mt-1 text-sm text-muted">{[goal.status !== 'active' && STATUS_NAMES[goal.status], goal.target_date && formatRelative(goal.target_date)].filter(Boolean).join(', ')}</span>
        <span className="mt-auto flex w-full items-baseline justify-between gap-3 pt-5 text-sm"><span>{goalValues(goal)}</span><span className="tabular-nums">{Math.round(p)}%</span></span>
        <span className="mt-1.5 block w-full"><ProgressBar value={p} label={`Progress on ${goal.title || 'this goal'}`} /></span>
      </span>
    </button>
  )
}

export function AddLink({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return <Button small icon={Plus} onClick={onClick}>{children}</Button>
}
