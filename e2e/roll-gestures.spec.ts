import type { Locator, Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'

async function addTrack(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Module' }).click()
  await page.getByRole('menuitem', { name: 'Add Track' }).click()
  return page.getByRole('grid', { name: /piano roll$/ })
}

const body = { position: { x: 2, y: 2 } }

const centerOf = async (el: Locator) => {
  await el.scrollIntoViewIfNeeded()
  const box = (await el.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test('a click on a note picks it and changes nothing, a click on empty space adds nothing and clears the pick', async ({
  page,
}) => {
  const roll = await addTrack(page)
  const notes = roll.locator('.roll-note')
  const cells = roll.getByRole('gridcell')
  const velocity = page.getByRole('textbox', { name: 'Note velocity' })

  await cells.nth(30).click()
  await expect(notes).toHaveCount(0)
  await cells.first().dblclick()
  await expect(notes).toHaveCount(1)
  await expect(notes.first()).toHaveClass(/picked/)
  const written = (await notes.first().boundingBox())!

  await cells.nth(40).click()
  await expect(notes).toHaveCount(1)
  await expect(notes.first()).not.toHaveClass(/picked/)
  await expect(velocity).toBeDisabled()

  await notes.first().click(body)
  await expect(notes).toHaveCount(1)
  await expect(notes.first()).toHaveClass(/picked/)
  await expect(velocity).toBeEnabled()
  expect(await notes.first().boundingBox()).toEqual(written)
  await cells.nth(41).click()
  await expect(notes.first()).not.toHaveClass(/picked/)
  await notes.first().click(body)
  await expect(notes).toHaveCount(1)
  await expect(notes.first()).toHaveClass(/picked/)
  expect(await notes.first().boundingBox()).toEqual(written)

  await cells.nth(42).click()
  await notes.first().dblclick(body)
  await expect(notes).toHaveCount(0)
  await expect(velocity).toBeDisabled()
})

test('a double click on empty space adds a note one grid cell long, from the grid line at or before the click', async ({
  page,
}) => {
  const roll = await addTrack(page)
  const notes = roll.locator('.roll-note')
  const cells = roll.getByRole('gridcell')
  const spb = Number(await page.locator('.roll-stack').getAttribute('data-steps-per-beat'))

  await cells.nth(5).dblclick()
  await expect(notes).toHaveCount(1)
  await expect(notes.first()).toHaveClass(/picked/)
  const start = Number(await notes.first().getAttribute('data-start'))
  expect(start * spb).toBe(4)
  expect(Number(await notes.first().getAttribute('data-end')) - start).toBe(0.25)

  await cells.nth(60).click()
  await cells.nth(61).click()
  await expect(notes).toHaveCount(1)
})

test('in draw mode a single click adds a note or deletes the one under it, and the edge still resizes', async ({
  page,
}) => {
  const roll = await addTrack(page)
  const notes = roll.locator('.roll-note')
  const cells = roll.getByRole('gridcell')
  const draw = page.getByRole('button', { name: 'Draw mode' })
  await expect(draw).toHaveAttribute('aria-pressed', 'false')

  await draw.click()
  await expect(draw).toHaveAttribute('aria-pressed', 'true')
  await cells.nth(2).click()
  await expect(notes).toHaveCount(1)
  await cells.nth(40).click()
  await expect(notes).toHaveCount(2)

  const handle = notes.first().locator('.roll-note-handle')
  const before = Number(await notes.first().getAttribute('data-end'))
  await handle.scrollIntoViewIfNeeded()
  const h = (await handle.boundingBox())!
  const unit = (await cells.first().boundingBox())!.width
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2)
  await page.mouse.down()
  await page.mouse.move(h.x + h.width / 2 + 2 * unit, h.y + h.height / 2, { steps: 4 })
  await page.mouse.up()
  await expect.poll(async () => Number(await notes.first().getAttribute('data-end'))).toBeGreaterThan(before)
  await expect(notes).toHaveCount(2)

  await notes.first().click(body)
  await expect(notes).toHaveCount(1)
  await notes.first().click(body)
  await expect(notes).toHaveCount(0)

  await draw.click()
  await expect(draw).toHaveAttribute('aria-pressed', 'false')
  await cells.nth(2).click()
  await expect(notes).toHaveCount(0)
})

test('the B key toggles draw mode while the roll has focus', async ({ page }) => {
  const roll = await addTrack(page)
  const draw = page.getByRole('button', { name: 'Draw mode' })
  await roll.getByRole('gridcell').first().focus()
  await page.keyboard.press('b')
  await expect(draw).toHaveAttribute('aria-pressed', 'true')
  await expect(roll).toHaveAttribute('data-draw', 'true')
  await page.keyboard.press('b')
  await expect(draw).toHaveAttribute('aria-pressed', 'false')
  await expect(roll).not.toHaveAttribute('data-draw', /.+/)

  await draw.focus()
  await page.keyboard.press('b')
  await expect(draw).toHaveAttribute('aria-pressed', 'false')
})

test('with the keyboard Enter adds or deletes a note, and Escape clears the pick', async ({ page }) => {
  const roll = await addTrack(page)
  const notes = roll.locator('.roll-note')
  const cell = roll.getByRole('gridcell').first()
  await cell.focus()
  await page.keyboard.press('Enter')
  await expect(notes).toHaveCount(1)
  await expect(notes.first()).toHaveClass(/picked/)
  await page.keyboard.press('Escape')
  await expect(notes.first()).not.toHaveClass(/picked/)
  await roll.locator('[role="gridcell"][aria-selected="true"]').first().focus()
  await page.keyboard.press('Enter')
  await expect(notes).toHaveCount(0)
})

test('a drag across the roll adds and deletes nothing', async ({ page }) => {
  const roll = await addTrack(page)
  const notes = roll.locator('.roll-note')
  const cells = roll.getByRole('gridcell')
  const start = await centerOf(cells.nth(10))
  for (let k = 0; k < 2; k++) {
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(start.x + 30, start.y, { steps: 5 })
    await page.mouse.up()
  }
  await expect(notes).toHaveCount(0)

  await cells.nth(10).dblclick()
  await expect(notes).toHaveCount(1)
  const on = await centerOf(notes.first().locator('.roll-note-bar'))
  for (let k = 0; k < 2; k++) {
    await page.mouse.move(on.x - 1, on.y)
    await page.mouse.down()
    await page.mouse.move(on.x - 1, on.y + 30, { steps: 5 })
    await page.mouse.up()
  }
  await expect(notes).toHaveCount(1)
})

test.describe('on a touch screen', () => {
  test.skip(({ hasTouch }) => !hasTouch, 'taps need a touch screen')

  test('a double tap adds a note and a double tap on a note deletes it, a single tap does neither', async ({
    page,
  }) => {
    const roll = await addTrack(page)
    const notes = roll.locator('.roll-note')
    const cells = roll.getByRole('gridcell')
    const velocity = page.getByRole('textbox', { name: 'Note velocity' })
    const single = await centerOf(cells.nth(30))
    await page.touchscreen.tap(single.x, single.y)
    await expect(notes).toHaveCount(0)

    const cell = await centerOf(cells.nth(6))
    await page.touchscreen.tap(cell.x, cell.y)
    await page.touchscreen.tap(cell.x, cell.y)
    await expect(notes).toHaveCount(1)
    await expect(notes.first()).toHaveClass(/picked/)
    await expect(velocity).toBeEnabled()

    const far = await centerOf(cells.nth(40))
    await page.touchscreen.tap(far.x, far.y)
    await expect(notes.first()).not.toHaveClass(/picked/)

    const on = await centerOf(notes.first().locator('.roll-note-bar'))
    await page.touchscreen.tap(on.x - 4, on.y)
    await expect(notes).toHaveCount(1)
    await expect(notes.first()).toHaveClass(/picked/)
    await page.touchscreen.tap(far.x, far.y)
    await expect(notes.first()).not.toHaveClass(/picked/)
    await page.touchscreen.tap(on.x - 4, on.y)
    await page.touchscreen.tap(on.x - 4, on.y)
    await expect(notes).toHaveCount(0)
  })

  test('panning the roll with a finger adds and deletes nothing, and the page does not zoom', async ({ page }) => {
    const roll = await addTrack(page)
    const notes = roll.locator('.roll-note')
    const scroller = page.locator('.roll-scroll')
    expect(await roll.evaluate((el) => getComputedStyle(el).touchAction)).toBe('manipulation')
    const at = await centerOf(roll.getByRole('gridcell').nth(10))
    const session = await page.context().newCDPSession(page)
    const pan = async (x: number, y: number, distance: number) => {
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      for (let i = 1; i <= 6; i++)
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x + (distance * i) / 6, y }],
        })
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    await pan(at.x, at.y, -120)
    await expect.poll(() => scroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
    await pan(at.x, at.y, -120)
    await expect(notes).toHaveCount(0)

    await roll.getByRole('gridcell').nth(12).dblclick()
    await expect(notes).toHaveCount(1)
    const on = await centerOf(notes.first().locator('.roll-note-bar'))
    await pan(on.x - 2, on.y, 100)
    await pan(on.x - 2, on.y, 100)
    await expect(notes).toHaveCount(1)
  })
})
