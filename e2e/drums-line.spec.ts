import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'

const SCENES = [
  ['La jument de Michao', 'Winter'],
  ['Promenade', 'Band'],
  ['In the Hall of the Mountain King', 'Chase'],
]

const ABBREVIATIONS = ['BD', 'SD', 'CP', 'RS', 'TM', 'CH', 'OH', 'RD', 'CR']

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
  const open = page.getByRole('button', { name: /^Collapse / })
  while (await open.count()) await open.first().click()
}

for (const [demo, part] of SCENES) {
  test(`${demo}, ${part}: the drums line lists the voices by their usual short names, kick first`, async ({ page }) => {
    await load(page, demo, part)
    const drums = page.locator('.module-compact', {
      has: page.getByRole('heading', { name: 'Drums', level: 3, exact: true }),
    })
    await expect(drums.locator('.cs-opt')).toHaveCount(2)
    await expect(drums.locator('.cs-brick'), 'no reminder of the voices on the options line').toHaveCount(0)

    const tags = drums.locator('.cs-tags .cs-tag')
    const found = await tags.evaluateAll((els) =>
      els.map((el) => ({
        text: el.querySelector('[aria-hidden]')?.textContent ?? '',
        title: el.getAttribute('title') ?? '',
        cut: el.scrollWidth > el.clientWidth,
      })),
    )
    expect(found.length).toBeGreaterThan(1)
    expect(found[0].text, 'the kick comes first').toMatch(/^BD$/)
    expect(found[0].title).toMatch(/^Kick$/)
    const order = found.map((f) => ABBREVIATIONS.indexOf(f.text))
    expect(order, 'every name is a usual abbreviation').not.toContain(-1)
    expect(order, 'from the kick up').toEqual([...order].sort((a, b) => a - b))
    expect(
      found.filter((f) => f.cut).map((f) => f.text),
      'no name cut',
    ).toEqual([])
    await expect(drums.getByText(/^Kick$/)).toHaveCount(1)
  })
}
