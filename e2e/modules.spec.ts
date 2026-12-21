import type { Locator } from '@playwright/test'
import { expect, openSettings, test } from './fixtures.ts'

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

test('a track shows its notes in the compact view like the bass does, in the same frame as its roll', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Module' }).click()
  await page.getByRole('menuitem', { name: 'Add Track' }).click()
  const roll = page.getByRole('grid', { name: /piano roll$/ })
  await roll.getByRole('gridcell').first().dblclick()
  await roll.getByRole('gridcell').nth(8).dblclick()

  const compact = page.locator('.module-compact', { has: page.getByRole('heading', { level: 3, name: /^Piano roll/ }) })
  const frame = compact.locator('.cs-frame')
  const playOnce = async () => {
    await page.getByRole('button', { name: /^Collapse Piano roll/ }).click()
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    const box = await frame.boundingBox()
    return box!
  }
  const stop = async () => {
    await page.getByRole('button', { name: 'Stop', exact: true }).first().click()
    await page.getByRole('button', { name: /^Expand Piano roll/ }).click()
  }

  await expect(compact.locator('.cs-roll-note, .cs-note-chip')).toHaveCount(0)
  const withRoll = await playOnce()
  await expect(compact.locator('.cs-roll-note.on').first()).toBeAttached()
  await expect(compact.locator('.cs-note-chip')).toHaveCount(0)
  await stop()

  const open = page.locator('.section', { has: page.getByRole('heading', { level: 3, name: /^Piano roll/ }) })
  await open.getByRole('button', { name: 'More' }).click()
  await page.getByRole('dialog', { name: 'More' }).getByText('Notes', { exact: true }).click()
  await page.keyboard.press('Escape')
  const withNotes = await playOnce()
  await expect(compact.locator('.cs-note-chip').first()).toBeAttached()
  await expect(compact.locator('.cs-roll-note')).toHaveCount(0)
  expect(withNotes).toEqual(withRoll)
  await stop()

  await page.getByRole('button', { name: /^Collapse Piano roll/ }).click()
  await expect(compact.locator('.cs-opt', { hasText: 'View' }).locator('.cs-opt-value')).toHaveText('Notes')
})

test('a long track name ends with an ellipsis in the compact view and shows in full on hover', async ({ page }) => {
  const name = 'A very long name for a piano roll track that cannot fit on the row'
  await page.goto('/')
  await page.getByRole('button', { name: 'Module' }).click()
  await page.getByRole('menuitem', { name: 'Add Track' }).click()
  const open = page.locator('.section', { has: page.getByRole('heading', { level: 3, name: /^Piano roll/ }) })
  await open.getByRole('button', { name: 'More' }).click()
  await page.getByRole('dialog', { name: 'More' }).getByLabel('Track name').fill(name)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: `Collapse ${name}` }).click()

  const heading = page.locator('.module-compact').getByRole('heading', { level: 3, name })
  await expect(heading).toHaveAttribute('title', name)
  await expect(heading).toHaveCSS('text-overflow', 'ellipsis')
  expect(await heading.evaluate((h) => h.scrollWidth > h.clientWidth)).toBe(true)
})

test('the display preference sets the compact view of every track without a choice of its own', async ({ page }) => {
  await page.goto('/')
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Module' }).click()
    await page.getByRole('menuitem', { name: 'Add Track' }).click()
    const roll = page.getByRole('grid', { name: /piano roll$/ }).last()
    await roll.getByRole('gridcell').first().dblclick()
    await roll.getByRole('gridcell').nth(8).dblclick()
  }
  const section = (n: number) =>
    page.locator('.section', { has: page.getByRole('heading', { level: 3, name: `Piano roll ${n}` }) })
  const compact = (n: number) =>
    page.locator('.module-compact', { has: page.getByRole('heading', { level: 3, name: `Piano roll ${n}` }) })

  await section(2).getByRole('button', { name: 'More' }).click()
  const view = page.getByRole('dialog', { name: 'More' }).getByRole('radiogroup', { name: 'Compact view' })
  await expect(view.getByRole('radio', { name: 'Default' })).toBeChecked()
  await view.getByText('Roll', { exact: true }).click()
  await page.keyboard.press('Escape')

  await openSettings(page)
  await page.getByRole('radiogroup', { name: 'Piano roll compact view' }).getByText('Notes', { exact: true }).click()
  await page.getByRole('button', { name: 'Settings' }).click()

  await page.getByRole('button', { name: /^Collapse Piano roll 1/ }).click()
  await page.getByRole('button', { name: /^Collapse Piano roll 2/ }).click()
  await expect(compact(1).locator('.cs-opt', { hasText: 'View' }).locator('.cs-opt-value')).toHaveText('Notes')
  await expect(compact(2).locator('.cs-opt', { hasText: 'View' }).locator('.cs-opt-value')).toHaveText('Roll')

  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(compact(1).locator('.cs-note-chip').first()).toBeAttached()
  await expect(compact(1).locator('.cs-roll-note')).toHaveCount(0)
  await expect(compact(2).locator('.cs-roll-note.on').first()).toBeAttached()
  await expect(compact(2).locator('.cs-note-chip')).toHaveCount(0)
})

test('the header controls of an open track sit on the title row, like the other modules', async ({ page }, info) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Module' }).click()
  await page.getByRole('menuitem', { name: 'Add Track' }).click()
  const track = page.locator('.section', { has: page.getByRole('heading', { level: 3, name: /^Piano roll/ }) })
  const middle = async (l: Locator) => {
    const box = (await l.boundingBox())!
    return box.y + box.height / 2
  }
  const title = await middle(track.getByRole('heading', { level: 3 }))
  const more = await middle(track.getByRole('button', { name: 'More' }))
  expect(Math.abs(more - title)).toBeLessThan(6)
  const wide = (page.viewportSize()?.width ?? 0) > 768
  info.annotations.push({ type: 'viewport', description: wide ? 'wide' : 'narrow' })
  if (wide) {
    const controls = track.locator('.track-toolbar')
    expect(Math.abs((await middle(controls)) - title)).toBeLessThan(6)
    const [lead, bar] = await Promise.all([track.locator('.section-lead').boundingBox(), controls.boundingBox()])
    expect(bar!.y).toBeLessThan(lead!.y + lead!.height)
  }
})
