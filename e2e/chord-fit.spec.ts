import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'

const SCENES = [
  ['Gymnopedie No. 1', 'Intro'],
  ['The Four Seasons', 'Winter, largo'],
  ['The Four Seasons', 'Winter'],
  ['The Four Seasons', 'Spring'],
  ['Symphony No. 40', 'Theme'],
  ['Symphony No. 40', 'Storm'],
  ['Promenade', 'Great gate'],
  ['Promenade', 'Organ'],
]

async function load(page: Page, demo: string, part: string) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: demo }).click()
  await page.getByRole('button', { name: 'Replace song' }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page
    .getByRole('list', { name: /^Parts, / })
    .getByRole('listitem')
    .filter({ hasText: part })
    .first()
    .click()
}

async function collapseAll(page: Page) {
  const open = page.getByRole('button', { name: /^Collapse / })
  while (await open.count()) await open.first().click()
}

for (const [demo, part] of SCENES) {
  test(`${demo}, ${part}: no chord of the stopped line is cut while the line has room`, async ({ page }) => {
    await load(page, demo, part)
    await collapseAll(page)
    const row = page
      .locator('.module-compact', { has: page.getByRole('heading', { name: 'Chords', level: 3, exact: true }) })
      .locator('.module-summary .cs-stack')
    await expect(row).toBeVisible()
    const found = await row.evaluate((list) => {
      const edge = list.getBoundingClientRect().right
      const items = [...list.querySelectorAll('.cs-chord')]
      const last = items[items.length - 1].getBoundingClientRect().right
      const cut = items.flatMap((chip) =>
        [...chip.querySelectorAll('.chord-chip-symbol, .chord-chip-degree')]
          .filter((el) => el.scrollWidth > el.clientWidth)
          .map((el) => `${el.textContent} in ${chip.querySelector('.chord-chip-symbol')?.textContent}`),
      )
      return { room: edge - last, cut, regime: list.getAttribute('data-regime'), count: items.length }
    })
    if (found.room > 1) expect(found.cut, `the line has ${Math.round(found.room)}px free`).toEqual([])
    else expect(found.regime, 'a full line shrinks or stacks').not.toBe('natural')
  })
}
