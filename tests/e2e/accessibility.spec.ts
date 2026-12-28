import { AxeBuilder } from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { add, begin, enter, expect, test } from './helpers'

async function scan(page: Page, where: string) {
  await page.waitForTimeout(700) // let entrance animations finish, or contrast is measured mid-fade
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect.soft(violations.map((v) => `${where}: ${v.id} at ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')} ${v.nodes[0]?.any[0]?.message ?? ''}`)).toEqual([])
}
for (const scheme of ['light', 'dark'] as const) {
  test.describe(`no detectable accessibility problems, ${scheme}`, () => {
    test.beforeEach(async ({ page }) => { await page.emulateMedia({ colorScheme: scheme }); await begin(page) })

    test('map, universe and goal', async ({ page }) => {
      await scan(page, 'home')
      await enter(page, 'University')
      await add(page, 'Add a goal', 'Learn')
      await add(page, 'Add a task', 'Read')
      await scan(page, 'universe')
      await page.getByRole('button', { name: /^Learn/ }).last().click()
      await scan(page, 'goal')
    })
    test('calendar, journal and time', async ({ page }) => {
      for (const r of ['/calendar', '/journal', '/time']) { await page.goto(r); await scan(page, r) }
    })
    test('finance and settings', async ({ page }) => {
      await enter(page, 'Finance')
      await scan(page, 'finance')
      await page.goto('/settings')
      await scan(page, 'settings')
    })
  })
}
