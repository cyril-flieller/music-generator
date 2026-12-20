import type { Locator, Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'

type Zone = 'Texture' | 'Notes' | 'Sound'

async function addDrone(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Module' }).click()
  await page.getByRole('menuitem', { name: 'Add Drone' }).click()
  await expect(page.getByRole('heading', { name: 'Drone', level: 3 })).toBeVisible()
}

// On a phone the zones are tabs, on a wide screen all of them are in view.
async function show(page: Page, isMobile: boolean, zone: Zone) {
  if (isMobile) await page.getByRole('tab', { name: zone }).click()
}

type Layer = 'Swarm' | 'Harmonics' | 'Air' | 'Filter'

// On a phone the Sound zone shows one layer at a time, picked with the chips.
async function layer(page: Page, isMobile: boolean, name: Layer) {
  if (isMobile) await page.getByRole('radiogroup', { name: 'Layer' }).getByText(name, { exact: true }).click()
}

// The click lands on the whole row of a switch, the way a finger does, not on the input hidden under its track.
const flip = (page: Page, name: string) =>
  page.locator('.mantine-Switch-body', { has: page.getByRole('switch', { name, exact: true }) }).click()

const slider = (page: Page, name: string) => page.getByRole('slider', { name, exact: true })

async function drag(page: Page, target: Locator, from: number, to: number) {
  await target.scrollIntoViewIfNeeded()
  const box = (await target.boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width * from, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * ((from + to) / 2), y, { steps: 4 })
  await page.mouse.move(box.x + box.width * to, y, { steps: 4 })
  await page.mouse.up()
}

test('add the drone, change the preset, move the pad with the keyboard and toggle a voice', async ({
  page,
  isMobile,
}) => {
  await addDrone(page)
  await page.getByRole('combobox', { name: 'Drone preset' }).click()
  await page.getByRole('option', { name: 'Bowed metal' }).click()
  await show(page, isMobile, 'Texture')
  await expect(page.locator('.drone-corner', { hasText: 'Breath' })).toBeVisible()
  await expect(page.locator('.drone-corner', { hasText: 'Scrape' })).toBeVisible()

  const pad = page.getByRole('application', { name: 'Texture pad' })
  const x = slider(page, 'Pad X, left to right')
  const y = slider(page, 'Pad Y, top to bottom')
  await expect(x).toHaveAttribute('aria-valuenow', '30')
  await pad.focus()
  await page.keyboard.press('ArrowRight')
  await expect(x).toHaveAttribute('aria-valuenow', '35')
  await page.keyboard.press('Shift+ArrowDown')
  await expect(y).toHaveAttribute('aria-valuenow', '31')
  await expect(x).toHaveAttribute('aria-valuetext', /^35%\. Breath \d+%, Bow \d+%, Plate \d+%, Scrape \d+%$/)

  await show(page, isMobile, 'Notes')
  const voice = page.getByRole('switch', { name: 'Voice 4' })
  await expect(voice).not.toBeChecked()
  await flip(page, 'Voice 2')
  await expect(page.getByRole('switch', { name: 'Voice 2' })).not.toBeChecked()
  await flip(page, 'Voice 4')
  await expect(voice).toBeChecked()
})

test('the settings come back after a reload', async ({ page, isMobile }) => {
  await addDrone(page)
  await page.getByRole('combobox', { name: 'Drone preset' }).click()
  await page.getByRole('option', { name: 'Radio fog' }).click()
  await show(page, isMobile, 'Texture')
  await page.getByRole('application', { name: 'Texture pad' }).focus()
  await page.keyboard.press('ArrowLeft')
  await show(page, isMobile, 'Notes')
  await flip(page, 'Voice 1')
  await page.getByRole('button', { name: 'Octave up' }).click()
  await show(page, isMobile, 'Sound')
  await flip(page, 'Swarm')
  await layer(page, isMobile, 'Harmonics')
  await page.getByRole('slider', { name: 'Partial 1', exact: true }).focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(slider(page, 'Partial 3')).toBeFocused()
  const partial = Number(await slider(page, 'Partial 3').getAttribute('aria-valuenow'))
  await page.keyboard.press('Shift+ArrowDown')
  await expect(slider(page, 'Partial 3')).toHaveAttribute('aria-valuenow', String(partial - 1))
  await layer(page, isMobile, 'Air')
  await flip(page, 'Air')
  await expect(page.getByRole('switch', { name: 'Air' })).not.toBeChecked()
  await layer(page, isMobile, 'Filter')
  await page.getByRole('combobox', { name: 'Filter type' }).click()
  await page.getByRole('option', { name: 'Comb' }).click()

  await page.reload()
  await page.getByRole('button', { name: 'Expand Drone' }).click()
  await expect(page.getByRole('combobox', { name: 'Drone preset' })).toHaveValue('Radio fog')
  await show(page, isMobile, 'Texture')
  await expect(slider(page, 'Pad X, left to right')).toHaveAttribute('aria-valuenow', '20')
  await show(page, isMobile, 'Notes')
  await expect(page.getByRole('switch', { name: 'Voice 1' })).not.toBeChecked()
  await expect(page.getByRole('group', { name: 'Octave' }).getByRole('status')).toHaveText('+1')
  await show(page, isMobile, 'Sound')
  await expect(page.getByRole('switch', { name: 'Swarm' })).not.toBeChecked()
  await layer(page, isMobile, 'Harmonics')
  await expect(slider(page, 'Partial 3')).toHaveAttribute('aria-valuenow', String(partial - 1))
  await layer(page, isMobile, 'Air')
  await expect(page.getByRole('switch', { name: 'Air' })).not.toBeChecked()
  await layer(page, isMobile, 'Filter')
  await expect(page.getByRole('combobox', { name: 'Filter type' })).toHaveValue('Comb')
})

test('dragging the pad is one undo step', async ({ page, isMobile }) => {
  await addDrone(page)
  await show(page, isMobile, 'Texture')
  const x = slider(page, 'Pad X, left to right')
  const y = slider(page, 'Pad Y, top to bottom')
  const before = [await x.getAttribute('aria-valuenow'), await y.getAttribute('aria-valuenow')]
  const pad = page.getByRole('application', { name: 'Texture pad' })
  await pad.scrollIntoViewIfNeeded()
  const box = (await pad.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 5 })
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.8, { steps: 5 })
  await page.mouse.up()
  await expect(x).toHaveAttribute('aria-valuenow', '80')
  await expect(y).toHaveAttribute('aria-valuenow', '80')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(x).toHaveAttribute('aria-valuenow', before[0]!)
  await expect(y).toHaveAttribute('aria-valuenow', before[1]!)
})

