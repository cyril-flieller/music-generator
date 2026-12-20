import { expect, openSettings, test } from './fixtures.ts'

test('load a demo song, then load another one next to it', async ({ page }) => {
  await page.goto('/')
  await openSettings(page)
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'Canon in D' }).click()

  const parts = page.getByRole('list', { name: /^Parts, / })
  await expect(page.getByRole('region', { name: 'Song' })).toBeVisible()
  await expect(parts).toHaveAccessibleName('Parts, 116 bars')
  await expect(parts.getByRole('button', { name: /^Rename / })).toHaveCount(17)
  await expect(parts.getByRole('button', { name: 'Rename Ground' })).toBeVisible()
  await expect(parts.getByRole('button', { name: 'Rename Finale' })).toBeVisible()

  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'Korobeiniki' }).click()
  await expect(parts).toHaveAccessibleName('Parts, 32 bars')
  await expect(parts.getByRole('button', { name: /^Rename / })).toHaveCount(4)
  await expect(parts.getByRole('button', { name: 'Rename Bridge' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Songs in this browser' }).getByRole('listitem')).toHaveCount(2)

  await page.getByRole('button', { name: 'Play song' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(/^Playing Intro/)
  await page.getByRole('button', { name: 'Stop' }).first().click()
  await expect(page.getByRole('button', { name: 'Play song' })).toBeVisible()
})

test('a demo in 3/4 loads and plays', async ({ page }) => {
  await page.goto('/')
  await openSettings(page)
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'Gymnopedie No. 1' }).click()

  const parts = page.getByRole('list', { name: /^Parts, / })
  await expect(parts).toHaveAccessibleName('Parts, 74 bars')
  await expect(parts.getByRole('button', { name: /^Rename / })).toHaveCount(9)

  await page.getByRole('button', { name: 'Play song' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(/^Playing Intro/)
  await page.getByRole('button', { name: 'Stop' }).first().click()
  await expect(page.getByRole('button', { name: 'Play song' })).toBeVisible()
})

test('a demo in 6/8 with borrowed chords loads and plays', async ({ page }) => {
  await page.goto('/')
  await openSettings(page)
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'Greensleeves' }).click()

  const parts = page.getByRole('list', { name: /^Parts, / })
  await expect(parts).toHaveAccessibleName('Parts, 40 bars')
  await expect(parts.getByRole('button', { name: /^Rename / })).toHaveCount(6)

  await page.getByRole('button', { name: 'Play song' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(/^Playing Intro/)
  await page.getByRole('button', { name: 'Stop' }).first().click()
  await expect(page.getByRole('button', { name: 'Play song' })).toBeVisible()
})

test('a demo with a string orchestra in two meters loads and plays', async ({ page }) => {
  await page.goto('/')
  await openSettings(page)
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'The Four Seasons' }).click()

  const parts = page.getByRole('list', { name: /^Parts, / })
  await expect(parts).toHaveAccessibleName('Parts, 89 bars')
  await expect(parts.getByRole('button', { name: /^Rename / })).toHaveCount(8)

  await page.getByRole('button', { name: 'Play song' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(/^Playing Spring/)
  await page.getByRole('button', { name: 'Stop' }).first().click()
  await expect(page.getByRole('button', { name: 'Play song' })).toBeVisible()
})

test('a demo for a full orchestra loads and plays', async ({ page }) => {
  await page.goto('/')
  await openSettings(page)
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'Symphony No. 40' }).click()

  const parts = page.getByRole('list', { name: /^Parts, / })
  await expect(parts).toHaveAccessibleName('Parts, 49 bars')
  await expect(parts.getByRole('button', { name: /^Rename / })).toHaveCount(5)

  await page.getByRole('button', { name: 'Play song' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(/^Playing Theme/)
  await page.getByRole('button', { name: 'Stop' }).first().click()
  await expect(page.getByRole('button', { name: 'Play song' })).toBeVisible()
})

test('a spooky demo with a drone under a solo violin loads and plays', async ({ page }) => {
  await page.goto('/')
  await openSettings(page)
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'Danse macabre' }).click()

  const parts = page.getByRole('list', { name: /^Parts, / })
  await expect(parts).toHaveAccessibleName('Parts, 114 bars')
  await expect(parts.getByRole('button', { name: /^Rename / })).toHaveCount(7)
  await expect(parts.getByRole('button', { name: 'Rename Midnight' })).toBeVisible()
  await expect(parts.getByRole('button', { name: 'Rename Dies irae' })).toBeVisible()

  await page.getByRole('button', { name: 'Play song' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(/^Playing Midnight/)
  await page.getByRole('button', { name: 'Stop' }).first().click()
  await expect(page.getByRole('button', { name: 'Play song' })).toBeVisible()
})
