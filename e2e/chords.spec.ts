import { expect, openSettings, test } from './fixtures.ts'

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
  await openSettings(page)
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

test('a demo scene shows Custom and offers to randomize its chords', async ({ page }) => {
  await page.goto('/')
  await openSettings(page)
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'La jument de Michao' }).click()
  await page.getByRole('button', { name: 'Replace song' }).click()
  await page
    .getByRole('list', { name: /^Parts, / })
    .getByRole('listitem')
    .filter({ hasText: 'Nine years' })
    .click()
  await expect(page.getByRole('button', { name: 'Chord options' })).toHaveCount(16)
  await expect(page.getByText(/^Custom progression in /)).toBeVisible()

  await page.getByRole('button', { name: 'Custom', exact: true }).click()
  const picker = page.getByRole('dialog', { name: 'Choose a progression' })
  await expect(picker.getByText('No presets for 16 chords')).toBeVisible()
  const randomize = picker.getByRole('option', { name: /Randomize chords/ })
  await expect(randomize).toHaveAttribute('aria-selected', 'false')
  await randomize.click()
  await expect(picker).toBeHidden()
  await expect(page.getByRole('button', { name: 'Custom', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Chord options' })).toHaveCount(16)

  await page.getByRole('button', { name: 'Collapse Chords' }).click()
  await expect(page.locator('.cs-opt', { hasText: 'Preset' }).locator('.cs-opt-value')).toHaveText('Custom')
})
