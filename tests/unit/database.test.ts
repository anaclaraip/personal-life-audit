import { beforeAll, expect, test } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { schemas, TABLES } from '@/data/schema'
import { ALICE, as, BOB, startPostgres } from './postgres'

let pg: PGlite
beforeAll(async () => { pg = await startPostgres() })

test('app schemas and Postgres tables have exactly the same columns', async () => {
  const { rows } = await pg.query<{ table_name: string; column_name: string }>(`select table_name, column_name from information_schema.columns where table_schema = 'public'`)
  for (const t of TABLES) {
    const sql = rows.filter((r) => r.table_name === t).map((r) => r.column_name).filter((c) => c !== 'user_id' && c !== 'synced_at').sort()
    expect(sql, t).toEqual(Object.keys(schemas[t].shape).sort())
  }
  expect([...TABLES].sort()).toEqual(Object.keys(schemas).sort())
})

test('row-level security is on for every table', async () => {
  const { rows } = await pg.query<{ relname: string }>(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`)
  expect(rows).toEqual([])
})

test('people cannot read, change, impersonate or point at each other’s rows', async () => {
  const id = crypto.randomUUID()
  await as(pg, ALICE, (q) => q.query(`insert into universes (id, name, color) values ($1, 'Private', '#112233')`, [id]))
  await as(pg, BOB, async (q) => {
    expect((await q.query('select * from universes')).rows).toEqual([])
    expect((await q.query(`update universes set name = 'x' where id = $1`, [id])).affectedRows).toBe(0)
    expect((await q.query('delete from universes where id = $1', [id])).affectedRows).toBe(0)
  })
  await expect(as(pg, BOB, (q) => q.query(`insert into universes (user_id, id, name, color) values ($1, $2, 'x', '#112233')`, [ALICE, crypto.randomUUID()]))).rejects.toThrow(/row-level security/)
  await expect(as(pg, BOB, (q) => q.query(`insert into goals (id, universe_id, title) values ($1, $2, 'x')`, [crypto.randomUUID(), id]))).rejects.toThrow(/foreign key/)
})

test('files are confined to their owner’s folder', async () => {
  await as(pg, ALICE, (q) => q.query(`insert into storage.objects (bucket_id, name) values ('attachments', $1)`, [`${ALICE}/a`]))
  await expect(as(pg, BOB, (q) => q.query(`insert into storage.objects (bucket_id, name) values ('attachments', $1)`, [`${ALICE}/b`]))).rejects.toThrow(/row-level security/)
  expect((await as(pg, BOB, (q) => q.query('select * from storage.objects'))).rows).toEqual([])
})

test('an older edit arriving late does not overwrite a newer one', async () => {
  const id = crypto.randomUUID()
  const save = (name: string, at: string) => as(pg, ALICE, (q) => q.query(
    `insert into universes (id, name, color, updated_at) values ($1, $2, '#112233', $3) on conflict (user_id, id) do update set name = excluded.name, updated_at = excluded.updated_at`, [id, name, at]))
  await save('new', '2026-02-01T00:00:00Z')
  await save('stale', '2026-01-01T00:00:00Z')
  expect((await as(pg, ALICE, (q) => q.query('select name from universes where id = $1', [id]))).rows).toEqual([{ name: 'new' }])
})
