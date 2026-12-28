import { db } from './db'
import { insert, transact } from './repo'
import { backend } from './remote'
import type { Attachment, EntityType } from './schema'

export const MAX_FILE_BYTES = 25 * 1024 * 1024
export const isImage = (mime: string) => /^image\/(png|jpe?g|gif|webp|avif|svg\+xml|bmp)$/.test(mime)

export async function attachFile(file: File, entity: { type: EntityType; id: string }): Promise<Attachment> {
  if (file.size > MAX_FILE_BYTES) throw new Error(`"${file.name}" is larger than 25 MB, which is the limit for one file.`)
  const row = await transact(async () => {
    const created = await insert('attachments', {
      entity_type: entity.type, entity_id: entity.id, name: file.name.slice(0, 300), mime_type: file.type || 'application/octet-stream', size_bytes: file.size, sort_order: Date.now(),
    })
    await db.blobs.put({ id: created.id, blob: file, uploaded: 0 })
    return created
  })
  // Ask once for storage the browser will not evict under disk pressure.
  void navigator.storage?.persist?.().catch(() => false)
  return row
}

/** From this device if it is here, otherwise fetched once and kept for offline use. */
export async function loadBlob(id: string): Promise<Blob | null> {
  const local = await db.blobs.get(id)
  if (local) return local.blob
  if (!backend || !navigator.onLine) return null
  const blob = await backend.store.downloadFile(id).catch(() => null)
  if (blob) await db.blobs.put({ id, blob, uploaded: 1 })
  return blob
}

export const formatBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`)
