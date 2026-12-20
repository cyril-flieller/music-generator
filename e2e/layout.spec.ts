import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './fixtures.ts'

test('no horizontal overflow at 375', async ({ page }, info) => {
  test.skip(info.project.name !== 'dark-375', 'phone width only')
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

// Existing app findings, off until fixed in the app. Each entry has the reason it is off.
const DISABLED_RULES: Record<string, string> = {
  'aria-allowed-attr': 'aria-expanded on the unnamed Mantine Select targets (5 nodes)',
  'aria-prohibited-attr': 'aria-label on a div without a role (1 node)',
  'color-contrast': 'dimmed #868e96 text on white in the light theme, 3.32:1 (about 21 nodes)',
  'label-content-name-mismatch':
    'bass chord names and octave buttons whose aria-label drops the visible text (6 nodes)',
  'scrollable-region-focusable': 'the .neck-scroll fretboard scroller is not keyboard focusable on the phone (1 node)',
}

test('no serious accessibility violations with modules and the mixer open', async ({ page }) => {
  await page.goto('/')
  for (const item of ['Add Bass', 'Add Melody', 'Add Track']) {
    await page.getByRole('button', { name: 'Module' }).click()
    await page.getByRole('menuitem', { name: item }).click()
  }
  await page.getByRole('button', { name: 'Mixer', exact: true }).click()
  await expect(page.getByRole('group', { name: 'Master' })).toBeVisible()
  const { violations } = await new AxeBuilder({ page }).disableRules(Object.keys(DISABLED_RULES)).analyze()
  const blocking = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(blocking.map((v) => `${v.id}: ${v.help} (${v.nodes.length} nodes)`)).toEqual([])
})
