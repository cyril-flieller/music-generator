import { readFileSync } from 'node:fs'
import { createServer, type ViteDevServer } from 'vite'
import { expect, test } from './fixtures.ts'

// Renders every part of every demo through the real audio graph (see src/test/levels.ts), up to SECONDS of it, and holds
// the loudness step from one part to the next under what the arrangement allows. The audio is rendered offline, so there
// is no sound card and no real time wait, but it is not cheap: one test per demo, run in parallel.
//
// The window is the whole part, cut at SECONDS: 45 s is longer than every part of every demo today (the longest is
// 41.7 s), so nothing that builds up late in a part is missed, and it bounds the cost of a longer part to come.
const SECONDS = 45

// A step between two consecutive parts is a change of arrangement, nothing more, and may not be heard as a cliff.
// 3 dB is where a change of level is clearly heard, 8 dB sounds about half again as loud.
const ARRANGEMENT_STEP = 3

// A step the score itself marks: the dynamic changes at the boundary, p to f, f to p. It may be as large as the
// difference between the two markings (20 log10 of the ratio of their velocities, DYNAMICS in src/theory/expression.ts) plus
// this margin for the arrangement, and it has to go the way the markings go.
const MARKED_MARGIN = 2

// No part may sit more than this above the median part of its demo, unless the score marks it louder (a contrast above
// that goes up, p to f): a part that is a lot louder than the rest is a gain left out of balance, not an arrangement.
const OUTLIER = 4

type Dynamic = 'ppp' | 'pp' | 'p' | 'mp' | 'mf' | 'f' | 'ff'

interface Contrast {
  demo: string
  // The part the step leads into, the step is measured from the part before it.
  into: string
  from: Dynamic
  to: Dynamic
  // Where the score marks it, one line.
  score: string
}

const CONTRASTS: Contrast[] = [
  {
    demo: 'four-seasons',
    into: 'Spring, birds',
    from: 'f',
    to: 'p',
    score: 'Mutopia spring1d.ly: f from bar 7, the birds of bar 14 under the p of bar 10 (bars 9 to 13 are cut)',
  },
  {
    demo: 'four-seasons',
    into: 'Autumn, the drunkards',
    from: 'f',
    to: 'p',
    score:
      'Mutopia autumn1d.ly: f in bars 7 and 8, the drunkards of bar 31 under the p of bar 30 (bars 9 to 30 are cut)',
  },
  {
    demo: 'symphony-40',
    into: 'Tutti',
    from: 'p',
    to: 'f',
    score: 'NMA IV/11/9: p in bars 1 and 14, f in bar 16 (pages 125 and 126)',
  },
  {
    demo: 'symphony-40',
    into: 'Second theme',
    from: 'f',
    to: 'p',
    score: 'NMA IV/11/9: f from bar 28, p on the strings in bar 44 (pages 127 and 128)',
  },
  {
    demo: 'gnossienne',
    into: 'Theme two',
    from: 'p',
    to: 'f',
    score: 'Mutopia no_1.ly: theme one opens p, theme two opens f',
  },
]

// The ids of the demos, read from the list the app ships. A test below checks that the app agrees.
const IDS = [...readFileSync('src/demos/index.ts', 'utf8').matchAll(/\bid: '([^']+)'/g)].map((m) => m[1])

interface PartLevel {
  name: string
  seconds: number
  lufs: number
  momentary: number
  peak: number
}

