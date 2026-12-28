import { useRows } from '@/data/hooks'
import { insert, update } from '@/data/repo'
import { STATUSES, type Project } from '@/data/schema'
import { formatDuration } from '@/lib/dates'
import { Chip } from '@/ui/basics'
import { AutoTextarea, DateInput, Field, QuickAdd, Select, TitleInput } from '@/ui/fields'
import { toast } from '@/ui/toast'
import { addToTimeline, setStatus } from '../actions'
import { Attachments, Block, Connections, Placement, SheetFooter, STATUS_NAMES, Tags, TaskList } from '../parts'
import { useSheet } from '../sheet'

export function ProjectSheet({ project, onClose }: { project: Project; onClose: () => void }) {
  const { open } = useSheet()
  const goals = useRows('goals') ?? []
  const tasks = useRows('tasks')?.filter((t) => t.project_id === project.id && !t.parent_task_id) ?? []
  const time = (useRows('time_entries') ?? []).filter((t) => t.project_id === project.id && t.ended_at).reduce((s, t) => s + Date.parse(t.ended_at!) - Date.parse(t.started_at), 0)
  const save = (patch: Partial<Project>) => void update('projects', project.id, patch)
  const entity = { type: 'project', id: project.id } as const
  return (
    <>
      <TitleInput value={project.title} onSave={(title) => save({ title })} placeholder="Name this project" />
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Status">
        {STATUSES.map((s) => <Chip key={s} active={project.status === s} onClick={() => {
          void setStatus('projects', project.id, s)
          if (s === 'completed') toast('Finished. Keep this on your timeline?', { label: 'Add it', run: async () => open('achievement', await addToTimeline('project', { ...project, completed_at: new Date().toISOString() })) })
        }}>{s === 'completed' ? 'Finished' : STATUS_NAMES[s]}</Chip>)}
      </div>
      <Block title="About"><AutoTextarea label="About this project" value={project.description} onSave={(description) => save({ description })} placeholder="What you are making, and anything worth remembering about it" minRows={3} /></Block>
      <Block title="Tasks">
        {tasks.length > 0 && <TaskList tasks={tasks} />}
        <QuickAdd placeholder="Add a task" onAdd={(title) => insert('tasks', { title, project_id: project.id, universe_id: project.universe_id, sort_order: Date.now() })} />
      </Block>
      {time > 0 && <Block title="Time recorded"><p className="text-2xl font-semibold">{formatDuration(time)}</p></Block>}
      <Block title="Details">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Started">{(id) => <DateInput id={id} value={project.start_date} onSave={(start_date) => save({ start_date })} />}</Field>
          <Field label="Around when? (optional)">{(id) => <DateInput id={id} value={project.target_date} onSave={(target_date) => save({ target_date })} />}</Field>
          <Field label="Towards a goal" className="sm:col-span-2">{(id) => (
            <Select id={id} value={project.goal_id ?? ''} onChange={(e) => save({ goal_id: e.target.value || null })}>
              <option value="">None</option>{goals.map((g) => <option key={g.id} value={g.id}>{g.title || 'Untitled'}</option>)}
            </Select>
          )}</Field>
        </div>
        <div className="mt-4"><Placement table="projects" row={project} onDimension={(dimension) => save({ dimension })} /></div>
        <div className="mt-4"><Tags entity={entity} /></div>
      </Block>
      <Connections entity={entity} />
      <Attachments entity={entity} />
      <SheetFooter entity={entity} what="Project" row={project} onClose={onClose} />
    </>
  )
}
