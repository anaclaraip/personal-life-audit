import { CalendarHeart, ImagePlus, Sparkles, Trash2, X } from 'lucide-react'
import { byOrder, useRows } from '@/data/hooks'
import { attachFile } from '@/data/files'
import { insert, update } from '@/data/repo'
import { STATUSES, type Goal, type Milestone } from '@/data/schema'
import { formatRelative } from '@/lib/dates'
import { goalProgress } from '@/lib/progress'
import { Chip, cx, IconButton, ProgressBar, Segmented } from '@/ui/basics'
import { AutoInput, AutoTextarea, DateInput, Field, NumberInput, QuickAdd, Select, TitleInput } from '@/ui/fields'
import { removeWithUndo, toast } from '@/ui/toast'
import { addToTimeline, setStatus } from '../actions'
import { AiButton } from '../ai/AiDialog'
import { Attachments, Block, Connections, FileButton, goalValues, Placement, SheetFooter, STATUS_NAMES, StoredImage, Tags, TaskList } from '../parts'
import { useSheet } from '../sheet'

export function GoalSheet({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const { open } = useSheet()
  const projects = useRows('projects')?.filter((p) => p.goal_id === goal.id) ?? []
  const tasks = useRows('tasks')?.filter((t) => t.goal_id === goal.id && !t.parent_task_id) ?? []
  const save = (patch: Partial<Goal>) => void update('goals', goal.id, patch)
  const p = goalProgress(goal)

  return (
    <>
      {goal.image_attachment_id && (
        <div className="relative mb-5">
          <StoredImage id={goal.image_attachment_id} alt="" className="h-52 w-full rounded-card object-cover" />
          <IconButton label="Remove picture" icon={X} className="absolute right-2 top-2 bg-surface" onClick={() => save({ image_attachment_id: null })} />
        </div>
      )}
      <TitleInput value={goal.title} onSave={(title) => save({ title })} placeholder="What would you like to reach?" />

      <div className="card mt-4 p-5">
        <div className="flex items-baseline justify-between gap-3"><span className="text-4xl font-semibold">{Math.round(p)}%</span><span className="text-muted">{goalValues(goal)}</span></div>
        <div className="mt-3"><ProgressBar value={p} label="Progress" /></div>
        <div className="mt-5">
          <Segmented label="How to measure progress" value={goal.progress_mode} onChange={(progress_mode) => save({ progress_mode })} options={[{ value: 'manual', label: 'By feel' }, { value: 'measurable', label: 'By numbers' }]} />
        </div>
        {goal.progress_mode === 'manual' ? (
          <label className="mt-4 block text-sm">
            <span className="sr-only">Progress in percent</span>
            <input type="range" min={0} max={100} step={1} value={goal.progress} onChange={(e) => save({ progress: Number(e.target.value) })} className="h-11 w-full accent-(--u-strong)" />
          </label>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Now">{(id) => <NumberInput id={id} value={goal.current_value} onSave={(v) => save({ current_value: v ?? 0 })} />}</Field>
            <Field label="Target">{(id) => <NumberInput id={id} allowEmpty value={goal.target_value} onSave={(v) => save({ target_value: v })} />}</Field>
            <Field label="Started at">{(id) => <NumberInput id={id} value={goal.start_value} onSave={(v) => save({ start_value: v ?? 0 })} />}</Field>
            <Field label="Unit">{(id) => <AutoInput id={id} maxLength={20} placeholder="€, books" value={goal.unit} onSave={(unit) => save({ unit })} />}</Field>
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Status">
        {STATUSES.map((s) => <Chip key={s} active={goal.status === s} onClick={() => {
          void setStatus('goals', goal.id, s)
          if (s === 'completed') toast('Lovely. Keep this moment on your timeline?', { label: 'Add it', run: async () => open('achievement', await addToTimeline('goal', { ...goal, completed_at: new Date().toISOString() })) })
        }}>{STATUS_NAMES[s]}</Chip>)}
      </div>

      <Block title="Description"><AutoTextarea label="Description" value={goal.description} onSave={(description) => save({ description })} placeholder="Why it matters, what it would look like…" /></Block>

      <Milestones goal={goal} />

      <Block title="Steps">
        {tasks.length > 0 && <TaskList tasks={tasks} />}
        <QuickAdd placeholder="Add a small step" onAdd={(title) => insert('tasks', { title, goal_id: goal.id, universe_id: goal.universe_id, sort_order: Date.now() })} />
      </Block>

      <Block title="Projects">
        <ul className="mb-2 grid gap-1">{projects.map((x) => <li key={x.id}><button type="button" className="min-h-11 w-full rounded-xl bg-surface px-3 text-left hover:underline" onClick={() => open('project', x.id)}>{x.title || 'Untitled'}</button></li>)}</ul>
        <QuickAdd placeholder="Add a project towards this" onAdd={(title) => insert('projects', { title, goal_id: goal.id, universe_id: goal.universe_id, sort_order: Date.now() })} />
      </Block>

      <Block title="Details">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Started">{(id) => <DateInput id={id} value={goal.start_date} onSave={(start_date) => save({ start_date })} />}</Field>
          <Field label="Around when? (optional)">{(id) => <DateInput id={id} value={goal.target_date} onSave={(target_date) => save({ target_date })} />}</Field>
          <Field label="Kind of goal" className="sm:col-span-2">{(id) => (
            <Select id={id} value={goal.role ?? ''} onChange={(e) => save({ role: (e.target.value || null) as Goal['role'], ...(e.target.value ? { progress_mode: 'measurable' } : {}) })}>
              <option value="">General</option><option value="savings">Savings</option><option value="emergency_fund">Emergency fund</option>
            </Select>
          )}</Field>
        </div>
        <div className="mt-4"><Placement table="goals" row={goal} onDimension={(dimension) => save({ dimension })} /></div>
        <div className="mt-4"><Tags entity={{ type: 'goal', id: goal.id }} /></div>
      </Block>

      <Connections entity={{ type: 'goal', id: goal.id }} />
      <Attachments entity={{ type: 'goal', id: goal.id }} />
      {!goal.image_attachment_id && (
        <div className="mt-3 flex items-center gap-2 text-sm text-muted"><ImagePlus size={16} aria-hidden />
          <FileButton accept="image/*" multiple={false} onFiles={async ([f]) => { try { const a = await attachFile(f!, { type: 'goal', id: goal.id }); save({ image_attachment_id: a.id }) } catch (e) { toast((e as Error).message) } }}>Choose a picture for this goal</FileButton>
        </div>
      )}
      <SheetFooter entity={{ type: 'goal', id: goal.id }} what="Goal" row={goal} onClose={onClose} />
    </>
  )
}

function Milestones({ goal }: { goal: Goal }) {
  const { open } = useSheet()
  const list = (useRows('milestones') ?? []).filter((m) => m.goal_id === goal.id).sort(byOrder)
  const toggle = async (m: Milestone) => {
    const completed_at = m.completed_at ? null : new Date().toISOString()
    await update('milestones', m.id, { completed_at })
    if (completed_at) toast('Milestone reached.', { label: 'Add to timeline', run: async () => open('achievement', await addToTimeline('milestone', { ...m, completed_at })) })
  }
  return (
    <Block title="Milestones" action={<AiButton small icon={Sparkles} request={{ action: 'break_down_goal', goal }}>Suggest</AiButton>}>
      <ul className="mb-2 grid gap-1">
        {list.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-1 rounded-xl bg-surface py-1 pl-1 pr-1">
            <button type="button" role="checkbox" aria-checked={!!m.completed_at} aria-label={m.title || 'Milestone'} onClick={() => void toggle(m)} className="grid size-10 place-items-center">
              <span className={cx('size-4 rotate-45 rounded-[4px] border-2 transition', m.completed_at ? 'border-u-strong bg-u-strong' : 'border-muted')} />
            </button>
            <AutoInput label="Milestone" value={m.title} onSave={(title) => update('milestones', m.id, { title })} className={cx('quiet flex-1 basis-32 px-2 py-1.5', m.completed_at && 'text-muted')} />
            <span className="flex items-center">
              {m.completed_at
                ? <IconButton label="Add to timeline" icon={CalendarHeart} onClick={async () => open('achievement', await addToTimeline('milestone', m))} />
                : <label className="relative flex min-h-10 items-center rounded-lg px-2 text-sm text-muted focus-within:outline-2 hover:bg-sunken">{m.due_date ? formatRelative(m.due_date) : 'Date'}
                    <input type="date" aria-label={`Date for ${m.title}`} value={m.due_date ?? ''} onClick={(e) => e.currentTarget.showPicker?.()} onChange={(e) => { if (!e.target.value || e.target.value >= '1900') void update('milestones', m.id, { due_date: e.target.value || null }) }} className="absolute inset-0 cursor-pointer opacity-0" /></label>}
              <IconButton label="Delete milestone" icon={Trash2} size={16} onClick={() => void removeWithUndo('milestones', m.id, 'Milestone')} />
            </span>
          </li>
        ))}
      </ul>
      <QuickAdd placeholder="Add a milestone" onAdd={(title) => insert('milestones', { goal_id: goal.id, title, sort_order: Date.now() })} />
    </Block>
  )
}
