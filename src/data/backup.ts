import Dexie from 'dexie'
import { z } from 'zod'
import { db, LifeDatabase } from './db'
import { now, parseRow, transact } from './repo'
import { TABLES, type Row, type TableName } from './schema'

const FORMAT = 'personal-life-universe'

const toBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(blob)
})
function fromBase64(data: string, type: string) {
  const bin = atob(data)
  return new Blob([Uint8Array.from(bin, (c) => c.charCodeAt(0))], { type })
}

/** One readable JSON file with every record and every file stored on this device. */
export async function exportBackup(): Promise<Blob> {
  const tables: Record<string, unknown[]> = {}
  for (const t of TABLES) tables[t] = await db.rows(t).toArray()
  const files = []
  for (const b of await db.blobs.toArray()) files.push({ id: b.id, type: b.blob.type, data: await toBase64(b.blob) })
  return new Blob([JSON.stringify({ format: FORMAT, version: 1, exported_at: now(), tables, files })], { type: 'application/json' })
}

const backupSchema = z.object({
  format: z.literal(FORMAT),
  version: z.literal(1),
  tables: z.record(z.string(), z.array(z.unknown())),
  files: z.array(z.object({ id: z.guid(), type: z.string(), data: z.string() })).default([]),
})

/** Merges a backup in. For records that exist in both, the most recently edited version is kept. */
export async function importBackup(file: Blob): Promise<number> {
  let parsed
  try { parsed = backupSchema.parse(JSON.parse(await file.text())) } catch { throw new Error('This file is not a Personal Life Universe backup.') }
  const rows = {} as Record<TableName, Row<TableName>[]>
  // Everything is checked before anything is written, so a damaged file changes nothing.
  try { for (const t of TABLES) rows[t] = (parsed.tables[t] ?? []).map((r) => parseRow(t, r)) } catch { throw new Error('This backup is damaged, so nothing was imported.') }
  return merge(rows, parsed.files.map((f) => ({ id: f.id, blob: fromBase64(f.data, f.type) })))
}

/** Copies what was made on this device before signing in into the signed-in account. */
export async function importFromDatabase(name: string): Promise<number> {
  const source = new LifeDatabase(name)
  try {
    const rows = {} as Record<TableName, Row<TableName>[]>
    for (const t of TABLES) rows[t] = await source.rows(t).toArray()
    return await merge(rows, await source.blobs.toArray())
  } finally { source.close() }
}

async function merge(rows: Record<TableName, Row<TableName>[]>, files: { id: string; blob: Blob }[]) {
  let count = 0
  await transact(async () => { // announces the change, so an import syncs straight away
    for (const t of TABLES) {
      for (const row of rows[t]) {
        const mine = await db.rows(t).get(row.id)
        if (mine && mine.updated_at >= row.updated_at) continue
        await db.rows(t).put(row as never)
        await db.dirty.put({ key: `${t}:${row.id}`, table: t, id: row.id })
        count++
      }
    }
    for (const f of files) if (!(await db.blobs.get(f.id))) await db.blobs.put({ id: f.id, blob: f.blob, uploaded: 0 })
  })
  return count
}

export async function databaseHasContent(name: string): Promise<boolean> {
  if (!(await Dexie.exists(name))) return false
  const d = new LifeDatabase(name)
  try { return (await d.rows('universes').count() + (await d.rows('notes').count())) > 0 } finally { d.close() }
}
