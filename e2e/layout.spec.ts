import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'

test('no horizontal overflow at 375', async ({ page }, info) => {
  test.skip(info.project.name !== 'dark-375', 'phone width only')
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

const MODULES = ['Add Bass', 'Add Melody', 'Add Drone', 'Add Track']

async function addModules(page: Page) {
  for (const item of MODULES) {
    await page.getByRole('button', { name: 'Module' }).click()
    await page.getByRole('menuitem', { name: item }).click()
    await expect(page.getByRole('menu')).toHaveCount(0)
  }
}

async function blocking(page: Page) {
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0)
  const { violations } = await new AxeBuilder({ page }).analyze()
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(
      (v) =>
        `${v.id}: ${v.help} (${v.nodes.length} nodes)\n    ${v.nodes.map((n) => `${n.html.slice(0, 170)} ${n.any[0]?.message ?? ''}`).join('\n    ')}`,
    )
}

test('no serious accessibility violations on the scene with every module', async ({ page }) => {
  await page.goto('/')
  await addModules(page)
  await expect(page.locator('.neck-scroll').first()).toBeVisible()
  expect(await blocking(page)).toEqual([])
})

test('no serious accessibility violations with the mixer open', async ({ page }) => {
  await page.goto('/')
  await addModules(page)
  await page.getByRole('button', { name: 'Mixer', exact: true }).click()
  await expect(page.getByRole('group', { name: 'Master' })).toBeVisible()
  expect(await blocking(page)).toEqual([])
})

test('no serious accessibility violations on the song view', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Save as part' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: /^Back to song/ }).click()
  await expect(page.getByRole('region', { name: 'Song' })).toBeVisible()
  expect(await blocking(page)).toEqual([])
})
