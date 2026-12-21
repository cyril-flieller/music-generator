import type { Locator, Page } from '@playwright/test'
import { expect, openSettings, test } from './fixtures.ts'

interface Box {
  left: number
  right: number
  top: number
}

const boxes = (items: Locator): Promise<Box[]> =>
  items.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect()
      return { left: r.left, right: r.right, top: r.top }
    }),
  )

const clipped = (items: Locator) =>
  items.evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent))

const rowCount = (found: Box[]) => new Set(found.map((b) => Math.round(b.top))).size
const lefts = (found: Box[]) => found.map((b) => Math.round(b.left))

async function loadMichao(page: Page, part: string) {
  await page.goto('/')
  await openSettings(page)
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'La jument de Michao' }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page
    .getByRole('list', { name: /^Parts, / })
    .getByRole('listitem')
    .filter({ hasText: part })
    .click()
  await expect(page.getByRole('textbox', { name: 'Number of chords' })).toHaveValue('16')
}

async function collapseAll(page: Page) {
  const open = page.getByRole('button', { name: /^Collapse / })
  while (await open.count()) await open.first().click()
}

const module = (page: Page, name: string) =>
  page.locator('.module-compact', { has: page.getByRole('heading', { name, level: 3, exact: true }) })

async function insideViewport(page: Page, found: Box[]) {
  const width = page.viewportSize()!.width
  for (const b of found) {
    expect(b.left).toBeGreaterThanOrEqual(0)
    expect(b.right).toBeLessThanOrEqual(width)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
}

test('a part card wraps 16 chords into two rows of whole bars', async ({ page }) => {
  await page.goto('/')
  await openSettings(page)
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'La jument de Michao' }).click()
  await page.getByRole('button', { name: 'Settings' }).click()

  const card = page.locator('.part-card', { has: page.getByRole('button', { name: 'Rename Nine years' }) })
  const list = card.getByRole('list', { name: 'Chords' })
  const chips = await boxes(list.getByRole('listitem'))
  expect(chips).toHaveLength(16)
  expect(rowCount(chips)).toBe(2)
  await insideViewport(page, chips)
  expect(await list.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  expect(lefts(chips.slice(0, 8))).toEqual(lefts(chips.slice(8)))
  expect(await clipped(list.getByRole('listitem'))).toEqual([])

  const short = page.locator('.part-card', { has: page.getByRole('button', { name: 'Rename End' }) })
  expect(rowCount(await boxes(short.getByRole('list', { name: 'Chords' }).getByRole('listitem')))).toBe(1)
})

async function setChords(page: Page, count: number) {
  const field = page.getByRole('textbox', { name: 'Number of chords' })
  await field.fill(String(count))
  await field.blur()
  await expect(page.getByRole('button', { name: 'Chord options' })).toHaveCount(count)
}

async function setChanges(page: Page, option: string) {
  const chords = page.locator('.section', { has: page.getByRole('heading', { name: 'Chords', level: 3 }) })
  await chords.getByRole('button', { name: 'More' }).click()
  await page.getByRole('combobox', { name: 'Chord changes', exact: true }).click()
  await page.getByRole('option', { name: option }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('combobox', { name: 'Chord changes', exact: true })).toHaveCount(0)
}

const MODULES = ['Chords', 'Drums', 'Bass', 'Drone', 'Bagpipe', 'Voice']

const heights = (page: Page) =>
  Promise.all(MODULES.map(async (name) => (await module(page, name).boundingBox())!.height))

const chipsOf = (page: Page) => module(page, 'Chords').locator('.module-summary .cs-chord')

function expectSameBoxes(found: Box[], expected: Box[], what: string) {
  expect(found, what).toHaveLength(expected.length)
  found.forEach((b, i) => {
    expect(Math.abs(b.left - expected[i].left), `${what}, chord ${i + 1}, left`).toBeLessThanOrEqual(1)
    expect(Math.abs(b.right - expected[i].right), `${what}, chord ${i + 1}, right`).toBeLessThanOrEqual(1)
    expect(Math.abs(b.top - expected[i].top), `${what}, chord ${i + 1}, top`).toBeLessThanOrEqual(1)
  })
}

function expectSameHeights(found: number[], expected: number[], what: string) {
  found.forEach((h, i) => expect(Math.abs(h - expected[i]), `${MODULES[i]} ${what}`).toBeLessThanOrEqual(1))
  expect(
    Math.max(...found) - Math.min(...found),
    `every module has the height of the others, ${what}`,
  ).toBeLessThanOrEqual(1)
}

