import { expect, test } from './fixtures.ts'

const seconds = (text: string) => {
  const [, m, s] = /(\d+):(\d{2})/.exec(text) ?? []
  return Number(m) * 60 + Number(s)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Save as part' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: /^Back to song/ }).click()
  await expect(page.getByRole('region', { name: 'Song' })).toBeVisible()
})

test('a part tempo changes the song duration and resets to the song tempo', async ({ page }) => {
  const song = page.getByRole('region', { name: 'Song' })
  const total = song.locator('.song-title')
  const card = song.locator('.part-card').first()
  const tempo = card.getByRole('textbox', { name: 'Part tempo in BPM' })
  const reset = card.getByRole('button', { name: 'Use song tempo', exact: true })
  const length = card.locator('.part-length')

  await expect(tempo).toHaveValue('')
  await expect(tempo).toHaveAttribute('placeholder', /^\d+$/)
  await expect(reset).toBeDisabled()
  const inherited = Number(await tempo.getAttribute('placeholder'))
  const before = seconds((await total.textContent()) ?? '')
  const lengthBefore = await length.textContent()

  await tempo.fill('50')
  await expect(tempo).toHaveValue('50')
  await expect(reset).toBeEnabled()
  await expect.poll(async () => seconds((await total.textContent()) ?? '')).toBeGreaterThan(before)
  await expect(length).not.toHaveText(lengthBefore ?? '')

  await tempo.fill('180')
  await expect.poll(async () => seconds((await total.textContent()) ?? '')).toBeLessThan(before)

  await reset.click()
  await expect(tempo).toHaveValue('')
  await expect(tempo).toBeFocused()
  await expect(reset).toBeDisabled()
  await expect(total).toContainText(`${Math.floor(before / 60)}:${String(before % 60).padStart(2, '0')}`)
  await expect(length).toHaveText(lengthBefore ?? '')
  await expect(tempo).toHaveAttribute('placeholder', String(inherited))
})

test('the placeholder follows the default tempo and a part tempo is kept when it changes', async ({ page }) => {
  const song = page.getByRole('region', { name: 'Song' })
  const tempo = song.locator('.part-card').first().getByRole('textbox', { name: 'Part tempo in BPM' })
  const defaultTempo = page.getByRole('textbox', { name: 'Default tempo in BPM' })

  await defaultTempo.fill('120')
  await expect(tempo).toHaveAttribute('placeholder', '120')
  await tempo.fill('70')
  await defaultTempo.fill('140')
  await expect(tempo).toHaveValue('70')
  await expect(tempo).toHaveAttribute('placeholder', '140')
})

test('the toolbar tempo is the default tempo on the song page, the tempo of the part on the scene page', async ({
  page,
}) => {
  await expect(page.getByRole('textbox', { name: 'Default tempo in BPM' })).toBeVisible()
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click()
  await expect(page.getByRole('textbox', { name: 'Part tempo in BPM' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Default tempo in BPM' })).toHaveCount(0)
})

test.describe('with a demo whose parts have their own tempo', () => {
  test.beforeEach(async ({ page }) => {
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByRole('button', { name: 'Load demo' }).click()
    await page.getByRole('menuitem', { name: 'The Four Seasons' }).click()
    await page.getByRole('button', { name: 'Replace song' }).click()
    await expect(page.getByRole('list', { name: /^Parts, / })).toBeVisible()
  })

  test('a part opened on the scene page plays and edits at its own tempo', async ({ page }) => {
    const spring = page.locator('.part-card').first()
    const defaultTempo = page.getByRole('textbox', { name: 'Default tempo in BPM' })
    await expect(defaultTempo).toHaveValue('128')
    await expect(spring.getByRole('textbox', { name: 'Part tempo in BPM' })).toHaveValue('115')

    await spring.getByRole('button', { name: 'Edit', exact: true }).click()
    const tempo = page.getByRole('textbox', { name: 'Part tempo in BPM' })
    await expect(tempo).toHaveValue('115')
    await expect(page.getByRole('textbox', { name: 'Default tempo in BPM' })).toHaveCount(0)

    await tempo.fill('100')
    await expect(page.getByRole('button', { name: 'Use song tempo', exact: true })).toBeVisible()
    await page.getByRole('button', { name: /^Back to song/ }).click()
    await expect(spring.getByRole('textbox', { name: 'Part tempo in BPM' })).toHaveValue('100')
    await expect(defaultTempo).toHaveValue('128')
  })

  test('the reset on the scene page gives the part the song tempo', async ({ page }) => {
    const spring = page.locator('.part-card').first()
    await spring.getByRole('button', { name: 'Edit', exact: true }).click()
    const tempo = page.getByRole('textbox', { name: 'Part tempo in BPM' })
    await page.getByRole('button', { name: 'Use song tempo', exact: true }).click()
    await expect(tempo).toHaveValue('128')
    await expect(tempo).toBeFocused()
    await expect(page.getByRole('button', { name: 'Use song tempo', exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: /^Back to song/ }).click()
    const card = spring.getByRole('textbox', { name: 'Part tempo in BPM' })
    await expect(card).toHaveValue('')
    await expect(card).toHaveAttribute('placeholder', '128')
  })

  test('a new part starts from the song tempo and can then diverge', async ({ page }) => {
    await page.getByRole('button', { name: 'New part' }).click()
    const tempo = page.getByRole('textbox', { name: 'Part tempo in BPM' })
    await expect(tempo).toHaveValue('128')
    await expect(page.getByRole('button', { name: 'Use song tempo', exact: true })).toHaveCount(0)

    await tempo.fill('90')
    await page.getByRole('button', { name: /^Back to song/ }).click()
    const last = page.locator('.part-card').last().getByRole('textbox', { name: 'Part tempo in BPM' })
    await expect(last).toHaveValue('90')
    await expect(page.getByRole('textbox', { name: 'Default tempo in BPM' })).toHaveValue('128')
  })
})
