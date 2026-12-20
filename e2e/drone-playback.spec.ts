import { expect, test } from './fixtures.ts'

test('the compact drone fills in as the playhead advances, like the tracks next to it', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'La jument de Michao' }).click()
  await page.getByRole('button', { name: 'Replace song' }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page
    .getByRole('list', { name: /^Parts, / })
    .getByRole('listitem')
    .filter({ hasText: 'Winter' })
    .first()
    .click()
  const open = page.getByRole('button', { name: /^Collapse / })
  while (await open.count()) await open.first().click()

  const module = (name: string) =>
    page.locator('.module-compact', { has: page.getByRole('heading', { name, level: 3, exact: true }) })
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  const drone = module('Drone').locator('.cs-drone-note')
  const track = module('Bagpipe').locator('.cs-roll-note')
  await expect(drone.first()).toBeAttached()
  await expect(track.first()).toBeAttached()

  // One read of both strips: every note the playhead has reached is lit, the others are not, and both strips agree on where
  // the playhead is.
  const read = () =>
    page.evaluate(() => {
      const of = (selector: string) =>
        [...document.querySelectorAll<HTMLElement>(selector)].map((n) => ({
          start: Number(n.dataset.start),
          on: n.classList.contains('on'),
          opacity: Number(getComputedStyle(n).opacity),
        }))
      return { drone: of('.cs-drone-note'), track: of('.cs-roll-note') }
    })

  await expect
    .poll(async () => {
      const { drone: d, track: t } = await read()
      const all = [...d, ...t]
      const lit = all.filter((n) => n.on).map((n) => n.start)
      const coming = all.filter((n) => !n.on).map((n) => n.start)
      return (
        d.some((n) => n.on) &&
        d.some((n) => !n.on) &&
        t.some((n) => n.on) &&
        Math.max(...lit) <= Math.min(...coming) &&
        d.filter((n) => !n.on).every((n) => n.opacity < 1) &&
        d.filter((n) => n.on).every((n) => n.opacity > 0)
      )
    })
    .toBe(true)

  const count = async () => (await read()).drone.filter((n) => n.on).length
  const first = await count()
  await expect.poll(count).toBeGreaterThan(first)
})
