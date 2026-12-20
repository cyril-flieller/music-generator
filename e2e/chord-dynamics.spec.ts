import { expect, openSettings, test } from './fixtures.ts'

test('a chord takes a dynamic of its own that stays with it', async ({ page }) => {
  await page.goto('/')
  const cards = page.locator('.chord-card')
  const dynamic = page.getByRole('textbox', { name: 'Chord dynamic' })

  await cards.nth(0).getByRole('button', { name: 'Chord options' }).click()
  await expect(dynamic).toHaveValue('100%')
  await dynamic.fill('45')
  await dynamic.press('Enter')
  await expect(dynamic).toHaveValue('45%')

  await cards.nth(0).getByRole('button', { name: 'Close options' }).click()
  await cards.nth(1).getByRole('button', { name: 'Chord options' }).click()
  await expect(dynamic).toHaveValue('100%')
  await cards.nth(1).getByRole('button', { name: 'Close options' }).click()

  await cards.nth(0).getByRole('button', { name: 'Chord options' }).click()
  await expect(dynamic).toHaveValue('45%')
  await dynamic.fill('100')
  await dynamic.press('Enter')
  await expect(dynamic).toHaveValue('100%')
})

test('a demo opens with the dynamics of its score on the chords', async ({ page }) => {
  await page.goto('/')
  await openSettings(page)
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'Gnossienne No. 1' }).click()
  await page.getByRole('button', { name: 'Replace song' }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page
    .getByRole('list', { name: /^Parts, / })
    .getByRole('listitem')
    .first()
    .click()

  const cards = page.locator('.chord-card')
  const dynamic = page.getByRole('textbox', { name: 'Chord dynamic' })
  await cards.nth(0).getByRole('button', { name: 'Chord options' }).click()
  await expect(dynamic).toHaveValue('45%')
  await cards.nth(0).getByRole('button', { name: 'Close options' }).click()
  await cards.nth(7).getByRole('button', { name: 'Chord options' }).click()
  await expect(dynamic).toHaveValue('85%')
})
