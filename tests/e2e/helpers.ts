import { expect, test as base, type Page } from '@playwright/test'

/** Fails any test during which the page logs an error or throws. */
export const test = base.extend<{ problems: string[] }>({
  problems: [async ({ page }, use) => {
    const problems: string[] = []
    page.on('pageerror', (e) => problems.push(String(e)))
    page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()) })
    await use(problems)
    expect(problems).toEqual([])
  }, { auto: true }],
})
export { expect }

/** Goes through onboarding choosing the named universes. */
export async function begin(page: Page, universes: string[] = ['University', 'Finance', 'Hobbies']) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Continue' }).click()
  for (const u of universes) await page.getByRole('button', { name: u, exact: true }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Enter my universe' }).click()
  await expect(page.getByRole('heading', { name: 'My universe' })).toBeVisible()
}
export async function enter(page: Page, name: string) {
  await page.getByRole('link', { name: new RegExp(`^${name}`) }).click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
}
export const add = async (page: Page, placeholder: string, text: string) => { const f = page.getByPlaceholder(placeholder, { exact: true }).first(); await f.fill(text); await f.press('Enter') }
export const close = (page: Page) => page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).last().click()
