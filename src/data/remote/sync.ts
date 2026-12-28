import { db } from '../db'
import { parseRow } from '../repo'
import { schemas, TABLES, type Row, type TableName } from '../schema'
import type { Cursor, RemoteRow, RemoteStore } from './types'

/**
 * Two-way sync between IndexedDB and a RemoteStore.
 *
 * Push: every row in `dirty` is sent as it stands now; it is only cleared if it
 * was not edited again meanwhile. Pull: rows the server stamped after our cursor
 * are applied unless this device holds a newer unsent edit. Both steps are safe
 * to repeat, so an interrupted sync simply resumes.
 */

const PAGE = 500
/** Re-read a little history so rows committed out of order are never skipped. */
const OVERLAP_MS = 10_000

const TIMESTAMPS = new Set(['created_at', 'updated_at', 'archived_at', 'deleted_at', 'purged_at', 'completed_at', 'onboarded_at', 'started_at', 'ended_at'])

function fromRemote<T extends TableName>(table: T, remote: RemoteRow): Row<T> {
  const row: Record<string, unknown> = {}
  for (const k of Object.keys(schemas[table].shape)) {
    const v = remote[k]
    row[k] = v != null && TIMESTAMPS.has(k) ? new Date(v as string).toISOString() : v
  }
  return parseRow(table, row)
}

async function push(remote: RemoteStore) {
  const dirty = await db.dirty.toArray()
  for (const table of TABLES) {
    const ids = dirty.filter((d) => d.table === table).map((d) => d.id)
    for (let i = 0; i < ids.length; i += PAGE) {
      const rows = (await db.rows(table).bulkGet(ids.slice(i, i + PAGE))).filter((r) => r !== undefined)
      if (rows.length) await remote.upsert(table, rows)
      await db.transaction('rw', [db.rows(table), db.dirty], async () => {
        for (const sent of rows) {
          const current = await db.rows(table).get(sent.id)
          if (current?.updated_at === sent.updated_at) await db.dirty.delete(`${table}:${sent.id}`)
        }
      })
    }
  }
}

async function pull(remote: RemoteStore) {
  for (const table of TABLES) {
    const key = `cursor:${table}`
    const saved = (await db.meta.get(key))?.value as Cursor | undefined
    let cursor: Cursor | null = saved ? { at: new Date(Date.parse(saved.at) - OVERLAP_MS).toISOString(), id: '00000000-0000-0000-0000-000000000000' } : null
    for (;;) {
      const page = await remote.changes(table, cursor, PAGE)
      if (!page.length) break
      await db.transaction('rw', [db.rows(table), db.dirty, db.blobs], async () => {
        for (const raw of page) {
          const incoming = fromRemote(table, raw)
          const local = await db.rows(table).get(incoming.id)
          if (local && local.updated_at > incoming.updated_at) continue
          await db.rows(table).put(incoming)
          await db.dirty.delete(`${table}:${incoming.id}`)
          if (table === 'attachments' && incoming.purged_at) await db.blobs.delete(incoming.id)
        }
      })
      const end = page[page.length - 1]!
      cursor = { at: end.synced_at, id: end.id }
      await db.meta.put({ key, value: cursor })
      if (page.length < PAGE) break
    }
  }
}

async function syncFiles(remote: RemoteStore) {
  for (const { id, blob } of await db.blobs.where('uploaded').equals(0).toArray()) {
    await remote.uploadFile(id, blob)
    await db.blobs.update(id, { uploaded: 1 })
  }
  const removed = new Set(((await db.meta.get('files-removed'))?.value as string[] | undefined) ?? [])
  const gone = (await db.rows('attachments').where('deleted_at').above('').toArray()).filter((a) => a.purged_at && !removed.has(a.id)).map((a) => a.id)
  if (gone.length) {
    await remote.deleteFiles(gone)
    await db.meta.put({ key: 'files-removed', value: [...removed, ...gone] })
  }
}

export async function syncOnce(remote: RemoteStore) {
  await push(remote)
  await pull(remote)
  await syncFiles(remote)
  await db.meta.put({ key: 'last-sync', value: new Date().toISOString() })
}

/* ---------- Scheduling ---------- */

export type SyncState =
  | { status: 'off' }
  | { status: 'syncing' | 'idle' | 'offline'; at?: string }
  | { status: 'error'; message: string; at?: string }

let state: SyncState = { status: 'off' }
const watchers = new Set<() => void>()
export const syncState = () => state
export const watchSync = (fn: () => void) => { watchers.add(fn); return () => void watchers.delete(fn) }
const set = (next: SyncState) => { state = next; watchers.forEach((fn) => fn()) }

let remoteStore: RemoteStore | null = null
let running: Promise<void> | null = null
let again = false
let timer: ReturnType<typeof setTimeout> | undefined

export function syncNow(): Promise<void> {
  if (!remoteStore) return Promise.resolve()
  if (running) { again = true; return running }
  running = (async () => {
    const at = 'at' in state ? state.at : undefined
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return set({ status: 'offline', at })
    set({ status: 'syncing', at })
    try {
      do { again = false; await syncOnce(remoteStore!) } while (again)
      set({ status: 'idle', at: new Date().toISOString() })
    } catch (e) {
      set(navigator.onLine === false ? { status: 'offline', at } : { status: 'error', message: e instanceof Error ? e.message : String(e), at })
    }
  })().finally(() => { running = null })
  return running
}

export function scheduleSync(delay = 1500) {
  if (!remoteStore) return
  clearTimeout(timer)
  timer = setTimeout(() => void syncNow(), delay)
}

/** Keeps syncing on edits, on reconnect, when the app regains focus, and every minute while visible. */
export function startSync(remote: RemoteStore, onLocalChange: (fn: () => void) => () => void) {
  remoteStore = remote
  const wake = () => { if (document.visibilityState === 'visible') void syncNow() }
  const offline = () => set({ status: 'offline' })
  const stop = onLocalChange(() => scheduleSync())
  window.addEventListener('online', wake)
  window.addEventListener('offline', offline)
  document.addEventListener('visibilitychange', wake)
  const every = setInterval(wake, 60_000)
  void syncNow()
  return () => {
    remoteStore = null
    stop(); clearInterval(every); clearTimeout(timer)
    window.removeEventListener('online', wake)
    window.removeEventListener('offline', offline)
    document.removeEventListener('visibilitychange', wake)
  }
}
