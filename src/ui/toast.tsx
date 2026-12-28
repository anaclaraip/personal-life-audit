import { useSyncExternalStore } from 'react'
import { restoreBatch, remove } from '@/data/repo'
import type { TableName } from '@/data/schema'
import { cx } from './basics'

interface Toast { id: number; text: string; action?: { label: string; run: () => unknown } }
let toasts: Toast[] = []
let next = 1
const watchers = new Set<() => void>()
const emit = (t: Toast[]) => { toasts = t; watchers.forEach((f) => f()) }

export function toast(text: string, action?: Toast['action']) {
  const id = next++
  emit([...toasts.slice(-1), { id, text, action }])
  setTimeout(() => emit(toasts.filter((t) => t.id !== id)), action ? 9000 : 4500)
}

/** Everyday deletion: no "are you sure", just an easy way back. */
export async function removeWithUndo(table: TableName, id: string, what: string, options?: { withContents?: boolean }) {
  const batch = await remove(table, id, options)
  toast(`${what} moved to the trash.`, { label: 'Undo', run: () => restoreBatch(batch) })
}

/* Open dialogs, innermost last. Everything outside a modal dialog is inert, so toasts are drawn inside the top one. */
let layers: string[] = ['root']
export function pushLayer(id: string) {
  layers = [...layers, id]
  watchers.forEach((f) => f())
  return () => { layers = layers.filter((l) => l !== id); watchers.forEach((f) => f()) }
}
const subscribe = (f: () => void) => { watchers.add(f); return () => void watchers.delete(f) }

export function Toasts({ layer = 'root' }: { layer?: string }) {
  const list = useSyncExternalStore(subscribe, () => toasts)
  const top = useSyncExternalStore(subscribe, () => layers.at(-1))
  if (top !== layer) return null
  return (
    <div aria-live="polite" className={cx('pointer-events-none fixed inset-x-0 z-50 flex flex-col items-center gap-2 px-4', layer === 'root' ? 'bottom-28' : 'bottom-6')}>
      {list.map((t) => (
        <div key={t.id} className="anim-pop pointer-events-auto flex max-w-md items-center gap-4 rounded-2xl bg-ink px-5 py-3 text-page shadow-lift">
          <span className="min-w-0">{t.text}</span>
          {t.action && <button type="button" className="min-h-9 shrink-0 font-semibold underline underline-offset-4" onClick={() => { void t.action!.run(); emit(toasts.filter((x) => x.id !== t.id)) }}>{t.action.label}</button>}
        </div>
      ))}
    </div>
  )
}
