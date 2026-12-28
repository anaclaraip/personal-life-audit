import { createSupabaseBackend } from './supabase'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/** Null when no backend is configured: the app then stores everything on this device only, and says so. */
export const backend = url && key ? createSupabaseBackend(url, key) : null
