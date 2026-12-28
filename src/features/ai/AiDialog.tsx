import { Sparkles } from 'lucide-react'
import { useCallback, useEffect, useState, type ComponentProps } from 'react'
import { z } from 'zod'
import { db } from '@/data/db'
import { usePreferences, useUniverses } from '@/data/hooks'
import { addTag, insert, link, transact, update } from '@/data/repo'
import { backend } from '@/data/remote'
import type { Goal, Note } from '@/data/schema'
import { today } from '@/lib/dates'
import { Button, Loading } from '@/ui/basics'
import { Dialog } from '@/ui/dialog'
import { UniverseSelect } from '@/ui/fields'
import { toast } from '@/ui/toast'
import { textDoc } from '../actions'

type Request = { action: 'organise_note'; note: Note } | { action: 'break_down_goal'; goal: Goal }

/** Only appears when a backend exists, someone is signed in, and the assistant is switched on. */
export function AiButton({ request, ...rest }: { request: Request } & Omit<ComponentProps<typeof Button>, 'onClick'>) {
  const [open, setOpen] = useState(false)
  const { features } = usePreferences()
  if (!backend || !features.ai) return null
  return <><Button icon={Sparkles} {...rest} onClick={() => setOpen(true)} />{open && <AiDialog request={request} onClose={() => setOpen(false)} />}</>
}

const answerSchema = z.object({
  summary: z.string(), universe_id: z.string(), tags: z.array(z.string()), tasks: z.array(z.string()), milestones: z.array(z.string()), connections: z.array(z.string()),
  goals: z.array(z.object({ title: z.string(), description: z.string(), milestones: z.array(z.string()) })),
})

interface Line { on: boolean; text: string }
interface Draft { summary: Line; universe: { on: boolean; id: string | null }; tags: Line[]; tasks: Line[]; milestones: Line[]; goals: { on: boolean; text: string; description: string; milestones: Line[] }[]; connections: (Line & { id: string; type: 'goal' | 'project' })[] }
const lines = (a: string[]): Line[] => a.filter((t) => t.trim()).map((text) => ({ on: true, text }))

async function ask(request: Request): Promise<Draft> {
  const live = <T extends { deleted_at: string | null; archived_at: string | null }>(rows: T[]) => rows.filter((r) => !r.deleted_at && !r.archived_at)
  const goals = live(await db.rows('goals').toArray()), projects = live(await db.rows('projects').toArray())
  const names = (rows: { id: string; title: string }[]) => rows.filter((r) => r.title).slice(0, 200).map((r) => ({ id: r.id, name: r.title }))
  const body = request.action === 'organise_note'
    ? {
        action: request.action, today: today(), text: [request.note.title, request.note.plain_text, request.note.url].filter(Boolean).join('\n\n').slice(0, 40_000),
        universes: live(await db.rows('universes').toArray()).slice(0, 100).map((u) => ({ id: u.id, name: u.name })),
        tags: live(await db.rows('tags').toArray()).slice(0, 300).map((t) => t.name), goals: names(goals), projects: names(projects),
      }
    : {
        action: request.action, today: today(), text: [request.goal.title, request.goal.description].filter(Boolean).join('\n\n').slice(0, 40_000),
        existing: live(await db.rows('milestones').where('goal_id').equals(request.goal.id).toArray()).slice(0, 100).map((m) => m.title),
      }
  if (!body.text.trim()) throw new Error('Write something first, then the assistant has something to work with.')
  const a = answerSchema.parse(await backend!.ai.invoke(body))
  return {
    summary: { on: false, text: a.summary }, universe: { on: !!a.universe_id, id: a.universe_id || null }, tags: lines(a.tags), tasks: lines(a.tasks), milestones: lines(a.milestones),
    goals: a.goals.map((g) => ({ on: true, text: g.title, description: g.description, milestones: lines(g.milestones) })),
    connections: a.connections.flatMap((id) => { const g = goals.find((x) => x.id === id), p = projects.find((x) => x.id === id); const it = g ?? p; return it ? [{ on: true, id, text: it.title, type: g ? 'goal' as const : 'project' as const }] : [] }),
  }
}

async function apply(request: Request, d: Draft) {
  await transact(async () => {
    const chosen = (l: Line[]) => l.filter((x) => x.on && x.text.trim())
    if (request.action === 'break_down_goal') {
      let order = Date.now()
      for (const m of chosen(d.milestones)) await insert('milestones', { goal_id: request.goal.id, title: m.text, sort_order: order++ })
      return
    }
    const { note } = request
    const self = { type: 'note', id: note.id } as const
    const universe_id = d.universe.on ? d.universe.id : note.universe_id
    if (universe_id !== note.universe_id) await update('notes', note.id, { universe_id, section_id: null })
    for (const t of chosen(d.tags)) await addTag(t.text, self)
    for (const c of chosen(d.connections) as Draft['connections']) await link(self, c)
    for (const t of chosen(d.tasks)) await link(self, { type: 'task', id: (await insert('tasks', { title: t.text, universe_id, sort_order: Date.now() })).id })
    for (const g of d.goals.filter((x) => x.on && x.text.trim())) {
      const goal = await insert('goals', { title: g.text, description: g.description, universe_id, sort_order: Date.now() })
      let order = 0
      for (const m of chosen(g.milestones)) await insert('milestones', { goal_id: goal.id, title: m.text, sort_order: order++ })
      await link(self, { type: 'goal', id: goal.id })
    }
    if (d.summary.on && d.summary.text.trim()) {
      const s = await insert('notes', { title: `Summary: ${note.title || 'note'}`.slice(0, 500), plain_text: d.summary.text, content: textDoc(d.summary.text), universe_id })
      await link(self, { type: 'note', id: s.id })
    }
  })
}

