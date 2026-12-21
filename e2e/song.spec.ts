import { expect, frames, test } from './fixtures.ts'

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

test('pause the song, it carries on in the same part from where it was', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Save as part' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: /^Back to song/ }).click()
  const fill = () =>
    page.evaluate(() => {
      const el = document.querySelector<HTMLElement>('.part-progress-fill')
      return Number(/scaleX\(([^)]+)\)/.exec(el?.style.transform ?? '')?.[1] ?? 0)
    })

  await page.getByRole('button', { name: 'Play song' }).click()
  await expect.poll(fill).toBeGreaterThan(0.25)
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Paused on / })).toHaveText(/^Paused on Part 1, repeat 1/)
  await frames(page, 5)
  const held = await fill()
  await frames(page)
  expect(await fill()).toBe(held)

  await page.getByRole('button', { name: 'Play song' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(/^Playing Part 1, repeat 1/)
  expect(await fill()).toBeGreaterThanOrEqual(held - 0.001)
  await expect.poll(fill).toBeGreaterThan(held)

  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await page.getByRole('button', { name: 'Stop' }).first().click()
  await expect(page.getByRole('button', { name: 'Play song' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: /^Paused / })).toHaveCount(0)
})
