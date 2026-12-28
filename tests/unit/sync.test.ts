import { afterEach, beforeAll, beforeEach, expect, test } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { db, LifeDatabase, replaceDatabase } from '@/data/db'
import { addTag, insert, insertMany, link, listTrash, purgeBatch, remove, restoreBatch, savePreferences, update } from '@/data/repo'
import { syncOnce } from '@/data/remote/sync'
import { TABLES } from '@/data/schema'
import type { RemoteStore } from '@/data/remote/types'
import { ALICE, BOB, remoteFor, startPostgres } from './postgres'

let pg: PGlite
let files: Map<string, Blob>
let remote: RemoteStore
let laptop: LifeDatabase, phone: LifeDatabase
beforeAll(async () => { pg = await startPostgres() })
beforeEach(() => {
  files = new Map()
  remote = remoteFor(pg, ALICE, files)
  laptop = new LifeDatabase(crypto.randomUUID())
  phone = new LifeDatabase(crypto.randomUUID())
  replaceDatabase(laptop)
})
afterEach(async () => { await pg.exec('truncate auth.users cascade'); await pg.exec(`insert into auth.users values ('${ALICE}'), ('${BOB}')`) })

const on = (d: LifeDatabase) => replaceDatabase(d)

/** One of everything, using the same calls the app makes. */
async function fillEverything() {
  await savePreferences({ currency: 'BRL', onboarded_at: new Date().toISOString() })
  const u = await insert('universes', { name: 'Finance', color: '#6FC3C9' })
  const s = await insert('sections', { universe_id: u.id, kind: 'notes', title: 'Notes' })
  const g = await insert('goals', { universe_id: u.id, title: 'Save', progress_mode: 'measurable', target_value: 5000, role: 'savings', start_date: '2026-01-31' })
  await insert('milestones', { goal_id: g.id, title: 'Half' })
  const p = await insert('projects', { universe_id: u.id, goal_id: g.id, title: 'Plan' })
  const t = await insert('tasks', { universe_id: u.id, project_id: p.id, title: 'Call bank', recurrence: { freq: 'monthly' }, due_date: '2026-02-01' })
  await insert('tasks', { parent_task_id: t.id, title: 'Find number' })
  const n = await insert('notes', { universe_id: u.id, section_id: s.id, title: 'Ideas', content: { type: 'doc', content: [] }, color: '#F7E3A1' })
  await addTag('#money', { type: 'note', id: n.id })
  await link({ type: 'note', id: n.id }, { type: 'goal', id: g.id })
  const a = await insert('attachments', { entity_type: 'note', entity_id: n.id, name: 'a.txt' })
  await db.blobs.put({ id: a.id, blob: new Blob(['hello']), uploaded: 0 })
  const b = await insert('boards', { universe_id: u.id, title: 'Dream' })
  await insert('board_elements', { board_id: b.id, kind: 'text', text: 'hi', linked_type: 'goal', linked_id: g.id })
  const m = await insert('metrics', { universe_id: u.id, name: 'Balance' })
  await insert('metric_entries', { metric_id: m.id, date: '2026-03-01', value: 12.5 })
  await insert('events', { universe_id: u.id, title: 'Meeting', start_date: '2026-03-01', start_time: '09:30', recurrence: { freq: 'weekly', interval: 2 } })
  await insert('journal_entries', { kind: 'daily', date: '2026-03-01', answers: [{ question: 'Q', answer: 'A' }] })
  await insert('achievements', { universe_id: u.id, title: 'Did it', date: '2026-03-01', source_type: 'goal', source_id: g.id })
  const c = await insert('finance_categories', { name: 'Food' })
  const r = await insert('recurring_payments', { name: 'Music', amount: 9.99, category_id: c.id, recurrence: { freq: 'monthly' }, next_date: '2026-04-01', is_subscription: true })
  await insert('transactions', { amount: 9.99, date: '2026-03-01', category_id: c.id, recurring_payment_id: r.id })
  await insert('budgets', { month: '2026-03-01', category_id: c.id, amount: 200 })
  await insert('time_entries', { universe_id: u.id, project_id: p.id, task_id: t.id, started_at: new Date().toISOString() })
  return { u, g, n, a }
}

