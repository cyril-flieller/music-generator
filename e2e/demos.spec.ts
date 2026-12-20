import { expect, test } from './fixtures.ts'

test('load a demo song, then replace it with another one', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'Canon in D' }).click()
  // The app opens on a fresh random scene, which counts as unsaved work.
  await page.getByRole('button', { name: 'Replace song' }).click()

  const parts = page.getByRole('list', { name: /^Parts, / })
  await expect(page.getByRole('region', { name: 'Song' })).toBeVisible()
  await expect(parts).toHaveAccessibleName('Parts, 24 bars')
  await expect(parts.getByRole('button', { name: /^Rename / })).toHaveCount(6)
  await expect(parts.getByRole('button', { name: 'Rename Ground' })).toBeVisible()
  await expect(parts.getByRole('button', { name: 'Rename Finale' })).toBeVisible()

  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'Korobeiniki' }).click()
  await page.getByRole('button', { name: 'Replace song' }).click()
  await expect(parts).toHaveAccessibleName('Parts, 32 bars')
  await expect(parts.getByRole('button', { name: /^Rename / })).toHaveCount(4)
  await expect(parts.getByRole('button', { name: 'Rename Bridge' })).toBeVisible()

  await page.getByRole('button', { name: 'Play song' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(/^Playing Intro/)
  await page.getByRole('button', { name: 'Stop' }).first().click()
  await expect(page.getByRole('button', { name: 'Play song' })).toBeVisible()
})

test('a demo in 3/4 loads and plays', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'Gymnopedie No. 1' }).click()
  await page.getByRole('button', { name: 'Replace song' }).click()

  const parts = page.getByRole('list', { name: /^Parts, / })
  await expect(parts).toHaveAccessibleName('Parts, 32 bars')
  await expect(parts.getByRole('button', { name: /^Rename / })).toHaveCount(5)

  await page.getByRole('button', { name: 'Play song' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(/^Playing Intro/)
  await page.getByRole('button', { name: 'Stop' }).first().click()
  await expect(page.getByRole('button', { name: 'Play song' })).toBeVisible()
})

test('a demo in 6/8 with borrowed chords loads and plays', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'House of the Rising Sun' }).click()
  await page.getByRole('button', { name: 'Replace song' }).click()

  const parts = page.getByRole('list', { name: /^Parts, / })
  await expect(parts).toHaveAccessibleName('Parts, 61 bars')
  await expect(parts.getByRole('button', { name: /^Rename / })).toHaveCount(5)

  await page.getByRole('button', { name: 'Play song' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(/^Playing Intro/)
  await page.getByRole('button', { name: 'Stop' }).first().click()
  await expect(page.getByRole('button', { name: 'Play song' })).toBeVisible()
})
