import { expect, test } from './fixtures.ts'

test('a chord ties into the next one and the card shows it without growing', async ({ page }) => {
  await page.goto('/')
  const cards = page.locator('.chord-card')
  const first = cards.nth(0)
  const tie = page.getByRole('switch', { name: 'Tie to next chord' })

  const size = async () => {
    const box = (await first.boundingBox())!
    return { width: Math.round(box.width * 10) / 10, height: Math.round(box.height * 10) / 10 }
  }
  const before = await size()
  await expect(first.locator('.card-level')).toHaveCount(0)
  await expect(first.locator('.card-tie')).toHaveCount(0)

  await first.getByRole('button', { name: 'Chord options' }).click()
  await tie.check({ force: true })
  await expect(tie).toBeChecked()
  const dynamic = page.getByRole('textbox', { name: 'Chord dynamic' })
  await dynamic.fill('45')
  await dynamic.press('Enter')
  await first.getByRole('button', { name: 'Close options' }).click()

  await expect(first.locator('.card-tie')).toBeVisible()
  await expect(first.locator('.card-level')).toBeVisible()
  await expect(first).toHaveAccessibleName(/, dynamic p, tied to the next chord$/)
  expect(await size()).toEqual(before)

  const level = await first.locator('.card-level').boundingBox()
  const card = (await first.boundingBox())!
  expect(level!.x).toBeGreaterThanOrEqual(card.x)
  expect(level!.x + level!.width).toBeLessThanOrEqual(card.x + card.width)
  expect(level!.y + level!.height).toBeLessThanOrEqual(card.y + card.height)
  const glyph = (await first.locator('.card-tie').boundingBox())!
  expect(glyph.x + glyph.width).toBeLessThanOrEqual(card.x + card.width)

  await first.getByRole('button', { name: 'Chord options' }).click()
  await tie.uncheck({ force: true })
  await first.getByRole('button', { name: 'Close options' }).click()
  await expect(first.locator('.card-tie')).toHaveCount(0)
  await expect(first).toHaveAccessibleName(/, dynamic p$/)
  expect(await size()).toEqual(before)
})

test('the last chord cannot be tied out', async ({ page }) => {
  await page.goto('/')
  const last = page.locator('.chord-card').last()
  await last.getByRole('button', { name: 'Chord options' }).click()
  await expect(page.getByRole('switch', { name: 'Tie to next chord' })).toBeDisabled()
})

test('a tie belongs to the chord it was set on', async ({ page }) => {
  await page.goto('/')
  const cards = page.locator('.chord-card')
  await cards.nth(1).getByRole('button', { name: 'Chord options' }).click()
  await page.getByRole('switch', { name: 'Tie to next chord' }).check({ force: true })
  await cards.nth(1).getByRole('button', { name: 'Close options' }).click()
  await cards.nth(2).getByRole('button', { name: 'Chord options' }).click()
  await expect(page.getByRole('switch', { name: 'Tie to next chord' })).not.toBeChecked()
  await cards.nth(2).getByRole('button', { name: 'Close options' }).click()
  await cards.nth(1).getByRole('button', { name: 'Chord options' }).click()
  await expect(page.getByRole('switch', { name: 'Tie to next chord' })).toBeChecked()
})
