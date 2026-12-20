import { expect, test } from './fixtures.ts'

test('a progression takes up to 16 chords', async ({ page }) => {
  await page.goto('/')
  const count = page.getByRole('textbox', { name: 'Number of chords' })
  await count.fill('16')
  await count.blur()
  await expect(page.getByRole('button', { name: 'Chord options' })).toHaveCount(16)
  await count.fill('20')
  await count.blur()
  await expect(count).toHaveValue('16')
})

test('the chord count follows the part that is opened', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'La jument de Michao' }).click()
  await page.getByRole('button', { name: 'Replace song' }).click()
  await page
    .getByRole('list', { name: /^Parts, / })
    .getByRole('listitem')
    .filter({ hasText: 'Nine years' })
    .click()
  await expect(page.getByRole('textbox', { name: 'Number of chords' })).toHaveValue('16')
  await expect(page.getByRole('button', { name: 'Chord options' })).toHaveCount(16)
})
