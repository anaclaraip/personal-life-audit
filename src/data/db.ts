import Dexie, { type Table } from 'dexie'
import { TABLES, type Row, type TableName } from './schema'

/** A row changed on this device and not yet confirmed by the server. */
export interface Dirty { key: string; table: TableName; id: string }
/** File contents. Kept apart from the attachment record so lists stay light. */
export interface StoredBlob { id: string; blob: Blob; uploaded: 0 | 1 }
export interface Meta { key: string; value: unknown }

export type Tables = { [T in TableName]: Table<Row<T>, string> }

const EXTRA_INDEXES: Partial<Record<TableName, string>> = {
  sections: 'universe_id',
  milestones: 'goal_id',
  tasks: 'parent_task_id, project_id, goal_id',
  taggings: 'tag_id, entity_id',
  links: 'from_id, to_id',
  attachments: 'entity_id',
  board_elements: 'board_id',
  metric_entries: 'metric_id',
  transactions: 'date',
}

export class LifeDatabase extends Dexie {
  dirty!: Table<Dirty, string>
  blobs!: Table<StoredBlob, string>
  meta!: Table<Meta, string>

  constructor(name: string) {
    super(name)
    const stores: Record<string, string> = { dirty: 'key, table', blobs: 'id, uploaded', meta: 'key' }
    for (const t of TABLES) stores[t] = ['id', 'deleted_at', EXTRA_INDEXES[t]].filter(Boolean).join(', ')
    this.version(1).stores(stores)
  }

  rows<T extends TableName>(name: T): Table<Row<T>, string> {
    return this.table(name)
  }
}

const ACTIVE_KEY = 'plu:account'
export const databaseName = (account: string) => `personal-life-universe-${account}`

/** 'local' for this-device-only use, a user id once signed in, null before either is chosen. */
export function activeAccount(): string | null {
  return typeof localStorage === 'undefined' ? null : localStorage.getItem(ACTIVE_KEY)
}
/** Each account has its own database; callers reload the page afterwards so nothing leaks between them. */
export function setActiveAccount(account: string | null) {
  if (account) localStorage.setItem(ACTIVE_KEY, account)
  else localStorage.removeItem(ACTIVE_KEY)
}

export let db = new LifeDatabase(databaseName(activeAccount() ?? 'local'))
/** Tests swap in a fresh database here. */
export function replaceDatabase(next: LifeDatabase) { db = next }
