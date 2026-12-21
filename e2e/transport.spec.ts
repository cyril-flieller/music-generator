import type { Locator, Page } from '@playwright/test'
import { expect, frames, test } from './fixtures.ts'

const play = (page: Page) => page.getByRole('button', { name: 'Play', exact: true })
const pause = (page: Page) => page.getByRole('button', { name: 'Pause', exact: true })
const stop = (page: Page) => page.getByRole('button', { name: 'Stop', exact: true })

// How far the chord that plays is through, from the fill of the Now playing line: 0 when it is not shown.
const progress = (page: Page) =>
  page.evaluate(() => {
    const fill = document.querySelector<HTMLElement>('.np-fill')
    return Number(/scaleX\(([^)]+)\)/.exec(fill?.style.transform ?? '')?.[1] ?? 0)
  })

const chord = (page: Page) => page.locator('.np-current').first().textContent()

test('play shows progress, stop ends it', async ({ page }) => {
  await page.goto('/')
  await play(page).click()
  await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(/^Playing \S+/)
  await expect(stop(page)).toBeVisible()
  await stop(page).click()
  await expect(play(page)).toBeVisible()
})

test('stop is there from the start and only works while something plays', async ({ page }) => {
  await page.goto('/')
  await expect(play(page)).toBeVisible()
  await expect(pause(page)).toHaveCount(0)
  await expect(stop(page)).toBeDisabled()
  await play(page).click()
  await expect(pause(page)).toBeVisible()
  await expect(play(page)).toHaveCount(0)
  await expect(stop(page)).toBeEnabled()
})

test('pause holds the playhead, play carries on from there, stop starts over', async ({ page }) => {
  await page.goto('/')
  await play(page).click()
  await expect.poll(() => progress(page)).toBeGreaterThan(0.25)
  await pause(page).click()
  await frames(page, 5)
  const held = await progress(page)
  const heldChord = await chord(page)
  expect(held).toBeLessThan(0.95)

  await expect(page.getByRole('status').filter({ hasText: /^Paused on / })).toHaveText(/^Paused on \S+/)
  await expect(play(page)).toBeVisible()
  await expect(pause(page)).toHaveCount(0)
  await expect(stop(page)).toBeEnabled()
  await frames(page)
  expect(await progress(page)).toBe(held)
  expect(await chord(page)).toBe(heldChord)

  await play(page).click()
  await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(/^Playing \S+/)
  expect(await progress(page)).toBeGreaterThanOrEqual(held - 0.001)
  await expect.poll(() => progress(page)).toBeGreaterThan(held)
  expect(await chord(page)).toBe(heldChord)

  await stop(page).click()
  await expect(play(page)).toBeVisible()
  await expect(stop(page)).toBeDisabled()
  await expect(page.locator('.np')).toHaveCount(0)
  await play(page).click()
  await expect(page.locator('.np')).toBeVisible()
  expect(await progress(page)).toBeLessThan(held)
})

test('stop works from a pause', async ({ page }) => {
  await page.goto('/')
  await play(page).click()
  await expect(pause(page)).toBeVisible()
  await pause(page).click()
  await expect(play(page)).toBeVisible()
  await stop(page).click()
  await expect(play(page)).toBeVisible()
  await expect(stop(page)).toBeDisabled()
  await expect(page.getByRole('status').filter({ hasText: /^Paused / })).toHaveCount(0)
})

test('the pair of buttons takes no room from the toolbar: it never wraps more than with the play button alone', async ({
  page,
}) => {
  await page.goto('/')
  const height = () => page.locator('.transport').evaluate((el) => el.getBoundingClientRect().height)
  const withStop = await height()
  await page.addStyleTag({ content: '.stop-button { display: none !important }' })
  const alone = await height()
  expect(withStop).toBe(alone)

  await page.reload()
  await play(page).click()
  await expect(pause(page)).toBeVisible()
  expect(await height()).toBe(alone)
  await pause(page).click()
  await expect(play(page)).toBeVisible()
  expect(await height()).toBe(alone)
})

test('the play and stop buttons are the same icon square, side by side on the row of the tools', async ({ page }) => {
  await page.goto('/')
  const a = await play(page).boundingBox()
  const b = await stop(page).boundingBox()
  const tools = await page.getByRole('button', { name: 'Settings' }).boundingBox()
  expect(a && b && tools).toBeTruthy()
  expect(a!.width).toBe(a!.height)
  expect({ width: b!.width, height: b!.height }).toEqual({ width: a!.width, height: a!.height })
  expect(Math.abs(a!.y + a!.height / 2 - (b!.y + b!.height / 2))).toBeLessThan(2)
  expect(Math.abs(a!.y + a!.height / 2 - (tools!.y + tools!.height / 2))).toBeLessThan(2)
  expect(b!.x).toBeGreaterThan(a!.x + a!.width - 1)
})

test('swapping play and pause never moves or resizes the buttons', async ({ page }) => {
  await page.goto('/')
  const box = (button: Locator) => button.boundingBox()
  const stopped = await box(play(page))
  const stopBox = await box(stop(page))
  const loop = await box(page.getByRole('button', { name: 'Loop' }))

  await play(page).click()
  await expect(pause(page)).toBeVisible()
  expect(await box(pause(page))).toEqual(stopped)
  expect(await box(stop(page))).toEqual(stopBox)
  expect(await box(page.getByRole('button', { name: 'Loop' }))).toEqual(loop)

  await pause(page).click()
  await expect(play(page)).toBeVisible()
  expect(await box(play(page))).toEqual(stopped)
  expect(await box(stop(page))).toEqual(stopBox)

  await stop(page).click()
  await expect(stop(page)).toBeDisabled()
  expect(await box(play(page))).toEqual(stopped)
  expect(await box(stop(page))).toEqual(stopBox)
})
