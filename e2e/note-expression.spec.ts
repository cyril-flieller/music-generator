import type { Locator, Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'

async function addTrack(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Module' }).click()
  await page.getByRole('menuitem', { name: 'Add Track' }).click()
  return page.getByRole('grid', { name: /piano roll$/ })
}

async function saveAndReopen(page: Page) {
  await page.getByRole('button', { name: 'Save as part' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: /^Back to song/ }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click()
  await page.getByRole('button', { name: 'Expand Piano roll 1' }).click()
  return page.getByRole('grid', { name: /piano roll$/ })
}

const stepsOf = async (roll: Locator) =>
  (await roll.getByRole('gridcell').count()) / (await roll.getByRole('rowheader').count())

const perBeat = async (page: Page) => Number(await page.locator('.roll-stack').getAttribute('data-steps-per-beat'))

const end = async (note: Locator) => Number(await note.getAttribute('data-end'))

test('a note is one bar as long as it is written, with the velocity as its opacity', async ({ page }) => {
  const roll = await addTrack(page)
  const notes = roll.locator('.roll-note')
  const velocity = page.getByRole('textbox', { name: 'Note velocity' })
  await expect(velocity).toBeDisabled()
  await expect(page.getByRole('radiogroup', { name: 'Note articulation' })).toHaveCount(0)

  await roll.getByRole('gridcell').first().dblclick()
  await expect(notes).toHaveCount(1)
  await expect(notes.first()).toHaveClass(/picked/)
  await expect(velocity).toHaveValue('100%')
  await expect(notes.first()).not.toHaveAttribute('data-velocity', /.+/)
  const [written, drawn] = await Promise.all([
    notes.first().boundingBox(),
    notes.first().locator('.roll-note-bar').boundingBox(),
  ])
  expect(drawn!.width).toBe(written!.width)
  expect(await notes.first().evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none')

  await velocity.fill('60')
  await velocity.press('Enter')
  await expect(notes.first()).toHaveAttribute('data-velocity', '0.6')
  await expect
    .poll(() =>
      notes
        .first()
        .locator('.roll-note-bar')
        .evaluate((el) => getComputedStyle(el).opacity),
    )
    .toBe('0.78')
  await velocity.fill('100')
  await velocity.press('Enter')
  await expect(notes.first()).not.toHaveAttribute('data-velocity', /.+/)
})

test('the right edge of a note is dragged to a grid line, with Alt in single steps, and a click on the body leaves it as it is', async ({
  page,
}) => {
  const roll = await addTrack(page)
  const notes = roll.locator('.roll-note')
  const cells = roll.getByRole('gridcell')
  const unit = (await cells.first().boundingBox())!.width
  const steps = await stepsOf(roll)
  const spb = await perBeat(page)
  const step = 1 / spb
  const cell = Number(await page.locator('.roll-stack').getAttribute('data-grid'))
  const grid = cell * step

  await cells.first().dblclick()
  await expect(notes).toHaveCount(1)
  await expect(notes.first()).toHaveAttribute('data-end', String(grid))
  const handle = notes.first().locator('.roll-note-handle')
  expect(await handle.evaluate((el) => getComputedStyle(el).cursor)).toBe('ew-resize')

  const grab = async (by: number) => {
    await handle.scrollIntoViewIfNeeded()
    const h = (await handle.boundingBox())!
    const y = h.y + h.height / 2
    await page.mouse.move(h.x + h.width / 2, y)
    await page.mouse.down()
    await page.mouse.move(h.x + h.width / 2 + by, y, { steps: 5 })
    return page.mouse
  }

  const longer = await grab(2 * cell * unit + unit * 0.3)
  await expect.poll(() => end(notes.first())).toBe(3 * grid)
  await longer.up()
  await expect(notes).toHaveCount(1)
  expect(await end(notes.first())).toBe(3 * grid)
  await expect(notes.first()).toHaveClass(/picked/)

  const shorter = await grab(-10 * cell * unit)
  await expect.poll(() => end(notes.first())).toBe(grid)
  await shorter.up()
  expect(await end(notes.first())).toBe(grid)
  const [box, drawn] = await Promise.all([
    notes.first().boundingBox(),
    notes.first().locator('.roll-note-bar').boundingBox(),
  ])
  expect(drawn!.width).toBe(box!.width)

  await page.keyboard.down('Alt')
  const fine = await grab(unit * 1.3)
  await expect.poll(() => end(notes.first())).toBe(grid + step)
  await fine.up()
  await page.keyboard.up('Alt')
  expect(await end(notes.first())).toBe(grid + step)

  await grab(unit * 0.4).then((mouse) => mouse.up())
  expect(await end(notes.first())).toBe(2 * grid)

  await notes.first().click({ position: { x: 2, y: 2 } })
  await expect(notes).toHaveCount(1)
  expect(await end(notes.first())).toBe(2 * grid)
  await notes.first().dblclick({ position: { x: 2, y: 2 } })
  await expect(notes).toHaveCount(0)

  await cells.nth(steps - spb).dblclick()
  await expect(notes).toHaveCount(1)
  await page.locator('.roll-scroll').evaluate((el) => (el.scrollLeft = el.scrollWidth))
  await grab(1000).then((mouse) => mouse.up())
  await expect.poll(() => end(notes.first())).toBe(steps / spb)
})

test('Shift and the arrow keys resize the picked note by a grid cell, with Alt by a step', async ({ page }) => {
  const roll = await addTrack(page)
  const notes = roll.locator('.roll-note')
  const cells = roll.getByRole('gridcell')
  const spb = await perBeat(page)
  const step = 1 / spb
  const grid = Number(await page.locator('.roll-stack').getAttribute('data-grid')) * step
  const under = roll.locator('[role="gridcell"][aria-selected="true"]').first()
  await cells.first().dblclick()
  await under.focus()
  await page.keyboard.press('Shift+ArrowRight')
  await expect.poll(() => end(notes.first())).toBe(2 * grid)
  await page.keyboard.press('Shift+ArrowRight')
  await expect.poll(() => end(notes.first())).toBe(3 * grid)
  await page.keyboard.press('Shift+ArrowLeft')
  await expect.poll(() => end(notes.first())).toBe(2 * grid)
  await page.keyboard.press('Alt+Shift+ArrowRight')
  await expect.poll(() => end(notes.first())).toBe(2 * grid + step)
  await page.keyboard.press('Shift+ArrowLeft')
  await expect.poll(() => end(notes.first())).toBe(2 * grid)
  await expect(under).toBeFocused()

  const slider = page.locator('.roll-velocity').getByRole('slider').first()
  await slider.focus()
  await page.keyboard.press('Shift+ArrowLeft')
  await page.keyboard.press('Shift+ArrowLeft')
  await expect.poll(() => end(notes.first())).toBe(grid)
  await expect(slider).toBeFocused()
  await page.keyboard.press('Alt+Shift+ArrowRight')
  await expect.poll(() => end(notes.first())).toBe(grid + step)
  const [note, line] = await Promise.all([notes.first().boundingBox(), slider.boundingBox()])
  expect(Math.abs(line!.width - note!.width)).toBeLessThan(1)

  const after = await saveAndReopen(page)
  expect(await end(after.locator('.roll-note').first())).toBe(grid + step)
})

test('the grid is chosen in the More menu, and new notes are one grid cell long and start on a grid line', async ({
  page,
}) => {
  const roll = await addTrack(page)
  const notes = roll.locator('.roll-note')
  const cells = roll.getByRole('gridcell')
  const spb = await perBeat(page)
  expect(spb).toBe(8)
  await expect(page.getByText('New notes', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('radio', { name: '1/16' })).toHaveCount(0)

  const section = page.locator('.section', { has: page.getByRole('heading', { level: 3, name: /^Piano roll/ }) })
  await section.getByRole('button', { name: 'More' }).click()
  const menu = page.getByRole('dialog', { name: 'More' })
  const choice = menu.getByRole('combobox', { name: 'Grid' })
  await expect(choice).toHaveValue('1/16')
  await choice.click()
  await expect(menu.getByRole('option')).toHaveText(['1/4', '1/8', '1/16', '1/32'])
  await menu.getByRole('option', { name: '1/32', exact: true }).click()
  await expect(choice).toHaveValue('1/32')
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(page.locator('.roll-stack')).toHaveAttribute('data-grid', '1')
  expect((await cells.first().boundingBox())!.width).toBeGreaterThanOrEqual(5)

  await cells.nth(3).dblclick()
  await expect(notes).toHaveCount(1)
  await expect(notes.first()).toHaveAttribute('data-start', String(3 / spb))
  await expect(notes.first()).toHaveAttribute('data-end', String(4 / spb))
  const [note, cell] = await Promise.all([notes.first().boundingBox(), cells.nth(3).boundingBox()])
  expect(Math.abs(note!.width - (cell!.width - 2))).toBeLessThan(1)
  await notes.first().dblclick({ position: { x: 1, y: 2 } })
  await expect(notes).toHaveCount(0)

  for (const [label, at, from, to] of [
    ['1/8', 5, 0.5, 1],
    ['1/4', 11, 1, 2],
    ['1/16', 5, 4 / spb, 4 / spb + 0.25],
  ] as const) {
    await section.getByRole('button', { name: 'More' }).click()
    await menu.getByRole('combobox', { name: 'Grid' }).click()
    await menu.getByRole('option', { name: label, exact: true }).click()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await cells.nth(at).dblclick()
    const added = notes.last()
    await expect(added).toHaveAttribute('data-start', String(from))
    await expect(added).toHaveAttribute('data-end', String(to))
    await added.dblclick({ position: { x: 1, y: 2 } })
    await expect(notes).toHaveCount(0)
  }

  await section.getByRole('button', { name: 'More' }).click()
  await menu.getByRole('combobox', { name: 'Grid' }).click()
  await menu.getByRole('option', { name: '1/8', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(page.locator('.roll-stack')).toHaveAttribute('data-grid', String(spb / 2))

  await saveAndReopen(page)
  await expect(page.locator('.roll-stack')).toHaveAttribute('data-grid', String(spb / 2))
  await section.getByRole('button', { name: 'More' }).click()
  await expect(menu.getByRole('combobox', { name: 'Grid' })).toHaveValue('1/8')
})

test.describe('on a touch screen', () => {
  test.skip(({ hasTouch }) => !hasTouch, 'taps need a touch screen')

  test('a double tap adds a note one grid cell long, from the grid line before the tap', async ({ page }) => {
    const roll = await addTrack(page)
    const notes = roll.locator('.roll-note')
    const cells = roll.getByRole('gridcell')
    const spb = await perBeat(page)
    await cells.nth(7).scrollIntoViewIfNeeded()
    const box = (await cells.nth(7).boundingBox())!
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    await expect(notes).toHaveCount(1)
    await expect(notes.first()).toHaveAttribute('data-start', String(6 / spb))
    await expect(notes.first()).toHaveAttribute('data-end', String(6 / spb + 0.25))
  })
})

test('the Legato button stretches the picked note, or every note when none is picked', async ({ page }) => {
  const roll = await addTrack(page)
  const notes = roll.locator('.roll-note')
  const cells = roll.getByRole('gridcell')
  const steps = await stepsOf(roll)
  const spb = await perBeat(page)
  const legato = page.getByRole('button', { name: 'Legato', exact: true })
  const velocity = page.getByRole('textbox', { name: 'Note velocity' })

  for (const beat of [0, 2, 4]) await cells.nth(beat * spb).dblclick()
  await expect(notes).toHaveCount(3)
  await notes.nth(1).click({ position: { x: 2, y: 2 } })
  await expect(notes.nth(1)).toHaveClass(/picked/)
  await legato.click()
  await expect(notes.nth(1)).toHaveAttribute('data-end', '4')
  expect([await end(notes.first()), await end(notes.nth(2))]).toEqual([0.25, 4.25])

  await page.locator('.roll-velocity-label').click()
  await expect(roll.locator('.roll-note.picked')).toHaveCount(0)
  await expect(velocity).toBeDisabled()
  await legato.click()
  await expect(notes.first()).toHaveAttribute('data-end', '2')
  await expect(notes.nth(1)).toHaveAttribute('data-end', '4')
  await expect(notes.nth(2)).toHaveAttribute('data-end', String(steps / spb))
  await legato.click()
  expect([await end(notes.first()), await end(notes.nth(1)), await end(notes.nth(2))]).toEqual([2, 4, steps / spb])

  const after = await saveAndReopen(page)
  const back = after.locator('.roll-note')
  await expect(back).toHaveCount(3)
  expect([await end(back.first()), await end(back.nth(1)), await end(back.nth(2))]).toEqual([2, 4, steps / spb])
})

test('each note has a horizontal velocity line under it, dragged or moved with the keys, and the levels survive a reload', async ({
  page,
}) => {
  const roll = await addTrack(page)
  const notes = roll.locator('.roll-note')
  const lane = page.locator('.roll-velocity')
  const sliders = lane.getByRole('slider')
  const velocity = page.getByRole('textbox', { name: 'Note velocity' })
  await expect(sliders).toHaveCount(0)

  const spb = await perBeat(page)
  for (const beat of [0, 2])
    await roll
      .getByRole('gridcell')
      .nth(beat * spb)
      .dblclick()
  await expect(notes).toHaveCount(2)
  await expect(sliders).toHaveCount(2)
  await expect(sliders.first()).toHaveAccessibleName(/^Velocity of .+, step 1$/)
  await expect(sliders.nth(1)).toHaveAccessibleName(new RegExp(`^Velocity of .+, step ${2 * spb + 1}$`))
  await expect(sliders.first()).toHaveAttribute('aria-valuenow', '100')
  expect((await lane.boundingBox())!.height).toBeLessThanOrEqual(60)

  const level = async (slider: Locator) => Number(await slider.getAttribute('aria-valuenow'))
  await sliders.first().scrollIntoViewIfNeeded()
  const [note, top, laneAtTop] = await Promise.all([
    notes.first().boundingBox(),
    sliders.first().boundingBox(),
    lane.boundingBox(),
  ])
  expect(top!.x).toBeGreaterThanOrEqual(note!.x - 1)
  expect(top!.x + top!.width).toBeLessThanOrEqual(note!.x + note!.width + 1)
  expect(top!.width).toBeGreaterThan(top!.height / 2)
  const dragTo = async (slider: Locator, where: 'half' | 'top') => {
    await lane.scrollIntoViewIfNeeded()
    const [l, line] = await Promise.all([lane.boundingBox(), slider.boundingBox()])
    const at = line!.x + line!.width / 2
    await page.mouse.move(at, line!.y + line!.height / 2)
    await page.mouse.down()
    await page.mouse.move(at, where === 'half' ? l!.y + l!.height * 0.5 : l!.y + 1, { steps: 4 })
    await page.mouse.up()
  }
  await dragTo(sliders.first(), 'half')
  await expect.poll(() => level(sliders.first())).toBeLessThan(100)
  const dragged = await level(sliders.first())
  expect(dragged).toBeGreaterThanOrEqual(44)
  expect(dragged).toBeLessThanOrEqual(56)
  await expect(notes.first()).toHaveAttribute('data-velocity', String(dragged / 100))
  await expect(notes.first()).toHaveClass(/picked/)
  await expect(velocity).toHaveValue(`${dragged}%`)
  const [laneNow, lowered] = await Promise.all([lane.boundingBox(), sliders.first().boundingBox()])
  expect(lowered!.y - laneNow!.y).toBeGreaterThan(top!.y - laneAtTop!.y + 5)
  expect(Math.abs(lowered!.x - top!.x)).toBeLessThan(1)

  await dragTo(sliders.first(), 'top')
  await expect(sliders.first()).toHaveAttribute('aria-valuenow', '100')
  await expect(notes.first()).not.toHaveAttribute('data-velocity', /.+/)
  await dragTo(sliders.first(), 'half')
  await expect.poll(() => level(sliders.first())).toBeLessThan(100)
  const kept = await level(sliders.first())

  await sliders.nth(1).focus()
  await expect(notes.nth(1)).toHaveClass(/picked/)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(sliders.nth(1)).toHaveAttribute('aria-valuenow', '90')
  await expect(notes.nth(1)).toHaveAttribute('data-velocity', '0.9')
  await expect(velocity).toHaveValue('90%')
  await page.keyboard.press('Home')
  await expect(sliders.nth(1)).toHaveAttribute('aria-valuenow', '1')
  await page.keyboard.press('End')
  await expect(sliders.nth(1)).toHaveAttribute('aria-valuenow', '100')
  await expect(notes.nth(1)).not.toHaveAttribute('data-velocity', /.+/)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('PageDown')
  await expect(sliders.nth(1)).toHaveAttribute('aria-valuenow', '85')

  await page.keyboard.press('ArrowLeft')
  await expect(sliders.first()).toBeFocused()
  await expect(notes.first()).toHaveClass(/picked/)
  await expect(notes.nth(1)).not.toHaveClass(/picked/)

  const after = await saveAndReopen(page)
  const back = page.locator('.roll-velocity').getByRole('slider')
  await expect(back).toHaveCount(2)
  await expect(back.first()).toHaveAttribute('aria-valuenow', String(kept))
  await expect(back.nth(1)).toHaveAttribute('aria-valuenow', '85')
  await expect(after.locator('.roll-note').first()).toHaveAttribute('data-velocity', String(kept / 100))
  await expect(after.locator('.roll-note').nth(1)).toHaveAttribute('data-velocity', '0.85')
})

test('lines of notes that overlap stay draggable one by one', async ({ page }) => {
  const roll = await addTrack(page)
  const cells = roll.getByRole('gridcell')
  const sliders = page.locator('.roll-velocity').getByRole('slider')
  const steps = await stepsOf(roll)
  await cells.nth(0).dblclick()
  await cells.nth(steps * 3).dblclick()
  await expect(sliders).toHaveCount(2)
  await sliders.first().scrollIntoViewIfNeeded()
  const lane = (await page.locator('.roll-velocity').boundingBox())!
  const [a, b] = await Promise.all([sliders.nth(0).boundingBox(), sliders.nth(1).boundingBox()])
  expect(Math.abs(a!.x - b!.x)).toBeLessThan(1)
  const x = a!.x + a!.width / 2
  await page.mouse.move(x, a!.y + a!.height / 2)
  await page.mouse.down()
  await page.mouse.move(x, lane.y + lane.height - 4, { steps: 4 })
  await page.mouse.up()
  const levels = await sliders.evaluateAll((els) => els.map((el) => el.getAttribute('aria-valuenow')))
  expect(levels.filter((l) => l === '100')).toHaveLength(1)
  const low = (await sliders.evaluateAll((els) => els.map((el) => el.getAttribute('aria-valuenow')))).findIndex(
    (l) => l !== '100',
  )
  const other = sliders.nth(low === 0 ? 1 : 0)
  const box = (await other.boundingBox())!
  await page.mouse.move(x, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(x, lane.y + lane.height * 0.5, { steps: 4 })
  await page.mouse.up()
  await expect.poll(() => other.getAttribute('aria-valuenow')).not.toBe('100')
})

test('every velocity bar sits under its note, at any scroll position, and the lane adds no scrollbar', async ({
  page,
}) => {
  const roll = await addTrack(page)
  const notes = roll.locator('.roll-note')
  const sliders = page.locator('.roll-velocity').getByRole('slider')
  const cells = roll.getByRole('gridcell')
  const steps = await stepsOf(roll)
  const spb = await perBeat(page)
  const at = [0, 5, Math.floor(steps / 2), steps - spb / 2]
  for (const step of at) await cells.nth(step).dblclick()
  await expect(notes).toHaveCount(at.length)
  await expect(sliders).toHaveCount(at.length)

  const under = async (k: number) => {
    const [note, slider] = await Promise.all([notes.nth(k).boundingBox(), sliders.nth(k).boundingBox()])
    const center = slider!.x + slider!.width / 2
    expect(center, `bar ${k} under its note`).toBeGreaterThanOrEqual(note!.x)
    expect(center, `bar ${k} under its note`).toBeLessThanOrEqual(note!.x + note!.width)
  }
  for (const k of at.keys()) {
    await notes.nth(k).scrollIntoViewIfNeeded()
    await under(k)
  }
  const scroller = page.locator('.roll-scroll')
  for (const edge of ['end', 'start', 'middle'] as const) {
    await scroller.evaluate((el, to) => {
      el.scrollLeft = to === 'end' ? el.scrollWidth : to === 'start' ? 0 : el.scrollWidth / 2
    }, edge)
    for (const k of at.keys()) {
      const [note, slider] = await Promise.all([notes.nth(k).boundingBox(), sliders.nth(k).boundingBox()])
      const center = slider!.x + slider!.width / 2
      expect(center, `bar ${k} after scrolling to the ${edge}`).toBeGreaterThanOrEqual(note!.x)
      expect(center, `bar ${k} after scrolling to the ${edge}`).toBeLessThanOrEqual(note!.x + note!.width)
    }
  }

  const [lane, grid] = await Promise.all([page.locator('.roll-velocity').boundingBox(), roll.boundingBox()])
  expect(Math.abs(lane!.x - grid!.x)).toBeLessThan(1)
  expect(Math.abs(lane!.width - grid!.width)).toBeLessThan(1)
  const own = await page.locator('.roll-velocity, .roll-stack').evaluateAll((els) =>
    els.map((el) => {
      const style = getComputedStyle(el)
      return {
        overflow: [style.overflowX, style.overflowY],
        wide: el.scrollWidth > el.clientWidth,
        tall: el.scrollHeight > el.clientHeight,
      }
    }),
  )
  for (const one of own) {
    expect(one.overflow).not.toContain('auto')
    expect(one.overflow).not.toContain('scroll')
    expect(one.wide).toBe(false)
    expect(one.tall).toBe(false)
  }

  const roomy = await scroller.evaluate(
    (el) => matchMedia('(pointer: coarse)').matches || el.scrollHeight <= el.clientHeight,
  )
  expect(roomy, 'the roll scrolls vertically only where its own height limit asks for it').toBe(true)
})

test('the buttons of the roll toolbar are all the same height', async ({ page }) => {
  await addTrack(page)
  const toolbar = page.locator('.track-toolbar')
  const controls = [
    toolbar.getByRole('button', { name: 'Draw mode' }),
    toolbar.locator('.info-icon'),
    toolbar.getByRole('textbox', { name: 'Note velocity' }),
    toolbar.getByRole('button', { name: 'Legato' }),
    page.locator('.section', { has: toolbar }).getByRole('button', { name: 'More' }),
  ]
  const heights = await Promise.all(controls.map(async (c) => (await c.boundingBox())!.height))
  for (const h of heights) expect(h).toBeCloseTo(heights[0], 0)
})

test('a note out of the scale is hollow with a solid edge', async ({ page }) => {
  const roll = await addTrack(page)
  const rows = roll.getByRole('row')
  const out = roll.locator('.roll-note[data-tone="out"]')
  for (let i = 0; i < (await rows.count()) && (await out.count()) === 0; i++) {
    const cell = rows.nth(i).getByRole('gridcell').first()
    if ((await cell.count()) === 0) continue
    await cell.dblclick()
    await page.keyboard.press('Escape')
  }
  const bar = out.first().locator('.roll-note-bar')
  await expect(bar).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(bar).toHaveCSS('outline-style', 'none')
  expect(await bar.evaluate((b) => getComputedStyle(b).boxShadow)).toMatch(/inset/)
})