test('every kind of record survives the round trip through Postgres to a second device', async () => {
  await fillEverything()
  await syncOnce(remote)
  expect(await laptop.dirty.count()).toBe(0)
  on(phone)
  await syncOnce(remote)
  for (const t of TABLES) {
    const sent = await laptop.rows(t).orderBy('id').toArray()
    expect(sent.length, t).toBeGreaterThan(0)
    expect(await phone.rows(t).orderBy('id').toArray(), t).toEqual(sent)
  }
  expect(files.size).toBe(1)
})

test('the most recent edit wins whichever device syncs first', async () => {
  const { id } = await insert('notes', { title: 'draft' })
  await syncOnce(remote)
  on(phone); await syncOnce(remote)
  await update('notes', id, { title: 'phone, earlier' })
  on(laptop); await update('notes', id, { title: 'laptop, later' })
  await syncOnce(remote)
  on(phone); await syncOnce(remote)
  expect((await phone.rows('notes').get(id))!.title).toBe('laptop, later')
  on(laptop); await syncOnce(remote)
  expect((await laptop.rows('notes').get(id))!.title).toBe('laptop, later')
})

test('an edit made while a sync is running is not lost', async () => {
  const { id } = await insert('notes', { title: 'one' })
  await syncOnce({ ...remote, upsert: async (t, rows) => { await remote.upsert(t, rows); if (t === 'notes') await update('notes', id, { title: 'two' }) } })
  expect((await laptop.rows('notes').get(id))!.title).toBe('two')
  expect(await laptop.dirty.count()).toBe(1)
  await syncOnce(remote)
  on(phone); await syncOnce(remote)
  expect((await phone.rows('notes').get(id))!.title).toBe('two')
})

test('a failed sync keeps every change queued', async () => {
  await insert('notes', { title: 'offline' })
  await expect(syncOnce({ ...remote, upsert: async () => { throw new Error('network') } })).rejects.toThrow('network')
  expect(await laptop.dirty.count()).toBe(1)
  await syncOnce(remote)
  expect(await laptop.dirty.count()).toBe(0)
})

test('large histories arrive complete across pages', async () => {
  const m = await insert('metrics', { name: 'Steps' })
  await insertMany('metric_entries', Array.from({ length: 1203 }, (_, i) => ({ metric_id: m.id, date: '2026-01-01', value: i })))
  await syncOnce(remote)
  on(phone); await syncOnce(remote)
  expect(await phone.rows('metric_entries').count()).toBe(1203)
})

test('deleting a universe can keep its contents, and undo restores everything', async () => {
  const { u, n, g } = await fillEverything()
  const kept = await remove('universes', u.id)
  expect((await db.rows('notes').get(n.id))!).toMatchObject({ universe_id: null, section_id: null, deleted_at: null })
  await restoreBatch(kept)
  expect((await db.rows('universes').get(u.id))!.deleted_at).toBeNull()

  await update('goals', g.id, { universe_id: u.id })
  const all = await remove('universes', u.id, { withContents: true })
  expect((await db.rows('goals').get(g.id))!.deleted_at).toBe(all)
  expect((await db.rows('milestones').toArray())[0]!.deleted_at).toBe(all)
  expect(await listTrash()).toMatchObject([{ label: 'Finance', table: 'universes' }])
  await restoreBatch(all)
  expect(await listTrash()).toEqual([])
})

test('emptying the trash blanks contents everywhere, including files', async () => {
  const { u, a } = await fillEverything()
  await insert('taggings', { tag_id: (await db.rows('tags').toArray())[0]!.id, entity_type: 'goal', entity_id: u.id })
  await syncOnce(remote)
  const batches = [await remove('universes', u.id, { withContents: true })]
  for (const t of ['notes', 'tags', 'finance_categories', 'recurring_payments', 'transactions', 'budgets', 'journal_entries', 'time_entries', 'tasks'] as const)
    for (const r of await db.rows(t).toArray()) if (!r.deleted_at) batches.push(await remove(t, r.id))
  for (const b of batches) await purgeBatch(b)
  await syncOnce(remote)
  expect(files.size).toBe(0)
  expect(await db.blobs.get(a.id)).toBeUndefined()
  on(phone); await syncOnce(remote)
  expect(JSON.stringify(await phone.rows('notes').toArray())).not.toContain('Ideas')
  expect(JSON.stringify(await phone.rows('goals').toArray())).not.toContain('Save')
  expect((await phone.rows('transactions').toArray())[0]!.amount).toBe(0)
  expect(await listTrash()).toEqual([])
})