// What each collapsed module shows on its second line while stopped: the notes it plays, or the hits of its drum voices.
const NOTES: Record<string, RegExp> = {
  Drums: /^BD/,
  Bass: /[A-G][♯♭]?\d/,
  Drone: /[A-G][♯♭]?\d/,
  Bagpipe: /[A-G][♯♭]?\d/,
  Voice: /[A-G][♯♭]?\d/,
}

// Chips of one row never run into the next one.
function expectNoOverlap(found: Box[]) {
  found.slice(1).forEach((b, i) => {
    if (Math.round(b.top) === Math.round(found[i].top))
      expect(b.left, `chord ${i + 2}`).toBeGreaterThanOrEqual(found[i].right - 0.5)
  })
}

const stackOf = (page: Page, name: string) => module(page, name).locator('.module-summary .cs-stack')

// What is on top at the right edge of an item, where the next one covers it.
const onTop = (item: Locator) =>
  item.evaluate((el) => {
    const li = el.closest('.cs-stack-item')!
    const r = li.getBoundingClientRect()
    return document.elementFromPoint(r.right - 3, r.top + r.height / 2)?.closest('.cs-stack-item') === li
  })

const CASES: { name: string; count: number; rows: number; regime: string; changes?: string }[] = [
  { name: '4 chords', count: 4, rows: 1, regime: '' },
  { name: '8 chords', count: 8, rows: 1, regime: '' },
  { name: '9 chords', count: 9, rows: 2, regime: '' },
  { name: '16 chords', count: 16, rows: 2, regime: '' },
  { name: '16 chords of mixed lengths', count: 16, rows: 2, regime: '', changes: 'Long-short (6+2)' },
]

for (const { name, count, rows, regime, changes } of CASES) {
  test(`${name}: every module is two lines, stopped or playing`, async ({ page }) => {
    await loadMichao(page, 'Winter')
    if (count !== 16) await setChords(page, count)
    if (changes) await setChanges(page, changes)
    await collapseAll(page)

    const chips = chipsOf(page)
    await expect(chips).toHaveCount(count)
    const stopped = await boxes(chips)
    const before = await heights(page)
    expectSameHeights(before, before, 'stopped')
    expect(before[0], 'two lines of 36px and what is around them').toBeLessThan(150)

    expect(rowCount(stopped), 'every chord on one line').toBe(1)
    await insideViewport(page, stopped)
    const [frame] = await boxes(module(page, 'Chords').locator('.module-summary'))
    expect(Math.min(...stopped.map((b) => b.left))).toBeGreaterThanOrEqual(frame.left - 0.5)
    expect(Math.max(...stopped.map((b) => b.right))).toBeLessThanOrEqual(frame.right + 0.5)
    await expect(module(page, 'Chords').locator('.cs-opt').first()).toBeVisible()

    const row = stackOf(page, 'Chords')
    const wide = page.viewportSize()!.width >= 1000
    const mode = await row.getAttribute('data-regime')
    if (wide && count <= 4) expect(mode, 'room for a few chords on a wide screen').not.toBe('stacked')
    if (mode === 'stacked') {
      const narrowest = await row.evaluate((list) =>
        Math.max(
          ...[...list.querySelectorAll('.cs-chord')].map((chip) =>
            [...chip.querySelectorAll('.chord-chip-symbol, .chord-chip-degree')].reduce(
              (sum, el) => sum + el.getBoundingClientRect().width,
              7,
            ),
          ),
        ),
      )
      const room = await row.evaluate((list) => list.clientWidth)
      expect(
        count * narrowest + (count - 1) * 4,
        'stacked only when the widest chord, side by side, is too many',
      ).toBeGreaterThan(room)
    }
    if (!wide && count >= 9) expect(mode, 'too many chords for a phone line').toBe('stacked')
    if (regime) expect(mode).toBe(regime)
    if (mode === 'stacked') {
      stopped
        .slice(1)
        .forEach((b, i) =>
          expect(b.left - stopped[i].left, `chord ${i + 1} stays in sight`).toBeGreaterThanOrEqual(13.5),
        )
      if ((await row.getAttribute('data-overlap')) === 'true')
        expect(stopped[1].left, 'a stacked chord covers the one before').toBeLessThan(stopped[0].right)
      else expectNoOverlap(stopped)
    } else expectNoOverlap(stopped)
    for (const degree of await chips.locator('.chord-chip-degree').all()) await expect(degree).toBeVisible()

    for (const [other, text] of Object.entries(NOTES)) {
      const item = module(page, other)
      await expect(item.locator('.cs-opt').first(), `${other} options line`).toBeVisible()
      await expect(item.locator('.cs-tags'), `${other} notes line`).toHaveText(text)
      await expect(item.locator('.cs-rows'), `${other} draws no strip while stopped`).toHaveCount(0)
      const tags = await boxes(item.locator('.cs-tag'))
      expect(rowCount(tags)).toBe(1)
      await insideViewport(page, tags)
      for (const tag of await item.locator('.cs-tag').all())
        expect(await tag.evaluate((el) => getComputedStyle(el).backgroundColor), `${other} tag color`).not.toBe(
          'rgba(0, 0, 0, 0)',
        )
    }

    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await expect(module(page, 'Chords').locator('.cs-chord.active')).toHaveCount(1)
    await expect(module(page, 'Chords').locator('.cs-opt')).toHaveCount(0)
    const playing = await boxes(chips)
    expect(rowCount(playing), 'one row up to 8 chords, two above').toBe(rows)
    expectNoOverlap(playing)
    await insideViewport(page, playing)
    expectSameHeights(await heights(page), before, 'playing')
    for (const other of Object.keys(NOTES)) {
      await expect(module(page, other).locator('.cs-rows').first(), `${other} strip`).toBeVisible()
      await expect(module(page, other).locator('.cs-tags')).toHaveCount(0)
    }

    await page.getByRole('button', { name: 'Stop', exact: true }).first().click()
    await expect(module(page, 'Chords').locator('.cs-opt').first()).toBeVisible()
    expectSameBoxes(await boxes(chips), stopped, 'stopped again')
    expectSameHeights(await heights(page), before, 'stopped again')
  })
}

