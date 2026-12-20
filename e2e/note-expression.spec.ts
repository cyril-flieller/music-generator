import type { Locator } from '@playwright/test'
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
  const plain = (await notes.first().boundingBox())!
  const mark = (note: Locator) =>
    note.evaluate((el) => {
      const after = getComputedStyle(el, '::after')
      return { content: after.content, width: after.width, height: after.height, radius: after.borderTopLeftRadius }
    })
  await expect.poll(() => mark(notes.first())).toMatchObject({ content: 'none' })

  await articulation.getByText('Staccato', { exact: true }).click()
  await expect(articulation.getByRole('radio', { name: 'Staccato' })).toBeChecked()
  await expect(notes.first()).toHaveAttribute('data-articulation', 'staccato')
  await expect(notes.first()).toHaveAttribute('data-velocity', '0.6')
  expect(await mark(notes.first())).toEqual({ content: '""', width: '4px', height: '4px', radius: '50%' })
  await expect(roll.locator('.roll-link')).toHaveCount(0)
  expect(await notes.first().boundingBox()).toEqual(plain)

  await articulation.getByText('Legato', { exact: true }).click()
  await expect(notes.first()).toHaveAttribute('data-articulation', 'legato')
  expect(await mark(notes.first())).toMatchObject({ content: '""', height: '2px' })
  expect(await notes.first().boundingBox()).toEqual(plain)
  await expect(roll.locator('.roll-link')).toHaveCount(0)

  await roll.getByRole('gridcell').nth(8).click()
  await expect(notes).toHaveCount(2)
  const link = roll.locator('.roll-link')
  await expect(link).toHaveCount(1)
  const [from, to, joint] = await Promise.all([notes.first(), notes.nth(1), link].map((l) => l.boundingBox()))
  expect(Math.abs(joint!.x - (from!.x + from!.width))).toBeLessThan(1)
  expect(joint!.x + joint!.width).toBeLessThanOrEqual(to!.x)
  expect(joint!.height).toBeLessThanOrEqual(4)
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
  await expect(link).toHaveCount(0)
  await expect.poll(() => mark(notes.first())).toMatchObject({ content: 'none' })
})