interface Levels {
  parts: PartLevel[]
  ms: { schedule: number; render: number; measure: number }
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

test.beforeEach(async ({ page }) => {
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
  expect(CONTRASTS.filter((c) => !IDS.includes(c.demo)).map((c) => c.demo)).toEqual([])
})

test('the meter reads the EBU Tech 3341 test signals', async ({ page }) => {
  const { cases, tolerance } = await page.evaluate(async () => {
    const source = '/src/test/ebu3341.ts'
    const { runEbuCases, TOLERANCE } = await import(/* @vite-ignore */ source)
    return { cases: runEbuCases(), tolerance: TOLERANCE }
  })
  expect(cases.length).toBeGreaterThan(0)
  for (const c of cases) {
    expect
      .soft(Math.abs(c.integrated - c.expectedIntegrated), `${c.name}: integrated ${c.integrated}`)
      .toBeLessThanOrEqual(tolerance)
    if (c.expectedMomentary !== null)
      expect
        .soft(Math.abs(c.momentary - c.expectedMomentary), `${c.name}: momentary ${c.momentary}`)
        .toBeLessThanOrEqual(tolerance)
  }
})

for (const id of IDS) {
  test(`${id}: no part is a cliff from the one before`, async ({ page }, testInfo) => {
    test.setTimeout(180_000)
    const { parts, ms } = await page.evaluate(
      async ({ id, seconds }) => {
        const harness = '/src/test/levels.ts'
        const { renderLevels } = await import(/* @vite-ignore */ harness)
        return renderLevels(id, seconds) as Promise<Levels>
      },
      { id, seconds: SECONDS },
    )
    const dynamics: Record<Dynamic, number> = await page.evaluate(async () => {
      const source = '/src/theory/expression.ts'
      const { DYNAMICS } = await import(/* @vite-ignore */ source)
      return DYNAMICS
    })

    const rows = parts.map((p, i) => {
      const step = i === 0 ? 0 : p.lufs - parts[i - 1].lufs
      return { part: p, step }
    })
    const table = rows
      .map(
        ({ part: p, step }) =>
          `${p.name.padEnd(24)}${p.seconds.toFixed(1).padStart(6)} s${p.lufs.toFixed(1).padStart(7)} LUFS  loudest ${p.momentary.toFixed(1).padStart(6)}  peak ${p.peak.toFixed(1).padStart(6)} dBFS  step ${step.toFixed(1).padStart(5)}`,
      )
      .join('\n')
    const timing = `schedule ${(ms.schedule / 1000).toFixed(1)} s, render ${(ms.render / 1000).toFixed(1)} s, measure ${(ms.measure / 1000).toFixed(1)} s`
    await testInfo.attach('levels', { body: `${table}\n${timing}`, contentType: 'text/plain' })
    console.log(`${id} (${timing})\n${table}`)

    expect(parts.length).toBeGreaterThan(1)
    const contrasts = CONTRASTS.filter((c) => c.demo === id)
    for (const c of contrasts)
      expect(
        parts.slice(1).map((p) => p.name),
        `${id}: contrast into ${c.into}`,
      ).toContain(c.into)

    const failures: string[] = []
    rows.slice(1).forEach(({ part, step }, i) => {
      const before = parts[i].name
      const contrast = contrasts.find((c) => c.into === part.name)
      const where = `${id}: ${before} to ${part.name}: step ${step.toFixed(2)} dB`
      if (!contrast) {
        if (Math.abs(step) > ARRANGEMENT_STEP)
          failures.push(
            `${where}, allowed ${ARRANGEMENT_STEP.toFixed(2)} dB (arrangement only, the score marks no contrast here)`,
          )
        return
      }
      const marked = 20 * Math.log10(dynamics[contrast.to] / dynamics[contrast.from])
      const allowed = Math.abs(marked) + MARKED_MARGIN
      const reason = `the score marks ${contrast.from} to ${contrast.to} (${marked.toFixed(2)} dB) + ${MARKED_MARGIN} dB, ${contrast.score}`
      if (Math.abs(step) > allowed) failures.push(`${where}, allowed ${allowed.toFixed(2)} dB (${reason})`)
      else if (marked !== 0 && Math.sign(step) !== Math.sign(marked))
        failures.push(`${where}, must go ${marked > 0 ? 'louder' : 'quieter'} (${reason})`)
    })
    expect(failures, 'loudness steps between consecutive parts').toEqual([])

    const sorted = parts.map((p) => p.lufs).sort((a, b) => a - b)
    const middle = sorted.length >> 1
    const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
    const outliers = parts
      .filter((p) => {
        const contrast = contrasts.find((c) => c.into === p.name)
        const markedLouder = contrast !== undefined && dynamics[contrast.to] > dynamics[contrast.from]
        return !markedLouder && p.lufs - median > OUTLIER
      })
      .map(
        (p) =>
          `${id}: ${p.name} is ${(p.lufs - median).toFixed(2)} dB above the median part (${median.toFixed(2)} LUFS), allowed ${OUTLIER.toFixed(2)} dB (the score marks it no louder than the others)`,
      )
    expect(outliers, 'parts louder than the rest of their demo').toEqual([])

    if (id === 'promenade') {
      // A build: each part is at least as loud as the one before, give or take the measure, and the finale tops it.
      parts.slice(1).forEach((part, i) => {
        expect.soft(part.lufs, `${part.name} against ${parts[i].name}`).toBeGreaterThan(parts[i].lufs - 0.5)
      })
      expect(parts.at(-1)?.lufs).toBe(Math.max(...parts.map((p) => p.lufs)))
    }
  })
}
