import { expect, test } from './fixtures.ts'

test('save a part, play the song, stop', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Save as part' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: /^Back to song/ }).click()
  await expect(page.getByRole('region', { name: 'Song' })).toBeVisible()
  await page.getByRole('button', { name: 'Play song' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(/^Playing Part 1/)
  await page.getByRole('button', { name: 'Stop' }).first().click()
  await expect(page.getByRole('button', { name: 'Play song' })).toBeVisible()
})
