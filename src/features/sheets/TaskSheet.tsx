import { Trash2 } from 'lucide-react'
import { usePreferences, useRows, useSubtasks } from '@/data/hooks'
import { insert, update } from '@/data/repo'
import type { Task } from '@/data/schema'
import { today } from '@/lib/dates'
import { cx, IconButton } from '@/ui/basics'
import { AutoInput, AutoTextarea, DateInput, Field, QuickAdd, RecurrenceInput, Select, TitleInput } from '@/ui/fields'
import { removeWithUndo } from '@/ui/toast'
import { Attachments, Block, Connections, Placement, SheetFooter, Tags, TaskCheck } from '../parts'
import { TimerButton } from '../timer'

export function TaskSheet({ task, onClose }: { task: Task; onClose: () => void }) {
  const subs = useSubtasks(task.id) ?? []
  const projects = useRows('projects') ?? [], goals = useRows('goals') ?? []
  const { features } = usePreferences()
  const save = (patch: Partial<Task>) => void update('tasks', task.id, patch)
  const entity = { type: 'task', id: task.id } as const
  return (
    <>
      <div className="flex items-start gap-1">
        <TaskCheck task={task} />
        <div className="min-w-0 flex-1"><TitleInput value={task.title} onSave={(title) => save({ title })} placeholder="What is it?" /></div>
      </div>
      <div className="mt-4"><AutoTextarea label="Details" value={task.description} onSave={(description) => save({ description })} placeholder="Any details" /></div>
      <Block title="Steps">
        <ul className="-mx-2 mb-1">
          {subs.map((s) => (
            <li key={s.id} className="flex items-center">
              <TaskCheck task={s} />
              <AutoInput label="Step" value={s.title} onSave={(title) => update('tasks', s.id, { title })} className={cx('quiet px-2 py-1.5', s.completed_at && 'text-muted line-through')} />
              <IconButton label="Delete step" icon={Trash2} size={16} onClick={() => void removeWithUndo('tasks', s.id, 'Step')} />
            </li>
          ))}
        </ul>
        <QuickAdd placeholder="Add a step" onAdd={(title) => insert('tasks', { title, parent_task_id: task.id, universe_id: task.universe_id, sort_order: Date.now() })} />
      </Block>
      <Block title="When">
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date (optional)">{(id) => <DateInput id={id} value={task.due_date} onSave={(due_date) => save({ due_date, ...(due_date ? {} : { recurrence: null }) })} />}</Field>
            <Field label="Priority">{(id) => (
              <Select id={id} value={task.priority} onChange={(e) => save({ priority: e.target.value as Task['priority'] })}>
                <option value="none">None</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
              </Select>
            )}</Field>
          </div>
          <RecurrenceInput value={task.recurrence} onChange={(recurrence) => save({ recurrence, ...(recurrence && !task.due_date ? { due_date: today() } : {}) })} />
        </div>
      </Block>
      <Block title="Belongs to">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Project">{(id) => <Select id={id} value={task.project_id ?? ''} onChange={(e) => { const p = projects.find((x) => x.id === e.target.value); save({ project_id: p?.id ?? null, ...(p?.universe_id ? { universe_id: p.universe_id, section_id: null } : {}) }) }}><option value="">None</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.title || 'Untitled'}</option>)}</Select>}</Field>
          <Field label="Goal">{(id) => <Select id={id} value={task.goal_id ?? ''} onChange={(e) => save({ goal_id: e.target.value || null })}><option value="">None</option>{goals.map((g) => <option key={g.id} value={g.id}>{g.title || 'Untitled'}</option>)}</Select>}</Field>
        </div>
        <div className="mt-4"><Placement table="tasks" row={task} onDimension={(dimension) => save({ dimension })} /></div>
        <div className="mt-4"><Tags entity={entity} /></div>
      </Block>
      {features.time_tracking && <div className="mt-6"><TimerButton universe_id={task.universe_id} project_id={task.project_id} task_id={task.id} /></div>}
      <Connections entity={entity} />
      <Attachments entity={entity} />
      <SheetFooter entity={entity} what="Task" row={task} onClose={onClose} />
    </>
  )
}
