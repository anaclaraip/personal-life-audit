import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { db } from './db'
import { loadBlob } from './files'
import { parseRow } from './repo'
import { syncState, watchSync } from './remote/sync'
import { PREFERENCES_ID, type EntityType, type Preferences, type Row, type TableName, type Universe } from './schema'

/** Live rows, without deleted ones. Undefined while loading. Archived rows are left out unless asked for. */
export function useRows<T extends TableName>(table: T, options: { archived?: boolean } = {}): Row<T>[] | undefined {
  const { archived = false } = options
  return useLiveQuery(async () => (await db.rows(table).toArray()).filter((r) => !r.deleted_at && (archived || !r.archived_at)), [table, archived])
}

/** One live row. Undefined while loading, null when it does not exist or was deleted. */
export function useRow<T extends TableName>(table: T, id: string | null | undefined): Row<T> | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null
    const row = await db.rows(table).get(id)
    return row && !row.deleted_at ? row : null
  }, [table, id])
}

const DEFAULT_PREFERENCES = parseRow('preferences', { id: PREFERENCES_ID, created_at: '2000-01-01T00:00:00.000Z', updated_at: '2000-01-01T00:00:00.000Z' })
export function usePreferences(): Preferences {
  return useRow('preferences', PREFERENCES_ID) ?? DEFAULT_PREFERENCES
}

export const byOrder = <T extends { sort_order: number; created_at: string }>(a: T, b: T) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)

export function useUniverses(options?: { archived?: boolean }): Universe[] | undefined {
  const rows = useRows('universes', options)
  return useMemo(() => rows && [...rows].sort(byOrder), [rows])
}

export function useTags(entity: { type: EntityType; id: string }) {
  const tags = useRows('tags'), taggings = useRows('taggings')
  return useMemo(() => (taggings ?? []).filter((t) => t.entity_id === entity.id).flatMap((t) => {
    const tag = tags?.find((x) => x.id === t.tag_id)
    return tag ? [{ id: t.id, tagId: tag.id, name: tag.name }] : []
  }), [tags, taggings, entity.id])
}

export function useAttachments(entityId: string) {
  const rows = useLiveQuery(async () => (await db.rows('attachments').where('entity_id').equals(entityId).toArray()).filter((a) => !a.deleted_at), [entityId])
  return useMemo(() => rows && [...rows].sort(byOrder), [rows])
}

export function useSubtasks(taskId: string) {
  return useLiveQuery(async () => (await db.rows('tasks').where('parent_task_id').equals(taskId).toArray()).filter((t) => !t.deleted_at).sort(byOrder), [taskId])
}

/** Object URL for a stored file; revoked when no longer shown. Null means it is not available here. */
export function useFileUrl(id: string | null | undefined): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    if (!id) { setUrl(null); return }
    let made: string | undefined, live = true
    setUrl(undefined)
    void loadBlob(id).then((blob) => {
      if (!live) return
      made = blob ? URL.createObjectURL(blob) : undefined
      setUrl(made ?? null)
    })
    return () => { live = false; if (made) URL.revokeObjectURL(made) }
  }, [id])
  return url
}

/**
 * Local text state that saves itself: shortly after typing stops, on blur, when
 * the app is hidden, and when the field goes away. Edits arriving from another
 * device show up unless this field has unsaved typing.
 */
export function useDraft<V>(value: V, save: (v: V) => void, delay = 500) {
  const [draft, setDraft] = useState(value)
  const pending = useRef<{ v: V } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const saveRef = useRef(save)
  useEffect(() => { saveRef.current = save })

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    if (!pending.current) return
    const { v } = pending.current
    pending.current = null
    saveRef.current(v)
  }, [])
  const change = useCallback((v: V) => {
    setDraft(v)
    pending.current = { v }
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, delay)
  }, [flush, delay])

  useEffect(() => { if (!pending.current) setDraft(value) }, [value])
  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', flush)
    return () => { document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', flush); flush() }
  }, [flush])
  return { draft, change, flush }
}

export const useSyncState = () => useSyncExternalStore(watchSync, syncState)

export function useNow(everyMs: number, active = true) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(t)
  }, [everyMs, active])
  return now
}
