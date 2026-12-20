import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'

async function pick(page: Page, label: string, option: string) {
  await page.getByRole('combobox', { name: label, exact: true }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

async function setTime(page: Page, meter: string) {
  await pick(page, 'Time', meter)
  await expect(page.getByRole('combobox', { name: 'Time', exact: true })).toHaveValue(meter)
}

const gaps = (page: Page) =>
  page
    .getByRole('grid', { name: 'Drum steps' })
    .evaluate((el) => (el.style.gridTemplateColumns.match(/--beat-gap/g) ?? []).length)

async function addModule(page: Page, name: string) {
  await page.getByRole('button', { name: 'Module' }).click()
  await page.getByRole('menuitem', { name: `Add ${name}` }).click()
}

async function chordRhythms(page: Page) {
  const chords = page.locator('.section', { has: page.getByRole('heading', { name: 'Chords', level: 3 }) })
  await chords.getByRole('button', { name: 'More' }).click()
  await page.getByRole('combobox', { name: 'Chord rhythm', exact: true }).click()
  await expect(page.getByRole('option').first()).toBeVisible()
  const names = await page.getByRole('option').allTextContents()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('option')).toHaveCount(0)
  await page.keyboard.press('Escape')
  return names
}

async function drumPatterns(page: Page) {
  await page.getByRole('combobox', { name: 'Drum pattern', exact: true }).click()
  await expect(page.getByRole('option').first()).toBeVisible()
  const names = await page.getByRole('option').allTextContents()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('option')).toHaveCount(0)
  return names
}

test('the time signature sets the drum grid and the chord rhythms on offer', async ({ page }) => {
  await page.goto('/')
  await addModule(page, 'Drums')
  await pick(page, 'Drum pattern', 'Basic rock')
  const cells = page.getByRole('grid', { name: 'Drum steps' }).getByRole('row').first().getByRole('gridcell')
  await expect(cells).toHaveCount(16)
  await expect.poll(() => gaps(page)).toBe(3)

  await page.getByRole('button', { name: 'Settings' }).click()
  await setTime(page, '3/4')
  await expect(cells).toHaveCount(12)
  await expect.poll(() => gaps(page)).toBe(2)
  await expect(page.getByRole('combobox', { name: 'Drum pattern' })).toHaveValue('Waltz')
  const waltz = await chordRhythms(page)
  expect(waltz).toContain('Waltz')
  expect(waltz).not.toContain('6/8 pulse')
  expect(waltz).not.toContain('Quarter stabs')
  expect(await drumPatterns(page)).toEqual(expect.arrayContaining(['Waltz', 'Jazz waltz', 'Country waltz', 'Mazurka']))

  await setTime(page, '6/8')
  await expect(cells).toHaveCount(12)
  await expect.poll(() => gaps(page)).toBe(1)
  await expect(page.getByRole('combobox', { name: 'Drum pattern' })).toHaveValue('6/8')
  const compound = await chordRhythms(page)
  expect(compound).toEqual(expect.arrayContaining(['6/8 arpeggio', '6/8 pulse', '6/8 strum']))
  expect(compound).not.toContain('Waltz')
  const grooves = await drumPatterns(page)
  expect(grooves).toEqual(expect.arrayContaining(['6/8', '6/8 rock', 'Bembe bell', 'Celtic jig']))
  expect(grooves).not.toContain('Jazz waltz')

  // The pattern is the one of the feel of the progression, whatever its steps: four beats, three gaps.
  await setTime(page, '4/4')
  await expect(page.getByRole('combobox', { name: 'Drum pattern' })).not.toHaveValue('6/8')
  await expect.poll(() => gaps(page)).toBe(3)
})

test('play and stop in 3/4 and in 6/8', async ({ page }) => {
  await page.goto('/')
  await addModule(page, 'Bass')
  await addModule(page, 'Drums')
  await page.getByRole('button', { name: 'Settings' }).click()
  for (const meter of ['3/4', '6/8']) {
    await setTime(page, meter)
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(/^Playing \S+/)
    await page.getByRole('button', { name: 'Stop' }).click()
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  }
})

test('undo brings the time signature back', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await setTime(page, '6/8')
  await page.getByRole('button', { name: 'Undo Change time signature' }).click()
  await expect(page.getByRole('combobox', { name: 'Time', exact: true })).toHaveValue('4/4')
})

test('a chord takes the major quality in a minor key', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await pick(page, 'Key', 'A')
  await pick(page, 'Scale', 'Major')
  await pick(page, 'Mode', 'Aeolian (natural minor)')

  const card = page.locator('.chord-card').first()
  await card.getByRole('button', { name: 'Chord options' }).click()
  await card.getByRole('group', { name: 'Chord root' }).getByText('D', { exact: true }).click()
  await card.getByRole('group', { name: 'Chord type' }).getByRole('button').first().click()
  const symbol = card.locator('.chord-name .box-title')
  const roman = card.locator('.chord-name .roman')
  await expect(symbol).toHaveText(/^Dm/)

  const quality = card.getByRole('group', { name: 'Chord quality' })
  await quality.getByRole('button', { name: 'Major' }).click()
  await expect(symbol).toHaveText('D')
  await expect(roman).toHaveText('IV')
  await expect(quality.getByRole('button', { name: 'Major' })).toHaveAttribute('aria-pressed', 'true')

  await quality.getByRole('button', { name: 'From the key' }).click()
  await expect(symbol).toHaveText('Dm')
  await expect(roman).toHaveText('iv')

  await quality.getByRole('button', { name: 'Major' }).click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
})

test('a chord takes a flat root and a seventh outside the key', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await pick(page, 'Key', 'C')
  await pick(page, 'Scale', 'Major')
  await pick(page, 'Mode', 'Ionian (major)')

  const card = page.locator('.chord-card').first()
  await card.getByRole('button', { name: 'Chord options' }).click()
  await card.getByRole('group', { name: 'Chord root' }).getByText('B', { exact: true }).click()
  await card.getByRole('group', { name: 'Chord type' }).getByRole('button').first().click()
  const symbol = card.locator('.chord-name .box-title')
  const roman = card.locator('.chord-name .roman')
  await expect(symbol).toHaveText('B°')

  await card.getByRole('button', { name: 'Flat root' }).click()
  await expect(symbol).toHaveText('B♭')
  await expect(roman).toHaveText('♭VII')
  await expect(card.getByRole('button', { name: 'Flat root' })).toHaveAttribute('aria-pressed', 'true')

  await card.getByRole('button', { name: 'B♭7', exact: true }).click()
  await expect(symbol).toHaveText('B♭7')
  const seventh = card.getByRole('group', { name: 'Chord seventh' })
  await expect(seventh.getByRole('button', { name: 'Dominant seventh' })).toHaveAttribute('aria-pressed', 'true')

  await seventh.getByRole('button', { name: 'Major seventh' }).click()
  await expect(symbol).toHaveText('B♭maj7')
  await expect(roman).toHaveText('♭VIImaj7')
  await seventh.getByRole('button', { name: 'Dominant seventh' }).click()
  await expect(symbol).toHaveText('B♭7')

  await card.getByRole('group', { name: 'Chord quality' }).getByRole('button', { name: 'Minor' }).click()
  await expect(symbol).toHaveText('B♭m7')
  await card.getByRole('group', { name: 'Chord root shift' }).getByRole('button', { name: 'Natural root' }).click()
  await expect(symbol).toHaveText('Bm7')

  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
})
