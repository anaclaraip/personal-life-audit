import { db } from '@/data/db'
import { insert, link, remove, transact, update } from '@/data/repo'
import { ENTITY_TABLE, type EntityType, type Goal, type Milestone, type Note, type Project, type Row, type TableName, type Task } from '@/data/schema'
import { today } from '@/lib/dates'
import { nextOccurrence } from '@/lib/recurrence'

/** Marks a task done or not done. A finished repeating task leaves the next one in its place. */
export async function setTaskDone(task: Task, done: boolean) {
  await transact(async () => {
    await update('tasks', task.id, { completed_at: done ? new Date().toISOString() : null })
    if (!task.recurrence || !task.due_date) return
    const followers = (await db.rows('tasks').toArray()).filter((t) => t.previous_task_id === task.id && !t.deleted_at)
    if (!done) {
      for (const f of followers) if (!f.completed_at) await remove('tasks', f.id)
      return
    }
    if (followers.length) return
    // Skips dates that have already gone by, so returning after a break never means a backlog.
    const now = today()
    const due = nextOccurrence(task.due_date, task.recurrence, task.due_date > now ? task.due_date : now)
    if (!due) return
    const { id, created_at, updated_at, completed_at, ...rest } = task
    void id; void created_at; void updated_at; void completed_at
    const next = await insert('tasks', { ...rest, due_date: due, previous_task_id: task.id })
    for (const s of (await db.rows('tasks').where('parent_task_id').equals(task.id).toArray()).filter((t) => !t.deleted_at))
      await insert('tasks', { title: s.title, parent_task_id: next.id, universe_id: s.universe_id, sort_order: s.sort_order })
  })
}

export const setStatus = (table: 'goals' | 'projects', id: string, status: Goal['status']) =>
  update(table, id, { status, completed_at: status === 'completed' ? new Date().toISOString() : null })

/** Keeps a finished goal, milestone or project as a moment on the timeline. Returns its id; asking twice returns the same one. */
export async function addToTimeline(type: 'goal' | 'project' | 'milestone', item: Goal | Project | Milestone): Promise<string> {
  const existing = (await db.rows('achievements').toArray()).find((a) => a.source_id === item.id && !a.deleted_at)
  if (existing) return existing.id
  const universe_id = 'universe_id' in item ? item.universe_id : ((await db.rows('goals').get(item.goal_id))?.universe_id ?? null)
  const date = item.completed_at ? new Date(item.completed_at) : new Date()
  const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  return (await insert('achievements', { title: item.title || 'Untitled', description: 'description' in item ? item.description : '', universe_id, date: iso, source_type: type, source_id: item.id })).id
}

/** Makes something new from a note. The note stays exactly as it was, linked to the result. */
export async function convertNote(note: Note, to: 'task' | 'goal' | 'project'): Promise<string> {
  const lines = note.plain_text.trim().split('\n')
  const title = (note.title || lines[0] || 'Untitled').slice(0, 500)
  const description = note.title ? note.plain_text : lines.slice(1).join('\n').trim()
  const common = { title, description, universe_id: note.universe_id, dimension: note.dimension, sort_order: Date.now() }
  return transact(async () => {
    const row = to === 'task' ? await insert('tasks', common) : to === 'goal' ? await insert('goals', common) : await insert('projects', common)
    await link({ type: 'note', id: note.id }, { type: to, id: row.id })
    return row.id
  })
}

/** Moves something to another universe, taking its own sub-items along. */
export async function moveToUniverse(table: Extract<TableName, 'goals' | 'projects' | 'tasks' | 'notes' | 'events' | 'metrics' | 'achievements' | 'journal_entries'>, id: string, universe_id: string | null) {
  await transact(async () => {
    await update(table, id, { universe_id, ...(table === 'tasks' || table === 'notes' ? { section_id: null } : {}) } as never)
    if (table === 'projects' || table === 'tasks') {
      const key = table === 'projects' ? 'project_id' : 'parent_task_id'
      for (const t of await db.rows('tasks').where(key).equals(id).toArray()) if (!t.deleted_at) await update('tasks', t.id, { universe_id, section_id: null })
    }
  })
}

/** Rich-text document from plain text. */
export const textDoc = (text: string) => ({
  type: 'doc',
  content: text.split('\n').map((line) => ({ type: 'paragraph', ...(line ? { content: [{ type: 'text', text: line }] } : {}) })),
})
export const checklistDoc = (lines: string[]) => ({
  type: 'doc',
  content: [{ type: 'taskList', content: lines.map((l) => ({ type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', ...(l ? { content: [{ type: 'text', text: l }] } : {}) }] })) }],
})

/** Drops a note or journal entry that was opened but never written in. */
export async function discardIfEmpty(type: EntityType, id: string) {
  if (type !== 'note' && type !== 'journal') return
  // Give the closing editor a moment to save what was just typed.
  await new Promise((r) => setTimeout(r, 300))
  const row = (await db.rows(ENTITY_TABLE[type]).get(id)) as Row<'notes'> | Row<'journal_entries'> | undefined
  if (!row || row.deleted_at) return
  const written = 'plain_text' in row ? row.title || row.plain_text.trim() || row.url || row.kind === 'checklist' && row.content : row.title || row.body.trim() || row.answers.some((a) => a.answer.trim())
  const files = await db.rows('attachments').where('entity_id').equals(id).filter((a) => !a.deleted_at).count()
  if (!written && !files) await remove(ENTITY_TABLE[type], id)
}

