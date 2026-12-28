// Supabase Edge Function. Provider keys live only here, as function secrets.
import { createClient } from '@supabase/supabase-js'
import { AssistantError, readConfig, requestSchema, suggest } from './core.ts'

const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('APP_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'Use POST.' }, 405)

  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? ''
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!)
  const { data: { user } } = await supabase.auth.getUser(token)
  if (!user) return reply({ error: 'Sign in to use the assistant.' }, 401)

  // Optional: restrict who can spend the provider budget.
  const allowed = (Deno.env.get('AI_ALLOWED_EMAILS') ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
  if (allowed.length && !allowed.includes(user.email?.toLowerCase() ?? '')) return reply({ error: 'The assistant is not enabled for this account.' }, 403)

  const parsed = requestSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return reply({ error: 'That request could not be read. The text may be too long.' }, 400)

  const config = readConfig((name) => Deno.env.get(name))
  if (parsed.data.action === 'status') return reply({ configured: config !== null, provider: config?.provider ?? null, model: config?.model ?? null })
  if (!config) return reply({ error: 'No AI provider is configured on the server.' }, 503)

  try {
    return reply(await suggest(config, parsed.data))
  } catch (e) {
    if (e instanceof AssistantError) return reply({ error: e.message }, 502)
    console.error('assistant failed', e instanceof Error ? e.message : e)
    return reply({ error: 'The assistant could not answer just now. Please try again.' }, 502)
  }
})