function AiDialog({ request, onClose }: { request: Request; onClose: () => void }) {
  const [draft, setDraft] = useState<Draft | null>(null), [error, setError] = useState(''), [saving, setSaving] = useState(false)
  const universes = useUniverses()
  const start = useCallback(() => {
    let live = true
    setError(''); setDraft(null)
    ask(request).then((d) => { if (live) setDraft(d) }, (e) => { if (live) setError(e instanceof z.ZodError ? 'The assistant gave an answer the app could not read.' : (e as Error).message) })
    return () => { live = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(start, [start])
  const nothing = draft && !draft.universe.on && !draft.summary.text && ![draft.tags, draft.tasks, draft.milestones, draft.goals, draft.connections].some((l) => l.length)

  return (
    <Dialog title={request.action === 'break_down_goal' ? 'Possible milestones' : 'Ideas for this note'} onClose={onClose}>
      {error ? <div role="alert"><p>{error}</p><Button className="mt-4" onClick={start}>Try again</Button></div>
        : !draft ? <Loading label="Reading your text" />
        : nothing ? <p className="text-muted">There was nothing in particular to suggest here.</p> : (
          <>
            <p className="text-muted">Nothing changes until you save. Untick what you do not want, and edit the rest.</p>
            {universes && draft.universe.id && <Group title="Universe"><div className="flex items-center gap-3"><Tick on={draft.universe.on} label="Move to this universe" onChange={(on) => setDraft({ ...draft, universe: { ...draft.universe, on } })} /><UniverseSelect label="Suggested universe" value={draft.universe.id} onChange={(id) => setDraft({ ...draft, universe: { on: true, id } })} /></div></Group>}
            <Lines title="Milestones" value={draft.milestones} onChange={(milestones) => setDraft({ ...draft, milestones })} />
            {draft.goals.map((g, i) => {
              const set = (patch: Partial<typeof g>) => setDraft({ ...draft, goals: draft.goals.map((x, k) => (k === i ? { ...x, ...patch } : x)) })
              return (
                <Group key={i} title="New goal">
                  <EditLine line={g} onChange={(l) => set(l)} />
                  {g.on && <div className="mt-2 ml-9"><textarea aria-label="Goal description" value={g.description} onChange={(e) => set({ description: e.target.value })} rows={2} className="control" /><Lines title="With milestones" value={g.milestones} onChange={(milestones) => set({ milestones })} /></div>}
                </Group>
              )
            })}
            <Lines title="Tasks" value={draft.tasks} onChange={(tasks) => setDraft({ ...draft, tasks })} />
            <Lines title="Tags" value={draft.tags} onChange={(tags) => setDraft({ ...draft, tags })} />
            {draft.connections.length > 0 && <Group title="Connect to">{draft.connections.map((c, i) => <label key={c.id} className="flex min-h-10 items-center gap-3"><Tick on={c.on} label={c.text} onChange={(on) => setDraft({ ...draft, connections: draft.connections.map((x, k) => (k === i ? { ...x, on } : x)) })} />{c.text}</label>)}</Group>}
            {draft.summary.text && <Group title="Save a summary as its own note"><div className="flex items-start gap-3"><Tick on={draft.summary.on} label="Save summary" onChange={(on) => setDraft({ ...draft, summary: { ...draft.summary, on } })} /><textarea aria-label="Summary" rows={3} value={draft.summary.text} onChange={(e) => setDraft({ ...draft, summary: { ...draft.summary, text: e.target.value } })} className="control" /></div></Group>}
            <div className="mt-7 flex justify-end gap-2">
              <Button onClick={onClose}>Discard</Button>
              <Button look="solid" disabled={saving} onClick={async () => { setSaving(true); try { await apply(request, draft); toast('Saved the suggestions you kept.'); onClose() } finally { setSaving(false) } }}>Save selected</Button>
            </div>
          </>
        )}
    </Dialog>
  )
}

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="mt-5"><h3 className="mb-1.5 font-semibold">{title}</h3>{children}</section>
const Tick = ({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) => <input type="checkbox" aria-label={label} checked={on} onChange={(e) => onChange(e.target.checked)} className="size-5 shrink-0 accent-(--ink)" />
const EditLine = ({ line, onChange }: { line: Line; onChange: (l: Line) => void }) => (
  <div className="flex items-center gap-3"><Tick on={line.on} label={`Keep "${line.text}"`} onChange={(on) => onChange({ ...line, on })} /><input aria-label="Suggestion" value={line.text} maxLength={500} onChange={(e) => onChange({ ...line, text: e.target.value })} className={`control ${line.on ? '' : 'opacity-50'}`} /></div>
)
const Lines = ({ title, value, onChange }: { title: string; value: Line[]; onChange: (l: Line[]) => void }) => value.length > 0 && (
  <Group title={title}><div className="grid gap-1.5">{value.map((l, i) => <EditLine key={i} line={l} onChange={(n) => onChange(value.map((x, k) => (k === i ? { on: n.on, text: n.text } : x)))} />)}</div></Group>
)
