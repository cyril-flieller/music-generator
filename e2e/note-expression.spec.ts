import { expect, test } from './fixtures.ts'

test('a note of a piano roll takes a velocity and an articulation', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Module' }).click()
  await page.getByRole('menuitem', { name: 'Add Track' }).click()

  const roll = page.getByRole('grid', { name: /piano roll$/ })
  const notes = roll.locator('.roll-note')
  const velocity = page.getByRole('textbox', { name: 'Note velocity' })
  const articulation = page.getByRole('radiogroup', { name: 'Note articulation' })
  await expect(velocity).toBeDisabled()

  await roll.getByRole('gridcell').first().click()
  await expect(notes).toHaveCount(1)
  await expect(notes.first()).toHaveClass(/picked/)
  await expect(velocity).toBeEnabled()
  await expect(velocity).toHaveValue('100%')
  await expect(notes.first()).not.toHaveAttribute('data-velocity', /.+/)
  await expect(articulation.getByRole('radio', { name: 'Normal' })).toBeChecked()

  await velocity.fill('60')
  await velocity.press('Enter')
  await expect(notes.first()).toHaveAttribute('data-velocity', '0.6')

  await articulation.getByText('Staccato', { exact: true }).click()
  await expect(articulation.getByRole('radio', { name: 'Staccato' })).toBeChecked()
  await expect(notes.first()).toHaveAttribute('data-articulation', 'staccato')
  await expect(notes.first()).toHaveAttribute('data-velocity', '0.6')

  await articulation.getByText('Legato', { exact: true }).click()
  await expect(notes.first()).toHaveAttribute('data-articulation', 'legato')

  await roll.getByRole('gridcell').nth(8).click()
  await expect(notes).toHaveCount(2)
  await expect(notes.nth(1)).toHaveClass(/picked/)
  await expect(notes.first()).not.toHaveClass(/picked/)
  await expect(velocity).toHaveValue('100%')
  await expect(articulation.getByRole('radio', { name: 'Normal' })).toBeChecked()

  await notes.first().click({ modifiers: ['Shift'] })
  await expect(notes).toHaveCount(2)
  await expect(notes.first()).toHaveClass(/picked/)
  await expect(velocity).toHaveValue('60%')
  await expect(articulation.getByRole('radio', { name: 'Legato' })).toBeChecked()

  await articulation.getByText('Normal', { exact: true }).click()
  await velocity.fill('100')
  await velocity.press('Enter')
  await expect(notes.first()).not.toHaveAttribute('data-articulation', /.+/)
  await expect(notes.first()).not.toHaveAttribute('data-velocity', /.+/)
})
