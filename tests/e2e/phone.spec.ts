import { begin, close, enter, expect, test } from './helpers'

const ROUTES = ['/', '/calendar', '/inbox', '/journal', '/timeline', '/time', '/search', '/settings', '/space/growth']

test('nothing overflows sideways, on any page or in any universe', async ({ page }) => {
  await begin(page, ['University', 'Finance', 'Travel & Experiences', 'Hobbies'])
  const check = async (where: string) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), where).toBeLessThanOrEqual(0)
  for (const r of ROUTES) { await page.goto(r); await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); await check(r) }
  for (const u of ['University', 'Finance', 'Travel', 'Hobbies']) { await page.goto('/'); await enter(page, u); await page.waitForTimeout(300); await check(u) }
})

test('capture and open an item', async ({ page }) => {
  await begin(page)
  await page.getByRole('button', { name: 'Capture something' }).click()
  await page.getByRole('dialog').getByRole('textbox').first().fill('On the bus')
  await page.getByRole('button', { name: 'Save and open' }).click()
  await expect(page.getByRole('dialog', { name: 'Note' }).getByText('On the bus')).toBeVisible()
  await close(page)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('hold and drag moves a bubble; a tap still opens it', async ({ page, context }) => {
  await begin(page)
  await page.waitForTimeout(900)
  const bubble = page.getByRole('link', { name: 'Hobbies' })
  const box = (await bubble.boundingBox())!
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  const cdp = await context.newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', px?: number, py?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: px === undefined ? [] : [{ x: px, y: py! }] })
  await touch('touchStart', x, y)
  await page.waitForTimeout(400)
  const target = { x: 200, y: 520 }
  for (let i = 1; i <= 8; i++) await touch('touchMove', x + ((target.x - x) * i) / 8, y + ((target.y - y) * i) / 8)
  await touch('touchEnd')
  await page.waitForTimeout(500)
  const after = (await bubble.boundingBox())!
  expect(Math.hypot(after.x - box.x, after.y - box.y)).toBeGreaterThan(30)
  await expect(page).toHaveURL('/')
  await bubble.tap()
  await expect(page.getByRole('heading', { level: 1, name: 'Hobbies' })).toBeVisible()
})