test('one undo step puts a slider back after a drag', async ({ page, isMobile }) => {
  await addDrone(page)
  await show(page, isMobile, 'Sound')
  const level = slider(page, 'Swarm level')
  const before = await level.getAttribute('aria-valuetext')
  await drag(page, level, 0.5, 0.95)
  const after = await level.getAttribute('aria-valuetext')
  expect(after).not.toBe(before)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(level).toHaveAttribute('aria-valuetext', before!)
})

test('the sound sliders show their units and the filter offers four types', async ({ page, isMobile }) => {
  await addDrone(page)
  await show(page, isMobile, 'Sound')
  await expect(slider(page, 'Swarm detune')).toHaveAttribute('aria-valuetext', /^\d+ ct$/)
  await expect(slider(page, 'Swarm shape')).toHaveAttribute('aria-valuetext', /^(Sine|Triangle|Saw|Pulse)$/)
  await layer(page, isMobile, 'Harmonics')
  await expect(slider(page, 'Harmonics tilt')).toHaveAttribute('aria-valuetext', /^[+-]\d+ dB\/oct$/)
  await expect(slider(page, 'Harmonics stretch')).toHaveAttribute('aria-valuetext', /^\d+%$/)
  await expect(page.getByRole('group', { name: 'Partials' }).getByRole('slider')).toHaveCount(16)
  await layer(page, isMobile, 'Air')
  await expect(slider(page, 'Air color')).toHaveAttribute('aria-valuetext', /^\d+(\.\d)? (kHz|Hz)$/)
  await expect(slider(page, 'Air flutter')).toHaveAttribute('aria-valuetext', /^\d+%$/)
  await layer(page, isMobile, 'Filter')
  await expect(slider(page, 'Filter cutoff')).toHaveAttribute('aria-valuetext', /^\d+(\.\d)? (kHz|Hz)$/)
  const type = page.getByRole('combobox', { name: 'Filter type' })
  await type.click()
  await expect(page.getByRole('option')).toHaveText(['Low pass', 'Band pass', 'Formant', 'Comb'])
  await page.getByRole('option', { name: 'Formant' }).click()
  await expect(type).toHaveValue('Formant')
})

test('a partial is painted with the pointer and put back by one undo', async ({ page, isMobile }) => {
  await addDrone(page)
  await show(page, isMobile, 'Sound')
  await layer(page, isMobile, 'Harmonics')
  const group = page.getByRole('group', { name: 'Partials' })
  await group.scrollIntoViewIfNeeded()
  const before = await slider(page, 'Partial 5').getAttribute('aria-valuenow')
  const box = (await group.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.1, { steps: 6 })
  await page.mouse.up()
  await expect(slider(page, 'Partial 5')).not.toHaveAttribute('aria-valuenow', before!)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(slider(page, 'Partial 5')).toHaveAttribute('aria-valuenow', before!)
})