test('a covered chord comes to the front on hover and on focus, and a tap hits the one it lands on', async ({
  page,
}, info) => {
  await loadMichao(page, 'Winter')
  await collapseAll(page)
  test.skip(page.viewportSize()!.width >= 1000, 'the chords only stack on a phone')
  const chips = chipsOf(page)
  await expect(stackOf(page, 'Chords')).toHaveAttribute('data-overlap', 'true')

  const chip = chips.nth(3)
  expect(await onTop(chip)).toBe(false)
  await chip.hover({ position: { x: 4, y: 10 } })
  expect(await onTop(chip)).toBe(true)
  await page.mouse.move(0, 0)
  expect(await onTop(chip)).toBe(false)
  await chip.getByRole('button').focus()
  expect(await onTop(chip)).toBe(true)
  await chips.nth(6).getByRole('button').focus()
  expect(await onTop(chip)).toBe(false)
  expect(await onTop(chips.nth(6))).toBe(true)

  const locked = module(page, 'Chords').locator('.cs-chord-btn[aria-pressed="true"]')
  const target = chips.nth(11)
  await (info.project.name === 'dark-375' ? target.tap({ position: { x: 4, y: 10 } }) : target.click())
  await expect(locked).toHaveCount(1)
  await expect(target.getByRole('button')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Expand Chords' })).toBeVisible()
})

test('the compact chords appear as the playhead reaches them and keep their place', async ({ page }) => {
  await loadMichao(page, 'Winter')
  await collapseAll(page)
  const chips = module(page, 'Chords').locator('.cs-chord.cs-reveal')
  await expect(chips).toHaveCount(0)
  const stopped = await boxes(chipsOf(page))

  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(chips.first()).toBeAttached()
  const placed = await boxes(chips)
  expect(placed).toHaveLength(16)

  const read = () =>
    chips.evaluateAll((els) =>
      els.map((el) => ({
        start: Number((el as HTMLElement).dataset.start),
        on: el.classList.contains('on'),
        opacity: Number(getComputedStyle(el).opacity),
      })),
    )
  await expect
    .poll(async () => {
      const all = await read()
      const lit = all.filter((n) => n.on)
      const coming = all.filter((n) => !n.on)
      return (
        lit.length > 0 &&
        coming.length > 0 &&
        Math.max(...lit.map((n) => n.start)) <= Math.min(...coming.map((n) => n.start)) &&
        coming.every((n) => n.opacity < 1) &&
        lit.every((n) => n.opacity > 0)
      )
    })
    .toBe(true)

  const count = async () => (await read()).filter((n) => n.on).length
  const first = await count()
  await expect.poll(count).not.toBe(first)

  const locked = module(page, 'Chords').locator('.cs-chord-btn[aria-pressed="true"]')
  await expect(locked).toHaveCount(0)
  const reached = chips.first().getByRole('button')
  await reached.click()
  await expect(locked).toHaveCount(1)
  await reached.click()
  await expect(locked).toHaveCount(0)
  await expect(module(page, 'Chords')).toBeVisible()

  const last = chips.last()
  await expect(last).not.toHaveClass(/\bon\b/)
  await expect(last.getByRole('button', { includeHidden: true })).toBeDisabled()
  await expect(last).toHaveAttribute('aria-hidden', 'true')
  await expect(last.getByRole('button', { includeHidden: true })).toHaveAttribute('tabindex', '-1')
  await last.scrollIntoViewIfNeeded()
  const at = (await last.boundingBox())!
  await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2)
  await expect(
    module(page, 'Chords'),
    'a click on a chord not reached yet is a click on the empty strip: it expands',
  ).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Collapse Chords' })).toBeVisible()
  await page.getByRole('button', { name: 'Collapse Chords' }).click()
  await expect(module(page, 'Chords')).toBeVisible()
  await expect(locked, 'the click locked nothing').toHaveCount(0)
  expectSameBoxes(await boxes(chips), placed, 'the chords stay where they are while they appear')

  await page.getByRole('button', { name: 'Stop', exact: true }).first().click()
  await expect(module(page, 'Chords').locator('.cs-opt').first()).toBeVisible()
  expectSameBoxes(await boxes(chipsOf(page)), stopped, 'stopped again')
})

