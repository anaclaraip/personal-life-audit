import { createClient, FunctionsHttpError } from '@supabase/supabase-js'
import type { AiBackend, AuthProvider, RemoteRow, RemoteStore, Session } from './types'

const BUCKET = 'attachments'

export function createSupabaseBackend(url: string, key: string) {
  const client = createClient(url, key)
  const toSession = (s: { user: { id: string; email?: string } } | null): Session | null => (s ? { userId: s.user.id, email: s.user.email ?? '' } : null)

  async function userId() {
    const { data } = await client.auth.getSession()
    if (!data.session) throw new Error('You are signed out. Sign in again to sync.')
    return data.session.user.id
  }

  const store: RemoteStore = {
    async upsert(table, rows) {
      const user_id = await userId()
      const { error } = await client.from(table).upsert(rows.map((r) => ({ ...r, user_id })), { onConflict: 'user_id,id' })
      if (error) throw new Error(`${table}: ${error.message}`)
    },
    async changes(table, after, limit) {
      let query = client.from(table).select('*').order('synced_at').order('id').limit(limit)
      if (after) query = query.or(`synced_at.gt."${after.at}",and(synced_at.eq."${after.at}",id.gt.${after.id})`)
      const { data, error } = await query
      if (error) throw new Error(`${table}: ${error.message}`)
      return data as RemoteRow[]
    },
    async uploadFile(id, file) {
      const { error } = await client.storage.from(BUCKET).upload(`${await userId()}/${id}`, file, { upsert: true, contentType: file.type || 'application/octet-stream' })
      if (error) throw new Error(`File upload: ${error.message}`)
    },
    async downloadFile(id) {
      const { data, error } = await client.storage.from(BUCKET).download(`${await userId()}/${id}`)
      return error ? null : data
    },
    async deleteFiles(ids) {
      const uid = await userId()
      const { error } = await client.storage.from(BUCKET).remove(ids.map((id) => `${uid}/${id}`))
      if (error) throw new Error(`File removal: ${error.message}`)
    },
  }

  const auth: AuthProvider = {
    async session() { return toSession((await client.auth.getSession()).data.session) },
    onChange(fn) {
      const { data } = client.auth.onAuthStateChange((_event, s) => fn(toSession(s)))
      return () => data.subscription.unsubscribe()
    },
    async signIn(email, password) {
      const { error } = await client.auth.signInWithPassword({ email, password })
      if (error) throw error
    },
    async signUp(email, password) {
      const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } })
      if (error) throw error
      return !data.session
    },
    async sendLink(email) {
      const { error } = await client.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin } })
      if (error) throw error
    },
    async signOut() {
      // 'local' works offline and leaves the person's other devices signed in.
      const { error } = await client.auth.signOut({ scope: 'local' })
      if (error) throw error
    },
  }

  const ai: AiBackend = {
    async invoke(body) {
      const { data, error } = await client.functions.invoke('ai-assistant', { body: body as Record<string, unknown> })
      if (error instanceof FunctionsHttpError) {
        const detail = await error.context.json().catch(() => null)
        throw new Error(detail?.error ?? 'The assistant could not answer. Please try again.')
      }
      if (error) throw new Error('The assistant could not be reached. It needs a connection and the ai-assistant function deployed.')
      return data
    },
  }

  return { store, auth, ai }
}
