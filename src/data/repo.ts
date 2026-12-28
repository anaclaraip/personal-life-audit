import type { ZodType } from 'zod'
import { db } from './db'
import { PREFERENCES_ID, schemas, TABLES, type EntityType, type NewRow, type Preferences, type Row, type TableName } from './schema'

/** Every write in the app goes through this file: validated, stamped, and queued for sync in one transaction. */

let last = 0
/** Strictly increasing within a session, so two quick edits never tie. */
export function now(): string {
  last = Math.max(Date.now(), last + 1)
  return new Date(last).toISOString()
}

const listeners = new Set<() => void>()
/** Called after any local write; the sync engine uses it to schedule a push. */
export function onLocalChange(fn: () => void) {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
const announce = () => listeners.forEach((fn) => fn())

export function parseRow<T extends TableName>(table: T, value: unknown): Row<T> {
  return (schemas[table] as unknown as ZodType<Row<T>>).parse(value)
}

async function write<T extends TableName>(table: T, rows: Row<T>[]) {
  if (!rows.length) return
  await db.rows(table).bulkPut(rows)
  await db.dirty.bulkPut(rows.map((r) => ({ key: `${table}:${r.id}`, table, id: r.id })))
}

/** Runs several repo calls atomically. */
export async function transact<R>(fn: () => Promise<R>): Promise<R> {
  const result = await db.transaction('rw', db.tables, fn)
  announce()
  return result
}

export async function insertMany<T extends TableName>(table: T, values: NewRow<T>[]): Promise<Row<T>[]> {
  const rows = values.map((v) => {
    const at = now()
    return parseRow(table, { ...v, id: v.id ?? crypto.randomUUID(), created_at: at, updated_at: at })
  })
  await db.transaction('rw', [db.rows(table), db.dirty], () => write(table, rows))
  announce()
  return rows
}

export async function insert<T extends TableName>(table: T, value: NewRow<T>): Promise<Row<T>> {
  return (await insertMany(table, [value]))[0]!
}

export async function update<T extends TableName>(table: T, id: string, patch: Partial<Row<T>>): Promise<void> {
  await db.transaction('rw', [db.rows(table), db.dirty], async () => {
    const current = await db.rows(table).get(id)
    if (!current) return
    await write(table, [parseRow(table, { ...current, ...patch, id, updated_at: now() })])
  })
  announce()
}

export const archive = (table: TableName, id: string) => update(table, id, { archived_at: now() } as never)
export const unarchive = (table: TableName, id: string) => update(table, id, { archived_at: null } as never)

export async function savePreferences(patch: Partial<Preferences>) {
  await db.transaction('rw', [db.rows('preferences'), db.dirty], async () => {
    const at = now()
    const current = (await db.rows('preferences').get(PREFERENCES_ID)) ?? { id: PREFERENCES_ID, created_at: at }
    await write('preferences', [parseRow('preferences', { ...current, ...patch, updated_at: at })])
  })
  announce()
}

/* ---------- Deleting, undoing, emptying ---------- */

type Ref = { table: TableName; id: string }

const TYPE_OF: Partial<Record<TableName, EntityType>> = {
  goals: 'goal', projects: 'project', tasks: 'task', notes: 'note', milestones: 'milestone', achievements: 'achievement',
  universes: 'universe', events: 'event', board_elements: 'board_element', sections: 'section', journal_entries: 'journal',
}

/** Rows that make no sense without their parent, and so are deleted with it. */
const OWNED: Partial<Record<TableName, [child: TableName, key: string][]>> = {
  universes: [['sections', 'universe_id'], ['boards', 'universe_id']],
  goals: [['milestones', 'goal_id']],
  tasks: [['tasks', 'parent_task_id']],
  boards: [['board_elements', 'board_id']],
  metrics: [['metric_entries', 'metric_id']],
  tags: [['taggings', 'tag_id']],
}

/** Content that lives in a universe but can also stand alone in the Inbox. */
export const UNIVERSE_CONTENT = ['goals', 'projects', 'tasks', 'notes', 'metrics', 'events', 'journal_entries', 'achievements', 'time_entries'] as const

/** Plain references that should be cleared when their target goes, rather than dangling. */
const LOOSE: Partial<Record<TableName, [child: TableName, key: string][]>> = {
  sections: [['tasks', 'section_id'], ['notes', 'section_id']],
}

async function children(table: TableName, key: string, id: string) {
  const all = (await db.rows(table).toArray()) as unknown as Record<string, unknown>[]
  return all.filter((r) => r[key] === id && !r.deleted_at).map((r) => ({ table, id: r.id as string }))
}

async function collect(root: Ref, withContents: boolean, found: Map<string, Ref>) {
  const key = `${root.table}:${root.id}`
  if (found.has(key)) return
  found.set(key, root)
  const owned = [...(OWNED[root.table] ?? [])]
  if (root.table === 'universes' && withContents) for (const t of UNIVERSE_CONTENT) owned.push([t, 'universe_id'])
  for (const [table, fk] of owned) for (const child of await children(table, fk, root.id)) await collect(child, withContents, found)

  if (TYPE_OF[root.table]) {
    for (const [table, fk] of [['taggings', 'entity_id'], ['attachments', 'entity_id'], ['links', 'from_id'], ['links', 'to_id']] as const)
      for (const child of await children(table, fk, root.id)) found.set(`${child.table}:${child.id}`, child)
  }
}

/**
 * Moves a row, and whatever belongs to it, to the trash. Returns the batch
 * timestamp to pass to `restoreBatch` for undo.
 */
export async function remove(table: TableName, id: string, options: { withContents?: boolean } = {}): Promise<string> {
  const batch = now()
  await transact(async () => {
    const found = new Map<string, Ref>()
    await collect({ table, id }, options.withContents ?? false, found)
    if (table === 'universes' && !options.withContents) {
      for (const t of UNIVERSE_CONTENT)
        for (const child of await children(t, 'universe_id', id)) await patchRow(child, { universe_id: null })
    }
    for (const ref of found.values()) {
      for (const [t, fk] of LOOSE[ref.table] ?? []) for (const child of await children(t, fk, ref.id)) await patchRow(child, { [fk]: null })
      await patchRow(ref, { deleted_at: batch })
    }
  })
  return batch
}

async function patchRow({ table, id }: Ref, patch: Record<string, unknown>) {
  const current = await db.rows(table).get(id)
  if (current) await write(table, [parseRow(table, { ...current, ...patch, updated_at: now() })])
}

async function batchRows(batch: string): Promise<Ref[]> {
  const out: Ref[] = []
  for (const table of TABLES)
    for (const r of await db.rows(table).where('deleted_at').equals(batch).toArray()) out.push({ table, id: r.id })
  return out
}

export async function restoreBatch(batch: string) {
  await transact(async () => {
    for (const ref of await batchRows(batch)) {
      const row = await db.rows(ref.table).get(ref.id)
      if (row && !row.purged_at) await patchRow(ref, { deleted_at: null })
    }
  })
}

/** Text that must not survive a permanent delete, blanked per table by schema defaults. */
const KEEP = new Set(['id', 'created_at', 'updated_at', 'deleted_at', 'purged_at'])
const REQUIRED_BLANKS: Partial<Record<TableName, Record<string, unknown>>> = {
  universes: { name: '-' },
  sections: { title: '-', kind: 'notes' },
  board_elements: { kind: 'text' },
  recurring_payments: { amount: 0, recurrence: { freq: 'monthly' }, next_date: '1970-01-01' },
  transactions: { amount: 0, date: '1970-01-01' },
  budgets: { amount: 0, month: '1970-01-01' },
  metric_entries: { date: '1970-01-01' },
  events: { start_date: '1970-01-01' },
  journal_entries: { date: '1970-01-01' },
  achievements: { date: '1970-01-01' },
  time_entries: { started_at: '1970-01-01T00:00:00.000Z', ended_at: '1970-01-01T00:00:00.000Z' },
}

export async function purgeBatch(batch: string) {
  await transact(async () => {
    const at = now()
    for (const ref of await batchRows(batch)) {
      const row = (await db.rows(ref.table).get(ref.id)) as Record<string, unknown> | undefined
      if (!row || row.purged_at) continue
      const blank: Record<string, unknown> = { ...REQUIRED_BLANKS[ref.table] }
      // Identifiers and required references stay so the tombstone still satisfies the server's constraints.
      for (const [k, v] of Object.entries(row)) if (KEEP.has(k) || k.endsWith('_type') || (k.endsWith('_id') && v !== null)) blank[k] = v
      await write(ref.table, [parseRow(ref.table, { ...blank, updated_at: now(), purged_at: at })])
      if (ref.table === 'attachments') await db.blobs.delete(ref.id)
    }
  })
}

export interface TrashItem { batch: string; label: string; table: TableName; count: number }

export async function listTrash(): Promise<TrashItem[]> {
  const groups = new Map<string, TrashItem>()
  for (const table of TABLES) {
    for (const row of (await db.rows(table).where('deleted_at').above('').toArray()) as unknown as Record<string, string | null>[]) {
      if (row.purged_at) continue
      const g = groups.get(row.deleted_at!)
      // TABLES lists parents first, so the first row seen in a batch is what the user deleted.
      if (g) g.count++
      else groups.set(row.deleted_at!, { batch: row.deleted_at!, table, count: 1, label: row.title || row.name || row.description || row.text || 'Untitled' })
    }
  }
  return [...groups.values()].sort((a, b) => b.batch.localeCompare(a.batch))
}

/* ---------- Links and tags ---------- */

export async function link(from: { type: EntityType; id: string }, to: { type: EntityType; id: string }) {
  const existing = await db.rows('links').where('from_id').anyOf(from.id, to.id).toArray()
  if (existing.some((l) => !l.deleted_at && ((l.from_id === from.id && l.to_id === to.id) || (l.from_id === to.id && l.to_id === from.id)))) return
  await insert('links', { from_type: from.type, from_id: from.id, to_type: to.type, to_id: to.id })
}

export async function addTag(name: string, entity: { type: EntityType; id: string }) {
  const clean = name.trim().replace(/^#/, '').slice(0, 60)
  if (!clean) return
  await transact(async () => {
    const all = await db.rows('tags').toArray()
    const tag = all.find((t) => !t.deleted_at && t.name.toLowerCase() === clean.toLowerCase()) ?? (await insert('tags', { name: clean }))
    const has = (await db.rows('taggings').where('entity_id').equals(entity.id).toArray()).some((t) => !t.deleted_at && t.tag_id === tag.id)
    if (!has) await insert('taggings', { tag_id: tag.id, entity_type: entity.type, entity_id: entity.id })
  })
}

