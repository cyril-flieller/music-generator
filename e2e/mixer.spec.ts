import { expect, test } from './fixtures.ts'

test('add an effect from the grouped picker', async ({ page, isMobile }) => {
  await page.goto('/')
  const mixer = page.getByRole('button', { name: 'Mixer', exact: true })
  await mixer.click()
  await page
    .getByRole('group', { name: 'Chords', exact: true })
    .getByRole('button', { name: /^Slot 1/ })
    .click()
  const picker = page.getByRole('combobox', { name: 'Effect type' })
  await picker.click()
  await page.getByRole('option', { name: 'Delay' }).click()
  await expect(picker).toHaveValue('Delay')
  if (isMobile) await page.getByRole('button', { name: 'Close mixer' }).click()
  else await mixer.click()
  await expect(mixer).toHaveAttribute('aria-expanded', 'false')
})
