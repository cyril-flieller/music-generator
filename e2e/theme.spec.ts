import { expect, test } from './fixtures.ts'

const SCHEME = 'data-mantine-color-scheme'

test('theme switch persists across a reload', async ({ page }) => {
  await page.goto('/')
  const html = page.locator('html')
  await page.getByRole('button', { name: 'Settings' }).click()
  const theme = page.getByRole('radiogroup', { name: 'Theme' })
  await theme.getByText('Dark', { exact: true }).click()
  await expect(html).toHaveAttribute(SCHEME, 'dark')
  await theme.getByText('Light', { exact: true }).click()
  await expect(html).toHaveAttribute(SCHEME, 'light')
  await page.reload()
  await expect(html).toHaveAttribute(SCHEME, 'light')
})

test.describe('saved dark theme on a light device', () => {
  test.use({ colorScheme: 'light' })

  test('is applied before the app renders', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        'music-generator:prefs',
        JSON.stringify({ format: 'music-generator-prefs', version: 1, prefs: { noteColors: 'chord', theme: 'dark' } }),
      )
      const seen: { value: string | null; rendered: boolean }[] = []
      Object.assign(window, { seen })
      new MutationObserver(() => {
        seen.push({
          value: document.documentElement.getAttribute('data-mantine-color-scheme'),
          rendered: (document.getElementById('root')?.childElementCount ?? 0) > 0,
        })
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-mantine-color-scheme'] })
    })
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const first = await page.evaluate(() => (window as unknown as { seen: unknown[] }).seen[0])
    expect(first).toEqual({ value: 'dark', rendered: false })
    await expect(page.locator('html')).toHaveAttribute(SCHEME, 'dark')
  })
})
