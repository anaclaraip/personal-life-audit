import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import type { TableName } from '@/data/schema'
import type { RemoteRow, RemoteStore } from '@/data/remote/types'

export const ALICE = '11111111-1111-4111-8111-111111111111'
export const BOB = '22222222-2222-4222-8222-222222222222'

/** A real Postgres with the parts of Supabase the migrations rely on, then the migrations themselves. */
export async function startPostgres() {
  const pg = new PGlite()
  await pg.exec(`
    create role anon; create role authenticated;
    create schema auth; create schema storage;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    grant usage on schema auth, storage to authenticated;
    grant all on storage.objects to authenticated;
    insert into auth.users values ('${ALICE}'), ('${BOB}');
  `)
  for (const f of readdirSync('supabase/migrations').sort()) await pg.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'))
  return pg
}

export async function as<T>(pg: PGlite, user: string, fn: (q: Pick<PGlite, 'query'>) => Promise<T>): Promise<T> {
  return pg.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user])
    await tx.exec('set local role authenticated')
    return fn(tx as unknown as PGlite)
  }) as Promise<T>
}

/** Talks to Postgres the way PostgREST does: JSON in, JSON out, as the signed-in role. */
export function remoteFor(pg: PGlite, user: string, files = new Map<string, Blob>()): RemoteStore {
  return {
    async upsert(table: TableName, rows) {
      const cols = Object.keys(rows[0]!).concat('user_id')
      const list = cols.map((c) => `"${c}"`).join(',')
      await as(pg, user, (q) => q.query(
        `insert into public.${table} (${list}) select ${list} from json_populate_recordset(null::public.${table}, $1::json)
         on conflict (user_id, id) do update set ${cols.map((c) => `"${c}" = excluded."${c}"`).join(',')}`,
        [JSON.stringify(rows.map((r) => ({ ...r, user_id: user })))],
      ))
    },
    async changes(table, after, limit) {
      const { rows } = await as(pg, user, (q) => q.query<{ j: RemoteRow }>(
        `select row_to_json(t) as j from public.${table} t ${after ? 'where synced_at > $2 or (synced_at = $2 and id > $3)' : ''} order by synced_at, id limit $1`,
        after ? [limit, after.at, after.id] : [limit],
      ))
      return rows.map((r) => r.j)
    },
    async uploadFile(id, blob) { files.set(id, blob) },
    async downloadFile(id) { return files.get(id) ?? null },
    async deleteFiles(ids) { ids.forEach((id) => files.delete(id)) },
  }
}