test('the raise does not animate when motion is reduced', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await loadMichao(page, 'Winter')
  await collapseAll(page)
  const duration = await chipsOf(page)
    .first()
    .evaluate((el) => getComputedStyle(el).transitionDuration)
  expect(duration.split(',').every((d) => d.trim() === '0s')).toBe(true)
})

test('the notes of the other modules are colored like the notes elsewhere, by key', async ({ page }) => {
  await loadMichao(page, 'Winter')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByText('By key', { exact: true }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  const legend = await page
    .locator('.legend-item')
    .evaluateAll((items) =>
      items.map((el) => [el.textContent?.replace(/^\d+/, '') ?? '', el.getAttribute('data-tone')]),
    )
  expect(legend.length).toBeGreaterThan(5)
  await collapseAll(page)

  let checked = 0
  for (const other of ['Bass', 'Drone', 'Bagpipe', 'Voice']) {
    const tags = await module(page, other)
      .locator('.cs-tag')
      .evaluateAll((els) =>
        els.map((el) => [el.textContent ?? '', el.getAttribute('data-tone') ?? ''] as [string, string]),
      )
    for (const [text, tone] of tags) {
      const note = legend.find(([name]) => name === text.replace(/\d+$/, ''))
      if (note) {
        expect(tone, `${other} ${text}`).toBe(note[1])
        checked += 1
      } else expect(tone, `${other} ${text} is out of the key`).toBe('out')
    }
  }
  expect(checked).toBeGreaterThan(4)
})

test('the two lines of a module sit in the middle of it, the short ones too', async ({ page }) => {
  await loadMichao(page, 'Winter')
  await page.getByRole('button', { name: 'Module' }).click()
  await page.getByRole('menuitem', { name: 'Add Melody' }).click()
  await collapseAll(page)

  const centerY = async (item: Locator) => {
    const box = (await item.boundingBox())!
    return box.y + box.height / 2
  }
  const near = async (item: Locator, other: Locator, what: string) =>
    expect(Math.abs((await centerY(item)) - (await centerY(other))), what).toBeLessThanOrEqual(1)

  const tall = (await module(page, 'Chords').boundingBox())!.height
  for (const name of ['Chords', 'Melody', 'Drums', 'Bass']) {
    const item = module(page, name)
    expect(Math.abs((await item.boundingBox())!.height - tall), `${name} is as tall as the others`).toBeLessThanOrEqual(
      1,
    )
    const lines = item.locator('.cs-frame-line')
    await expect(lines).toHaveCount(2)
    await near(lines.nth(0).locator('.cs-options'), lines.nth(0), `${name} options in their line`)
    await near(lines.nth(1).locator('.cs-stack'), lines.nth(1), `${name} content in its line`)
    if (page.viewportSize()!.width >= 1000) await near(item.locator('.cs-frame'), item, `${name} lines in the module`)
  }
  await expect(module(page, 'Melody').locator('.cs-tags')).toHaveText(/^([A-G][♯♭]?){5,}$/)
})

test('the strips of a playing scene wrap the same way and keep their bars under each other', async ({ page }) => {
  await loadMichao(page, 'Winter')
  await collapseAll(page)
  await page.getByRole('button', { name: 'Play', exact: true }).click()

  const columns = async (name: string) => {
    const strip = module(page, name).locator('.module-summary .cs-chords:not(.cs-drone)')
    await expect(strip).toHaveCount(2)
    const found = await boxes(strip.locator('> li'))
    expect(found).toHaveLength(16)
    expect(rowCount(found)).toBe(2)
    expect(lefts(found.slice(0, 8))).toEqual(lefts(found.slice(8)))
    await insideViewport(page, found)
    return found
  }
  const chords = await columns('Chords')
  expect(await clipped(module(page, 'Chords').locator('.cs-chord, .cs-chord-btn'))).toEqual([])
  for (const name of ['Drums', 'Bass', 'Bagpipe', 'Voice']) {
    const found = await columns(name)
    found.forEach((b, i) => {
      expect(b.left, `${name}, chord ${i + 1}, left`).toBeCloseTo(chords[i].left, 0)
      expect(b.right, `${name}, chord ${i + 1}, right`).toBeCloseTo(chords[i].right, 0)
    })
  }

  const drone = module(page, 'Drone').locator('.module-summary .cs-drone')
  await expect(drone).toHaveCount(2)
  await insideViewport(page, await boxes(drone))
})

test('the drone voice lanes wrap with the chords and keep the voices on the left', async ({ page }) => {
  await loadMichao(page, 'Winter')
  await collapseAll(page)
  await page.getByRole('button', { name: 'Expand Drone' }).click()
  const notes = page.getByRole('tab', { name: 'Notes' })
  if (await notes.count()) await notes.click()

  const lanes = page.getByRole('group', { name: 'Voice notes' })
  const heads = lanes.locator('.drone-lane-head')
  await expect(heads).toHaveCount(2)
  const found = await boxes(heads.locator('> li'))
  expect(found).toHaveLength(16)
  expect(rowCount(found)).toBe(2)
  expect(lefts(found.slice(0, 8))).toEqual(lefts(found.slice(8)))
  await insideViewport(page, found)
  await expect(lanes.getByRole('switch', { name: 'Voice 1' })).toHaveCount(1)
  await expect(lanes.getByRole('list', { name: 'Voice 1 notes', exact: true })).toHaveCount(1)
  await expect(lanes.getByRole('list', { name: 'Voice 1 notes, row 2', exact: true })).toHaveCount(1)
})

test('the chips of the second line have one height and one middle, whatever module they are in', async ({ page }) => {
  await loadMichao(page, 'Winter')
  await collapseAll(page)
  const found: { name: string; height: number; middle: number; chips: number }[] = []
  for (const name of MODULES) {
    const item = module(page, name)
    const chips = item.locator('.cs-stack .cs-chord, .cs-stack .cs-tag')
    await expect(chips.first(), `${name} has chips`).toBeVisible()
    const top = (await item.boundingBox())!.y
    const sized = await chips.evaluateAll((els, from) => {
      const rects = els.map((el) => el.getBoundingClientRect())
      return {
        heights: rects.map((r) => r.height),
        middles: rects.map((r) => r.top + r.height / 2 - from),
      }
    }, top)
    sized.heights.forEach((h) => found.push({ name, height: h, middle: 0, chips: 0 }))
    sized.middles.forEach((m, i) => (found[found.length - sized.middles.length + i].middle = m))
  }
  const heights = found.map((f) => f.height)
  expect(Math.max(...heights) - Math.min(...heights), 'one height for every chip').toBeLessThanOrEqual(1)
  const middles = found.map((f) => f.middle)
  expect(Math.max(...middles) - Math.min(...middles), 'one middle for every chip').toBeLessThanOrEqual(1)
  expect(new Set(found.map((f) => f.name)).size).toBe(MODULES.length)
})
