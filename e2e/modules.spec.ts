import { expect, test } from './fixtures.ts'

test('add modules from the menu', async ({ page }) => {
  await page.goto('/')
  for (const item of ['Add Bass', 'Add Melody', 'Add Drone', 'Add Track']) {
    await page.getByRole('button', { name: 'Module' }).click()
    await page.getByRole('menuitem', { name: item }).click()
  }
  await expect(page.getByRole('heading', { name: 'Bass', level: 3 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Melody', level: 3 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Drone', level: 3 })).toBeVisible()
})

test('collapse and expand a module', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Collapse Chords' }).click()
  await expect(page.getByRole('button', { name: 'Expand Chords' })).toHaveAttribute('aria-expanded', 'false')
  await page.getByRole('button', { name: 'Expand Chords' }).click()
  await expect(page.getByRole('button', { name: 'Collapse Chords' })).toHaveAttribute('aria-expanded', 'true')
})
