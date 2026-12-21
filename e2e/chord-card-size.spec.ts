import type { Locator, Page } from '@playwright/test'
import { expect, openSettings, test } from './fixtures.ts'

const sizes = (cards: Locator) =>
  cards.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect()
      return [Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]
    }),
  )

async function setView(page: Page, view: 'Piano' | 'Guitar' | 'Both') {
  await openSettings(page)
  await page.locator('.settings-panel').getByText(view, { exact: true }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
}

async function setChords(page: Page, count: number) {
  const field = page.getByRole('textbox', { name: 'Number of chords' })
  await field.fill(String(count))
  await field.blur()
  await expect(page.getByRole('button', { name: 'Chord options' })).toHaveCount(count)
}

// Alterations that make the longest names and the most buttons: a flat or sharp root, a quality, the last type.
async function vary(page: Page, index: number) {
  const card = page.locator('.chord-card').nth(index)
  await card.getByRole('button', { name: 'Chord options' }).click()
  const options = card.getByRole('group', { name: /options$/ })
  const pick = [
    () => options.getByRole('button', { name: 'Flat root' }).click(),
    () => options.getByRole('group', { name: 'Chord quality' }).getByRole('button', { name: 'Dim' }).click(),
    () => options.getByRole('group', { name: 'Chord type' }).getByRole('button').last().click(),
  ]
  const [flat, dim, type] = pick
  if (index % 3 === 0) await flat()
  if (index % 3 === 1) {
    await options.getByRole('button', { name: 'Sharp root' }).click()
    await options.getByRole('group', { name: 'Chord quality' }).getByRole('button', { name: 'Aug' }).click()
  }
  if (index % 3 === 2) {
    await dim()
    await type()
  }
  await card.getByRole('button', { name: 'Close options' }).click()
}

for (const view of ['Both', 'Piano', 'Guitar'] as const) {
  for (const count of [4, 16]) {
    test(`a chord card keeps its size when its options open, ${view} view, ${count} chords`, async ({ page }) => {
      await page.goto('/')
      if (view !== 'Both') await setView(page, view)
      if (count !== 4) await setChords(page, count)
      const cards = page.locator('.chord-card')
      await expect(cards).toHaveCount(count)
      for (const index of [0, 1, 2, 3]) await vary(page, index)

      const closed = await sizes(cards)
      for (const index of [0, 1, 2, count - 1]) {
        const card = cards.nth(index)
        await card.getByRole('button', { name: 'Chord options' }).click()
        await expect(card.getByRole('group', { name: /options$/ })).toBeVisible()
        expect(await sizes(cards), `card ${index + 1} open`).toEqual(closed)

        const options = card.getByRole('group', { name: /options$/ })
        await options.getByRole('button', { name: 'Natural root' }).click()
        await options.getByRole('group', { name: 'Chord quality' }).getByRole('button', { name: 'Minor' }).click()
        await options.getByRole('group', { name: 'Chord type' }).getByRole('button').nth(1).click()
        const dynamic = options.getByRole('textbox', { name: 'Chord dynamic' })
        await dynamic.fill('45')
        await dynamic.press('Enter')
        const open = await sizes(cards)
        expect(
          open.map((s) => s[0]),
          `card ${index + 1} width after toggling`,
        ).toEqual(closed.map((s) => s[0]))

        await card.getByRole('button', { name: 'Close options' }).click()
        const after = await sizes(cards)
        expect(open, `card ${index + 1} toggled, closed or open`).toEqual(after)
        closed.splice(0, closed.length, ...after)
      }
    })
  }
}

// Every control of the options sits inside the card and none of them covers another.
const fit = (card: Locator) =>
  card.evaluate((el) => {
    const frame = el.getBoundingClientRect()
    const controls = [
      ...el.querySelectorAll(
        '.card-options button:not(.mantine-NumberInput-control), .card-options input:not([type="hidden"])',
      ),
    ]
      .map((c) => ({ name: c.getAttribute('aria-label') ?? c.textContent ?? '', r: c.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0)
    const outside = controls.filter(
      ({ r }) => r.left < frame.left || r.right > frame.right || r.top < frame.top || r.bottom > frame.bottom,
    )
    const overlaps: string[] = []
    controls.forEach((a, i) =>
      controls.slice(i + 1).forEach((b) => {
        const across = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left)
        const down = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)
        if (across > 0.5 && down > 0.5) overlaps.push(`${a.name} / ${b.name}`)
      }),
    )
    const clipped = [...el.querySelectorAll('.card-options .mantine-Button-label')]
      .filter((l) => l.scrollWidth > l.clientWidth)
      .map((l) => l.textContent)
    const smallest = Math.min(...controls.map(({ r }) => Math.min(r.width, r.height)))
    return { outside: outside.map((c) => c.name), overlaps, clipped, smallest, count: controls.length }
  })

for (const view of ['Both', 'Piano', 'Guitar'] as const) {
  test(`the options of a chord card fit in it, ${view} view`, async ({ page }) => {
    await page.goto('/')
    if (view !== 'Both') await setView(page, view)
    const cards = page.locator('.chord-card')
    for (const index of [0, 1, 2, 3]) {
      const card = cards.nth(index)
      await card.getByRole('button', { name: 'Chord options' }).click()
      const options = card.getByRole('group', { name: /options$/ })
      await expect(options).toBeVisible()
      await options
        .getByRole('button', { name: ['Flat root', 'Sharp root', 'Natural root', 'Flat root'][index] })
        .click()
      await options.getByRole('group', { name: 'Chord type' }).getByRole('button').last().click()
      const { outside, overlaps, clipped, smallest, count } = await fit(card)
      expect(count, `card ${index + 1} controls`).toBeGreaterThan(15)
      expect(outside, `card ${index + 1} controls outside the card`).toEqual([])
      expect(overlaps, `card ${index + 1} controls that overlap`).toEqual([])
      expect(clipped, `card ${index + 1} clipped labels`).toEqual([])
      expect(smallest, `card ${index + 1} smallest control`).toBeGreaterThanOrEqual(24)
      await card.getByRole('button', { name: 'Close options' }).click()
    }
  })
}

test('a chord has no tie control, on its card or in its options', async ({ page }) => {
  await page.goto('/')
  const card = page.locator('.chord-card').nth(0)
  await card.getByRole('button', { name: 'Chord options' }).click()
  await expect(card.getByRole('group', { name: /options$/ })).toBeVisible()
  await expect(page.getByText(/tie/i)).toHaveCount(0)
  await expect(page.getByRole('switch')).toHaveCount(0)
  await expect(card.locator('.card-tie')).toHaveCount(0)
  await expect(card).not.toHaveAttribute('aria-label', /tied/)
  await expect(card.getByRole('textbox', { name: 'Chord dynamic' })).toBeVisible()
})

// Position inside the card, taken in one go so a lift of the card between two measures does not count.
const at = (item: Locator) =>
  item.evaluate((el) => {
    const c = el.closest('.chord-card')!.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    return { x: r.x - c.x, y: r.y - c.y, width: r.width, height: r.height }
  })

test('the lock sits next to the options toggle, at the same place with the options closed or open', async ({
  page,
}) => {
  await page.goto('/')
  const card = page.locator('.chord-card').nth(1)
  const toggle = card.getByRole('button', { name: /^(Chord options|Close options)$/ })

  await card.getByRole('button', { name: 'Chord options' }).click()
  const options = card.getByRole('group', { name: /options$/ })
  await expect(options.getByRole('button', { name: /^(Lock|Unlock) chord$/ })).toHaveCount(0)
  await card.getByRole('button', { name: 'Lock chord' }).click()
  const open = { lock: await at(card.getByRole('button', { name: 'Unlock chord' })), toggle: await at(toggle) }
  await expect(options.getByRole('button', { name: /^(Lock|Unlock) chord$/ })).toHaveCount(0)

  await card.getByRole('button', { name: 'Close options' }).click()
  const closed = { lock: await at(card.getByRole('button', { name: 'Unlock' })), toggle: await at(toggle) }
  expect(closed).toEqual(open)

  const gap = closed.toggle.x - (closed.lock.x + closed.lock.width)
  expect(gap, 'the lock touches the toggle, one gap apart').toBeGreaterThanOrEqual(0)
  expect(gap).toBeLessThanOrEqual(8)
  expect(closed.lock.y).toBe(closed.toggle.y)
  expect(closed.lock.height).toBe(closed.toggle.height)

  await card.getByRole('button', { name: 'Chord options' }).click()
  await card.getByRole('button', { name: 'Unlock chord' }).click()
  await expect(card.getByRole('button', { name: 'Lock chord' })).toBeVisible()
  expect(await at(card.getByRole('button', { name: 'Lock chord' }))).toEqual(open.lock)
  expect(await at(toggle)).toEqual(open.toggle)
})
