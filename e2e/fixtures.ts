import { expect, test as base, type Page } from '@playwright/test'

// Messages that are known and accepted. Empty on purpose: add an entry only with the reason next to it.
const ALLOWED: RegExp[] = []

export const test = base.extend<{ guard: void }>({
  guard: [
    async ({ page, baseURL }, use) => {
      const problems: string[] = []
      const record = (text: string) => ALLOWED.some((re) => re.test(text)) || problems.push(text)
      const sameOrigin = (url: string) => !!baseURL && url.startsWith(baseURL)
      page.on('console', (m) => m.type() === 'error' && record(`console error: ${m.text()}`))
      page.on('pageerror', (e) => record(`page error: ${e.message}`))
      page.on('requestfailed', (r) => {
        const reason = r.failure()?.errorText ?? ''
        if (sameOrigin(r.url()) && !reason.includes('ERR_ABORTED')) record(`request failed: ${r.url()} ${reason}`)
      })
      page.on('response', (r) => {
        if (sameOrigin(r.url()) && r.status() >= 400) record(`response ${r.status()}: ${r.url()}`)
      })
      await use()
      expect(problems, 'console errors, page errors and failed same-origin requests').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }

// The panel grows in a height transition and its content is clipped meanwhile. Acting before it
// ends makes Playwright scroll the clipped container, and the content then slides back from under the pointer.
export async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.locator('.toolbar-panel > :has(.settings-panel)')).not.toHaveAttribute('style', /height/)
}

// Lets the page draw this many frames, so a value that should have held still had every chance to move.
export const frames = (page: Page, count = 30) =>
  page.evaluate(
    (n) =>
      new Promise<void>((done) => {
        const next = (left: number) => (left === 0 ? done() : requestAnimationFrame(() => next(left - 1)))
        next(n)
      }),
    count,
  )
