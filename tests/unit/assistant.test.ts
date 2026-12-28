import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { AssistantError, readConfig, requestSchema, suggest } from '../../supabase/functions/ai-assistant/core.ts'

/** A local HTTP server standing in for the provider, so the real SDK builds and parses real requests. */
let server: Server, base: string, seen: { url: string; headers: Record<string, unknown>; body: any }, answer: { status: number; body: unknown }
beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => { seen = { url: req.url!, headers: req.headers, body: JSON.parse(raw) }; res.writeHead(answer.status, { 'content-type': 'application/json' }).end(JSON.stringify(answer.body)) })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
})
afterAll(() => { server.close() })

const U = 'aaaaaaaa-0000-4000-8000-000000000001'
const result = { summary: '', universe_id: U, tags: ['#german', ''], goals: [{ title: 'Reach C1', description: '', milestones: ['Reading'] }], tasks: [], milestones: [], connections: ['made-up'] }
const message = (stop_reason: string, text = JSON.stringify(result)) => ({ status: 200, body: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [{ type: 'text', text }], stop_reason, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } })
const request = { action: 'organise_note' as const, text: 'I want to reach C1', today: '2026-12-28', universes: [{ id: U, name: 'University' }], tags: [], goals: [], projects: [] }
const config = () => ({ provider: 'anthropic' as const, model: 'claude-opus-5-6', apiKey: 'k', baseUrl: base })
beforeEach(() => { answer = message('end_turn') })

test('sends a structured request to Claude and cleans what comes back', async () => {
  const s = await suggest(config(), request)
  expect(s.goals[0]!.title).toBe('Reach C1')
  expect(s.universe_id).toBe(U)
  expect(s.tags).toEqual(['german'])
  expect(s.connections).toEqual([]) // ids it was never shown are dropped
  expect(seen.url).toContain('/v1/messages')
  expect(seen.headers.authorization).toBe('Bearer k')
  expect(seen.headers['anthropic-beta']).toContain('server-side-fallback-2026-07-01')
  expect(seen.body.output_config.format.type).toBe('json_schema')
  expect(seen.body.model).toBe('claude-opus-5-6')
})
test('explains refusals, cut-off answers and bad keys', async () => {
  answer = message('refusal'); await expect(suggest(config(), request)).rejects.toThrow(AssistantError)
  answer = message('max_tokens'); await expect(suggest(config(), request)).rejects.toThrow(/incomplete/)
  answer = { status: 401, body: { type: 'error', error: { type: 'authentication_error', message: 'no' } } }
  await expect(suggest(config(), request)).rejects.toThrow(/rejected the API key/)
})
test('works with other providers', async () => {
  answer = { status: 200, body: { choices: [{ message: { content: JSON.stringify(result) } }] } }
  expect((await suggest({ ...config(), provider: 'openai-compatible', model: 'local' }, request)).goals).toHaveLength(1)
  expect(seen.url).toBe('/chat/completions')
  answer = { status: 200, body: { choices: [{ message: { content: 'Sure!' } }] } }
  await expect(suggest({ ...config(), provider: 'openai-compatible', model: 'local' }, request)).rejects.toThrow(/could not read/)
})
test('configuration', () => {
  const env = (o: Record<string, string>) => (n: string) => o[n]
  expect(readConfig(env({}))).toBeNull()
  expect(readConfig(env({ ANTHROPIC_API_KEY: 'x' }))).toMatchObject({ provider: 'anthropic', model: 'claude-opus-5-6' })
  expect(readConfig(env({ AI_PROVIDER: 'openai-compatible', AI_API_KEY: 'x' }))).toBeNull()
  expect(requestSchema.safeParse({ action: 'organise_note', text: '' }).success).toBe(false)
})
