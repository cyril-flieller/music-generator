import { BANK_CREDITS, CODE_CREDITS } from '../src/audio/credits.ts'
import { expect, openSettings, test } from './fixtures.ts'

test('the credits open from the settings, with the credit text of every licence that asks for it', async ({ page }) => {
  await page.goto('/')
  await openSettings(page)
  await page.getByRole('button', { name: 'Credits' }).click()
  const dialog = page.getByRole('dialog', { name: 'Credits' })
  await expect(dialog).toBeVisible()

  for (const bank of BANK_CREDITS) {
    await expect(dialog.getByRole('heading', { name: bank.library, exact: true }), bank.id).toBeVisible()
    for (const name of bank.instruments) await expect(dialog, `${bank.id}: ${name}`).toContainText(name)
    if (bank.attributionRequired) await expect(dialog.getByText(bank.credit, { exact: true }), bank.id).toBeVisible()
  }
  await expect(dialog.getByRole('heading', { name: 'Code', exact: true })).toBeVisible()
})

test('every link of the credits goes to its licence or its source, in a new tab', async ({ page }) => {
  await page.goto('/')
  await openSettings(page)
  await page.getByRole('button', { name: 'Credits' }).click()
  const dialog = page.getByRole('dialog', { name: 'Credits' })

  const hrefs = new Set([
    ...BANK_CREDITS.flatMap((b) => [b.sourceUrl, b.licenceUrl]),
    ...CODE_CREDITS.map((c) => c.url),
  ])
  hrefs.delete(undefined)
  for (const href of hrefs) {
    const link = dialog.locator(`a[href="${href}"]`).first()
    await expect(link, String(href)).toBeVisible()
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', /noopener/)
  }
  const all = await dialog.locator('a').evaluateAll((els) => els.map((a) => a.getAttribute('href')))
  expect(all.filter((h) => !hrefs.has(h ?? ''))).toEqual([])
})

test('the credits are reached and left with the keyboard, and fit the screen', async ({ page }) => {
  await page.goto('/')
  await openSettings(page)
  const opener = page.getByRole('button', { name: 'Credits' })
  await opener.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Credits' })
  await expect(dialog).toBeVisible()

  const body = dialog.locator('.mantine-Modal-body')
  const overflow = await body.evaluate((el) => el.scrollWidth - el.clientWidth)
  expect(overflow, 'no sideways scroll in the credits').toBeLessThanOrEqual(0)
  const viewport = page.viewportSize()!
  const frame = (await dialog.boundingBox())!
  expect(frame.x).toBeGreaterThanOrEqual(0)
  expect(frame.x + frame.width).toBeLessThanOrEqual(viewport.width)

  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
})
