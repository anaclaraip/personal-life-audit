import type { TableName } from '../schema'

export type RemoteRow = Record<string, unknown> & { id: string; updated_at: string; synced_at: string }
export interface Cursor { at: string; id: string }

/**
 * Everything the sync engine needs from a backend. To move off Supabase,
 * implement this interface (and AuthProvider) and change remote/index.ts.
 */
export interface RemoteStore {
  /** Create or update rows. The server must keep whichever version has the newer `updated_at`. */
  upsert(table: TableName, rows: Record<string, unknown>[]): Promise<void>
  /** Rows changed after the cursor, oldest first. */
  changes(table: TableName, after: Cursor | null, limit: number): Promise<RemoteRow[]>
  uploadFile(id: string, file: Blob): Promise<void>
  downloadFile(id: string): Promise<Blob | null>
  deleteFiles(ids: string[]): Promise<void>
}

export interface Session { userId: string; email: string }

export interface AuthProvider {
  session(): Promise<Session | null>
  onChange(fn: (session: Session | null) => void): () => void
  signIn(email: string, password: string): Promise<void>
  /** Returns true when the address still has to be confirmed by email. */
  signUp(email: string, password: string): Promise<boolean>
  sendLink(email: string): Promise<void>
  signOut(): Promise<void>
}

export interface AiBackend {
  /** Calls the server-side assistant. Never holds a provider key. */
  invoke(body: unknown): Promise<unknown>
}
