import { readFileSync } from 'node:fs'
import { createServer, type ViteDevServer } from 'vite'
import { expect, test } from './fixtures.ts'

// Renders the first SECONDS of every part of every demo through the real audio graph (see src/test/levels.ts) and holds
// the loudness step from one part to the next under STEP dB. The audio is rendered offline, so there is no sound card
// and no real time wait, but it is not cheap: the heavy demos take minutes, hence one test per demo.
const SECONDS = 8

// 3 dB is where a change of level is clearly heard, 8 dB sounds about half again as loud. A part may be up to STEP dB
// louder or quieter than the one before it.
const STEP = 4

// Steps above STEP that are known. The key is the part the step leads into, the ceiling is what the step may not
// exceed (measured, plus about 1.5 dB of margin): it can only get better. A reason that says "not reworked" is a jump
// nobody chose, the others are contrasts the arrangement asks for.
const KNOWN: Record<string, Record<string, { ceiling: number; reason: string }>> = {
  korobeiniki: { Theme: { ceiling: 9.5, reason: 'not reworked: the intro is the bare chords' } },
  'mountain-king': { 'Last hit': { ceiling: 8.5, reason: 'contrast: the last hit after the fall of the mountain' } },
  gnossienne: { 'Theme two': { ceiling: 7, reason: 'not reworked: the first theme is bare' } },
  greensleeves: { Verse: { ceiling: 18, reason: 'not reworked: the intro is the bare chords' } },
  'four-seasons': {
    'Spring, birds': { ceiling: 9.5, reason: 'contrast: the birds are a quiet interlude' },
    Summer: { ceiling: 13, reason: 'contrast: the heat after the birds' },
  },
  'symphony-40': {
    Tutti: { ceiling: 12.5, reason: 'not reworked: the rise stops short of the tutti' },
    'Second theme': { ceiling: 14.5, reason: 'contrast: the second theme after the storm' },
  },
  michao: {
    Verse: { ceiling: 10, reason: 'not reworked: the intro is the bare chords' },
    End: { ceiling: 6.5, reason: 'contrast: the song ends on a bare chord' },
  },
}

// Demos that take minutes to render (measured: about 4.5 minutes for 17 parts), left out of the run.
const TOO_SLOW: Record<string, string> = { canon: '17 parts, about 4.5 minutes to render' }

// The ids of the demos, read from the list the app ships. A test below checks that the app agrees.
const IDS = [...readFileSync('src/demos/index.ts', 'utf8').matchAll(/\bid: '([^']+)'/g)].map((m) => m[1])

interface PartLevel {
  name: string
  lufs: number
  momentary: number
  peak: number
}

let server: ViteDevServer
let origin = ''

test.describe.configure({ mode: 'parallel' })

test.beforeAll(async () => {
  server = await createServer({ configFile: false, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } })
  await server.listen()
  const address = server.httpServer?.address()
  if (!address || typeof address === 'string') throw new Error('The dev server has no port')
  origin = `http://127.0.0.1:${address.port}`
})

test.afterAll(async () => {
  await server.close()
})

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'light-1280', 'audio only, the viewport does not matter')
  await page.route(`${origin}/levels`, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>levels</title>' }),
  )
  await page.goto(`${origin}/levels`)
})

test('every demo of the app is measured', async ({ page }) => {
  const ids = await page.evaluate(async () => {
    const source = '/src/demos/index.ts'
    const { DEMOS } = await import(/* @vite-ignore */ source)
    return DEMOS.map((d: { id: string }) => d.id)
  })
  expect(IDS).toEqual(ids)
})

for (const id of IDS) {
  test(`${id}: no part is a cliff from the one before`, async ({ page }, testInfo) => {
    test.skip(id in TOO_SLOW, TOO_SLOW[id])
    test.setTimeout(180_000)
    const levels: PartLevel[] = await page.evaluate(
      async ({ id, seconds }) => {
        const harness = '/src/test/levels.ts'
        const { renderLevels } = await import(/* @vite-ignore */ harness)
        return renderLevels(id, seconds)
      },
      { id, seconds: SECONDS },
    )
    const table = levels
      .map((p, i) => {
        const step = i === 0 ? 0 : p.lufs - levels[i - 1].lufs
        return `${p.name.padEnd(24)}${p.lufs.toFixed(1).padStart(7)} LUFS  loudest ${p.momentary.toFixed(1).padStart(6)}  peak ${p.peak.toFixed(1).padStart(6)} dBFS  step ${step.toFixed(1).padStart(5)}`
      })
      .join('\n')
    await testInfo.attach('levels', { body: table, contentType: 'text/plain' })
    console.log(`${id}\n${table}`)

    expect(levels.length).toBeGreaterThan(1)
    const known = KNOWN[id] ?? {}
    levels.slice(1).forEach((part, i) => {
      const step = Math.abs(part.lufs - levels[i].lufs)
      const allowed = known[part.name]?.ceiling ?? STEP
      expect.soft(step, `${levels[i].name} to ${part.name}`).toBeLessThanOrEqual(allowed)
    })
    for (const name of Object.keys(known)) expect(levels.map((p) => p.name)).toContain(name)

    if (id === 'promenade') {
      // A build: each part is at least as loud as the one before, give or take the measure, and the finale tops it.
      levels.slice(1).forEach((part, i) => {
        expect.soft(part.lufs, `${part.name} against ${levels[i].name}`).toBeGreaterThan(levels[i].lufs - 0.5)
      })
      expect(levels.at(-1)?.lufs).toBe(Math.max(...levels.map((p) => p.lufs)))
    }
  })
}
