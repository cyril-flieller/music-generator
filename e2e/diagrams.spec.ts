import type { Locator } from '@playwright/test'
import { expect, test } from './fixtures.ts'

const strokeOf = (dot: Locator) => dot.evaluate((el) => getComputedStyle(el).stroke)
const fillOf = (dot: Locator) => dot.evaluate((el) => getComputedStyle(el).fill)

async function expectFlat(dots: Locator) {
  expect(await dots.count()).toBeGreaterThan(0)
  for (const dot of await dots.all()) {
    expect(await strokeOf(dot)).toBe('none')
    expect(await fillOf(dot)).not.toBe('none')
  }
}

test('the dots of the guitar chord diagrams are flat', async ({ page }) => {
  await page.goto('/')
  const diagram = page.locator('svg.guitar').first()
  await expect(diagram).toBeVisible()
  await expectFlat(page.locator('svg.guitar .dot'))
})

test('the dots of the improvisation neck are flat', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Module' }).click()
  await page.getByRole('menuitem', { name: 'Add Melody' }).click()
  const neck = page.getByRole('region', { name: 'Fretboard' })
  await expect(neck).toBeVisible()
  await expectFlat(neck.locator('.neck-dot'))
})

test('the dots of the bass necks are flat', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Module' }).click()
  await page.getByRole('menuitem', { name: 'Add Bass' }).click()
  const card = page.locator('.bass-card').first()
  await expect(card).toBeVisible()
  await expectFlat(page.locator('.bass-card .neck-dot'))
})