test('on a phone a partial is edited with the slider under the bars', async ({ page }, info) => {
  test.skip(info.project.name !== 'dark-375', 'phone width only')
  await addDrone(page)
  await show(page, true, 'Sound')
  await layer(page, true, 'Harmonics')
  await expect(page.getByText('Partial 1 of 16')).toBeVisible()
  await page.getByRole('button', { name: 'Next partial' }).click()
  await expect(page.getByText('Partial 2 of 16')).toBeVisible()
  const edit = slider(page, 'Edit partial 2')
  const before = Number(await slider(page, 'Partial 2').getAttribute('aria-valuenow'))
  await edit.focus()
  await page.keyboard.press('ArrowRight')
  await expect(slider(page, 'Partial 2')).toHaveAttribute('aria-valuenow', String(before + 2))
})

test('path controls show Still and Orbit only', async ({ page, isMobile }) => {
  await addDrone(page)
  await show(page, isMobile, 'Texture')
  const path = page.getByRole('radiogroup', { name: 'Path' })
  await expect(path.getByRole('radio')).toHaveCount(2)
  await path.getByText('Still', { exact: true }).click()
  await expect(path.getByRole('radio', { name: 'Still' })).toBeChecked()
  await path.getByText('Orbit', { exact: true }).click()
  await expect(slider(page, 'Path length')).toHaveAttribute('aria-valuetext', '8 bars')
  await slider(page, 'Path length').focus()
  await page.keyboard.press('ArrowRight')
  await expect(slider(page, 'Path length')).toHaveAttribute('aria-valuetext', '12 bars')
})

test('the notes lanes show the chords and the held notes', async ({ page, isMobile }) => {
  await addDrone(page)
  await show(page, isMobile, 'Notes')
  const group = page.getByRole('group', { name: 'Voice notes' })
  await expect(group.getByRole('list', { name: /^Voice \d notes$/ })).toHaveCount(4)
  await page.getByRole('radiogroup', { name: 'Follow' }).getByText('Chord root', { exact: true }).click()
  await expect(page.getByText('Root, fifth and octave of each chord.')).toBeVisible()
  await page.getByRole('radiogroup', { name: 'Follow' }).getByText('Key', { exact: true }).click()
  await expect(page.getByText('Holds the key.')).toBeVisible()
})

test('play and stop with the drone open', async ({ page, isMobile }) => {
  await addDrone(page)
  await show(page, isMobile, 'Texture')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(/^Playing \S+/)
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
  await show(page, isMobile, 'Notes')
  // The tints under the playing chord take the full fill of their tone, the others keep the soft one. One read, so a
  // chord change between two reads cannot split the picture.
  const lit = page.locator('.drone-tint[data-active]')
  await expect(lit.first()).toBeVisible()
  const seen = await page.evaluate(() => {
    const chip = document.querySelector('.drone-lane-chord.active')!.getBoundingClientRect()
    const mid = chip.x + chip.width / 2
    const tints = [...document.querySelectorAll<HTMLElement>('.drone-tint:not([data-tone="out"])')]
    return tints.map((t) => {
      const r = t.getBoundingClientRect()
      return {
        active: t.hasAttribute('data-active'),
        under: r.left < mid && mid < r.right,
        bg: getComputedStyle(t).backgroundColor,
      }
    })
  })
  for (const t of seen) expect(t.active).toBe(t.under)
  const rest = seen.find((t) => !t.active)
  const on = seen.find((t) => t.active)
  if (rest && on) expect(on.bg).not.toBe(rest.bg)
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  await expect(page.locator('.drone-tint[data-active]')).toHaveCount(0)
})

const picture = (page: Page) => page.locator('.drone-pad-canvas').evaluate((c) => (c as HTMLCanvasElement).toDataURL())

test('the pad animates while it plays, and holds still when motion is reduced', async ({ page, isMobile }) => {
  await addDrone(page)
  await show(page, isMobile, 'Texture')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
  const first = await picture(page)
  await expect.poll(() => picture(page)).not.toBe(first)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(async () => (await picture(page)) === (await picture(page))).toBe(true)
  const still = await picture(page)
  await expect.poll(() => picture(page), { intervals: [200, 200, 200] }).toBe(still)
  await page.getByRole('button', { name: 'Stop' }).click()
})

test('the pad takes its colors again when the theme changes', async ({ page, isMobile }) => {
  await addDrone(page)
  await show(page, isMobile, 'Texture')
  const before = await picture(page)
  const theme = page.getByRole('radiogroup', { name: 'Theme' })
  await page.getByRole('button', { name: 'Settings' }).click()
  const html = page.locator('html')
  const now = await html.getAttribute('data-mantine-color-scheme')
  await theme.getByText(now === 'dark' ? 'Light' : 'Dark', { exact: true }).click()
  await expect(html).not.toHaveAttribute('data-mantine-color-scheme', now!)
  await expect.poll(() => picture(page)).not.toBe(before)
})

