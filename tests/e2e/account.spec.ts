import type { BrowserContext } from '@playwright/test'
import { add, enter, expect, test } from './helpers'

/**
 * The real Supabase client talking to an in-memory stand-in for its HTTP API.
 * SQL, triggers and row-level security are covered against Postgres in tests/unit.
 */
const APP = 'http://localhost:4174'
const USER = { id: '11111111-1111-4111-8111-111111111111', email: 'ana@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }

function fakeSupabase() {
  const tables = new Map<string, Map<string, any>>()
  let tick = Date.now() * 1000
  const stamp = () => { const n = ++tick; return new Date(Math.floor(n / 1000)).toISOString().replace('Z', `${String(n % 1000).padStart(3, '0')}+00:00`) }
  return {
    tables,
    async attach(context: BrowserContext) {
      await context.route(`${APP}/supabase/**`, async (route) => {
        const req = route.request(), url = new URL(req.url()), path = url.pathname.replace('/supabase', '')
        const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
        if (path === '/auth/v1/token') {
          const token = [{ alg: 'HS256' }, { sub: USER.id, exp: 4102444800 }, 's'].map((p) => Buffer.from(JSON.stringify(p)).toString('base64url')).join('.')
          return json({ access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 360000, expires_at: 4102444800, user: USER })
        }
        if (path.startsWith('/auth/')) return json(path.endsWith('/user') ? USER : {})
        if (path === '/functions/v1/ai-assistant') {
          const body = req.postDataJSON()
          if (body.action === 'status') return json({ configured: true, provider: 'anthropic', model: 'test-model' })
          return json({ summary: '', universe_id: body.universes[0].id, tags: ['german'], goals: [{ title: 'Reach C1', description: '', milestones: ['Reading'] }], tasks: ['Find a podcast'], milestones: [], connections: [] })
        }
        const name = path.replace('/rest/v1/', ''), rows = tables.get(name) ?? tables.set(name, new Map()).get(name)!
        if (req.method() === 'POST') {
          expect(url.searchParams.get('on_conflict')).toBe('user_id,id')
          expect(req.headers()['prefer']).toContain('merge-duplicates')
          for (const r of req.postDataJSON()) { expect(r.user_id).toBe(USER.id); rows.set(r.id, { ...r, synced_at: stamp() }) }
          return route.fulfill({ status: 201, body: '' })
        }
        const after = url.searchParams.get('or')?.match(/^\(synced_at\.gt\."(.+?)",and\(synced_at\.eq\."\1",id\.gt\.([0-9a-f-]+)\)\)$/)
        if (url.searchParams.has('or')) expect(after).toBeTruthy()
        return json([...rows.values()].filter((r) => !after || r.synced_at > after[1]!).sort((a, b) => a.synced_at.localeCompare(b.synced_at)))
      })
    },
  }
}

test('local data joins the account, reaches a second device, and AI suggestions wait for approval', async ({ page, context, browser }) => {
  const server = fakeSupabase()
  await server.attach(context)
  // Start without an account.
  await page.goto(APP)
  await page.getByRole('button', { name: 'Use on this device without an account' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'University', exact: true }).click()
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Enter my universe' }).click()
  await enter(page, 'University')
  await add(page, 'Add a task', 'From before')
  await expect(page.getByRole('checkbox', { name: 'From before' })).toBeVisible()
  // Sign in and bring it along.
  await page.goto(`${APP}/settings`)
  await page.getByRole('button', { name: 'Sign in or create an account' }).click()
  await page.getByLabel('Email').fill(USER.email)
  await page.getByLabel('Password').fill('long-enough')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.getByRole('button', { name: 'Add them' }).click()
  await expect(page.getByRole('link', { name: 'University' })).toBeVisible()
  await expect.poll(() => [...(server.tables.get('tasks')?.values() ?? [])].map((t) => t.title), { timeout: 15_000 }).toEqual(['From before'])

  // A second device sees it, without being asked to set up again.
  const other = await browser.newContext({ reducedMotion: 'reduce' })
  await server.attach(other)
  const phone = await other.newPage()
  await phone.goto(APP)
  await phone.getByLabel('Email').fill(USER.email)
  await phone.getByLabel('Password').fill('long-enough')
  await phone.getByRole('button', { name: 'Sign in', exact: true }).click()
  await enter(phone, 'University')
  await expect(phone.getByRole('checkbox', { name: 'From before' })).toBeVisible()
  await other.close()

  // The assistant proposes; nothing is written until it is approved.
  await enter(page, 'University')
  await page.getByRole('button', { name: 'Note', exact: true }).click()
  await page.getByRole('dialog').getByLabel('Title').fill('I want to reach C1 next year')
  await page.getByRole('dialog').getByLabel('Title').blur()
  await page.getByRole('button', { name: 'Help me organise' }).click()
  const ideas = page.getByRole('dialog', { name: 'Ideas for this note' })
  await ideas.getByRole('textbox', { name: 'Suggestion' }).first().fill('Reach C1 German')
  await ideas.getByRole('checkbox', { name: 'Keep "Find a podcast"' }).uncheck()
  expect([...(server.tables.get('goals')?.values() ?? [])]).toEqual([])
  await ideas.getByRole('button', { name: 'Save selected' }).click()
  await expect(ideas).toHaveCount(0)
  await expect.poll(() => [...(server.tables.get('goals')?.values() ?? [])].map((g) => g.title), { timeout: 15_000 }).toEqual(['Reach C1 German'])
  expect([...server.tables.get('tasks')!.values()].map((t) => t.title)).toEqual(['From before'])
})