test('removing the drone takes it off the page', async ({ page }) => {
  await addDrone(page)
  const section = page.locator('.section', { has: page.getByRole('heading', { name: 'Drone', level: 3 }) })
  await section.getByRole('button', { name: 'More' }).click()
  await page.getByRole('button', { name: 'Remove Drone' }).click()
  await expect(page.getByRole('heading', { name: 'Drone', level: 3 })).toHaveCount(0)
  await page.getByRole('button', { name: 'Module' }).click()
  await expect(page.getByRole('menuitem', { name: 'Add Drone' })).toBeVisible()
})

test('on a phone every zone fits at 375 and every control is at least 44px', async ({ page }, info) => {
  test.skip(info.project.name !== 'dark-375', 'phone width only')
  await addDrone(page)
  const tabs = page.getByRole('tablist', { name: 'Drone zones' })
  await expect(tabs.getByRole('tab')).toHaveText(['Texture', 'Notes', 'Sound'])
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  for (const name of ['Texture', 'Notes', 'Sound'] as const) {
    await tabs.getByRole('tab', { name }).click()
    await expect(tabs.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true')
    expect(await fits(), name).toBe(true)
  }
  for (const name of ['Swarm', 'Harmonics', 'Air', 'Filter'] as const) {
    await layer(page, true, name)
    expect(await fits(), name).toBe(true)
  }
  const tall = async (locator: Locator) => {
    for (const item of await locator.all()) {
      const box = (await item.boundingBox())!
      expect(box.height, await item.evaluate((el) => el.outerHTML.slice(0, 140))).toBeGreaterThanOrEqual(43.5)
    }
  }
  await tall(tabs.getByRole('tab'))
  await tall(page.getByRole('combobox', { name: 'Drone preset' }))
  await tabs.getByRole('tab', { name: 'Texture' }).click()
  await tall(page.getByRole('slider', { name: /^(Path length|Path size|Pad X.*|Pad Y.*)$/ }))
  expect((await page.getByRole('application', { name: 'Texture pad' }).boundingBox())!.height).toBeGreaterThanOrEqual(
    44,
  )
  await tall(page.getByRole('radiogroup', { name: 'Path' }).locator('label'))
  await tabs.getByRole('tab', { name: 'Notes' }).click()
  await tall(page.locator('.drone-zone .mantine-Switch-body'))
  await tall(page.getByRole('radiogroup', { name: 'Follow' }).locator('label'))
  await tall(page.getByRole('button', { name: /^Octave (up|down)$/ }))
  await tall(page.getByRole('slider', { name: /^(Drone width|Glide|Fade in|Fade out)$/ }))
  await tabs.getByRole('tab', { name: 'Sound' }).click()
  await tall(page.getByRole('radiogroup', { name: 'Layer' }).locator('label'))
  for (const name of ['Swarm', 'Harmonics', 'Air', 'Filter'] as const) {
    await layer(page, true, name)
    await tall(page.getByRole('slider', { name: new RegExp(`^${name} `) }))
    await tall(page.locator('.drone-zone .mantine-Switch-body'))
  }
  await layer(page, true, 'Harmonics')
  await tall(page.getByRole('slider', { name: /^Edit partial / }))
  await tall(page.getByRole('button', { name: /^(Previous|Next) partial$/ }))
  expect((await page.getByRole('group', { name: 'Partials' }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await layer(page, true, 'Filter')
  await tall(page.getByRole('combobox', { name: 'Filter type' }))
})

test('the pad shows a focus ring', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard focus on a wide screen')
  await addDrone(page)
  const pad = page.getByRole('application', { name: 'Texture pad' })
  // A key press first, so the focus that follows counts as keyboard focus.
  await page.keyboard.press('Shift')
  await pad.focus()
  await expect(pad).toBeFocused()
  const outline = await pad.evaluate((el) => getComputedStyle(el).outlineStyle)
  expect(outline).not.toBe('none')
})

test('in Key mode the colour bands of a held note line up with the chords', async ({ page, isMobile }) => {
  await addDrone(page)
  await show(page, isMobile, 'Notes')
  await page.getByRole('radiogroup', { name: 'Follow' }).getByText('Key', { exact: true }).click()
  const chips = await page.locator('.drone-lane-chord').evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect()
      return [r.left, r.right]
    }),
  )
  const edges = await page
    .locator('.drone-lane')
    .first()
    .locator('.drone-tint')
    .evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect()
        return [r.left, r.right]
      }),
    )
  const starts = chips.map((c) => c[0])
  for (const [left] of edges) expect(Math.min(...starts.map((s) => Math.abs(s - left)))).toBeLessThanOrEqual(2)
})
