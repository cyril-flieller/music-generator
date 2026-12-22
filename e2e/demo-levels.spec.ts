import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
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
  voices: { sampled: number; oscillators: number; drums: number }
  format: string
  ir: 'measured' | 'procedural' | null
}

// The demos whose sounds have a recording: the render has to play it, not the oscillator recipe it falls back to.
// The demos with a drum kit that has recordings (acoustic, rock, vintage): the render has to play the drum hits from them.
const DRUM_SAMPLED = ['mountain-king', 'michao', 'tri-martolod', 'greensleeves', 'korobeiniki', 'promenade']

const SAMPLED = [
  'gymnopedie',
  'gnossienne',
  'canon',
  'four-seasons',
  'nachtmusik',
  'symphony-40',
  'korobeiniki',
  'michao',
  'tri-martolod',
  'greensleeves',
  'mountain-king',
  'promenade',
]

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

interface SoundLevel {
  lufs: number
  sampled: number
  oscillators: number
  late: number
}

// A sound that plays a recording stays where its oscillator recipe sat in the mixes: the same phrase on both is no further
// apart than this, in LUFS. The phrase sits in the register of the instrument.
const SOUND_MARGIN = 2

type Kind = 'chord' | 'melody' | 'bass'
interface Phrase {
  sound: string
  kind: Kind
  centre: number
  // Seconds between two notes, and how long each one is held.
  step: number
  length: number
}

const PHRASES: Phrase[] = [
  { sound: 'strings', kind: 'chord', centre: 60, step: 1.5, length: 1.4 },
  { sound: 'tuttiStrings', kind: 'chord', centre: 60, step: 1.5, length: 1.4 },
  { sound: 'harpsichord', kind: 'chord', centre: 64, step: 1, length: 0.9 },
  { sound: 'harp', kind: 'chord', centre: 60, step: 1, length: 0.9 },
  { sound: 'violin', kind: 'melody', centre: 76, step: 1.2, length: 1.1 },
  { sound: 'detache', kind: 'melody', centre: 76, step: 0.6, length: 0.5 },
  { sound: 'spiccato', kind: 'melody', centre: 76, step: 0.4, length: 0.2 },
  { sound: 'cello', kind: 'melody', centre: 48, step: 1.2, length: 1.1 },
  { sound: 'flute', kind: 'melody', centre: 79, step: 1.2, length: 1.1 },
  { sound: 'oboe', kind: 'melody', centre: 72, step: 1.2, length: 1.1 },
  { sound: 'clarinet', kind: 'melody', centre: 67, step: 1.2, length: 1.1 },
  { sound: 'bassoon', kind: 'melody', centre: 50, step: 1.2, length: 1.1 },
  { sound: 'horn', kind: 'melody', centre: 55, step: 1.2, length: 1.1 },
  { sound: 'upright', kind: 'bass', centre: 38, step: 1, length: 0.9 },
  { sound: 'finger', kind: 'bass', centre: 36, step: 1, length: 0.9 },
  { sound: 'picked', kind: 'bass', centre: 36, step: 1, length: 0.9 },
  { sound: 'accordion', kind: 'chord', centre: 60, step: 1.5, length: 1.4 },
  { sound: 'rhodes', kind: 'chord', centre: 60, step: 1.5, length: 1.4 },
  { sound: 'wurli', kind: 'chord', centre: 60, step: 1.5, length: 1.4 },
  { sound: 'glass', kind: 'chord', centre: 72, step: 1.5, length: 1.4 },
  { sound: 'bagpipe', kind: 'melody', centre: 72, step: 1.2, length: 1.1 },
  { sound: 'ocarina', kind: 'melody', centre: 72, step: 1.2, length: 1.1 },
  { sound: 'guitar', kind: 'melody', centre: 60, step: 0.8, length: 0.7 },
  { sound: 'reed', kind: 'melody', centre: 72, step: 1.2, length: 1.1 },
  { sound: 'marimba', kind: 'melody', centre: 72, step: 0.6, length: 0.5 },
  { sound: 'vibes', kind: 'melody', centre: 72, step: 0.8, length: 0.7 },
  { sound: 'kalimba', kind: 'melody', centre: 76, step: 0.6, length: 0.5 },
]

const notesOf = (p: Phrase) => {
  const line = [0, 4, 7, 12, 7, 4, 0, 7].map((n) => p.centre + n)
  return p.kind === 'chord' ? line.map((n) => [n - 12, n, n + 4, n + 7]) : line.map((n) => [n])
}

// The same phrase twice: held for the length of a phrase, and as short notes, where the start of a recording matters.
const SHORT = { step: 0.3, length: 0.2 }

for (const held of PHRASES) {
  for (const phrase of [held, { ...held, ...SHORT, sound: held.sound }]) {
    const kind = phrase === held ? 'held' : 'short'
    for (const velocity of [0.3, 0.72]) {
      test(`${phrase.sound}, ${kind} notes at ${velocity}: the recording sits within ${SOUND_MARGIN} dB of the recipe`, async ({
        page,
      }) => {
        const render = async (samples: boolean) => {
          await page.reload()
          return page.evaluate(
            async ({ phrase, notes, velocity, samples }) => {
              const harness = '/src/test/levels.ts'
              const { renderSound } = await import(/* @vite-ignore */ harness)
              return renderSound(phrase.sound, phrase.kind, notes, {
                step: phrase.step,
                length: phrase.length,
                velocity,
                samples,
              }) as Promise<SoundLevel>
            },
            { phrase, notes: notesOf(phrase), velocity, samples },
          )
        }
        const recipe = await render(false)
        const recorded = await render(true)
        console.log(
          `${phrase.sound} ${kind} at ${velocity}: recipe ${recipe.lufs.toFixed(1)} LUFS, recording ${recorded.lufs.toFixed(1)} LUFS (${(recorded.lufs - recipe.lufs).toFixed(1)} dB)`,
        )
        expect(recipe.sampled, 'the recipe render plays no recording').toBe(0)
        expect(recorded.sampled, 'the recording render plays recordings').toBeGreaterThan(0)
        expect(Math.abs(recorded.lufs - recipe.lufs)).toBeLessThanOrEqual(SOUND_MARGIN)
      })
    }
  }
}

// A looped recording holds for as long as its note does: the longest note of the demos is 13.2 s (The Four Seasons), far
// past the end of the files. Its last seconds are as loud as the recipe's, within this margin.
const LATE_MARGIN = 3

for (const held of PHRASES.filter((p) =>
  [
    'strings',
    'tuttiStrings',
    'violin',
    'cello',
    'flute',
    'oboe',
    'clarinet',
    'bassoon',
    'horn',
    'accordion',
    'bagpipe',
    'ocarina',
    'reed',
    'glass',
  ].includes(p.sound),
)) {
  test(`${held.sound}: a note of 13.2 s keeps sounding to its end`, async ({ page }) => {
    const phrase = { ...held, step: 14, length: 13.2 }
    const render = async (samples: boolean) => {
      await page.reload()
      return page.evaluate(
        async ({ phrase, notes, samples }) => {
          const harness = '/src/test/levels.ts'
          const { renderSound } = await import(/* @vite-ignore */ harness)
          return renderSound(phrase.sound, phrase.kind, notes, {
            step: phrase.step,
            length: phrase.length,
            velocity: 0.72,
            samples,
          }) as Promise<SoundLevel>
        },
        { phrase, notes: [notesOf(phrase)[0]], samples },
      )
    }
    const recipe = await render(false)
    const recorded = await render(true)
    console.log(
      `${phrase.sound} 13.2 s: recipe ${recipe.late.toFixed(1)} LUFS at the end, recording ${recorded.late.toFixed(1)} LUFS (${(recorded.late - recipe.late).toFixed(1)} dB)`,
    )
    expect(recorded.sampled).toBeGreaterThan(0)
    expect(recorded.late).toBeGreaterThan(-70)
    expect(Math.abs(recorded.late - recipe.late)).toBeLessThanOrEqual(LATE_MARGIN)
  })
}

// A recorded drum voice stays where the synthesized voice of its kit sits in the mixes, before the tone filter of the
// kit: the same hits on both are no further apart than this, in LUFS.
const DRUM_MARGIN = 2.5

// The drum bus has a reverb of its own, so the kits are built from close microphones with short tails. For one hit of a
// voice that decays by itself, the mean power from 150 to 600 ms after the onset, against the first 50 ms, measured on
// the drum channel: the banks built from the mid and room microphones stood between -17 and -23 dB, the close ones are
// under this. A kick and a tom ring with their shell, not with a room, and are left out.
const DRUM_TAIL = -23

interface DrumLevel {
  lufs: number
  recorded: number
  tail: number
}

const RECORDED_KITS = ['acoustic', 'rock', 'vintage', 'lofi', 'jazz']
// The voice, the velocity and the seconds between two hits of the level render.
const RECORDED_VOICES = [
  ['kick', 0.7, 0.5],
  ['snare', 0.7, 0.5],
  ['rim', 0.7, 0.5],
  ['closedHat', 0.7, 0.25],
  ['openHat', 0.7, 1],
  ['tom', 0.7, 0.5],
  ['ride', 0.7, 0.5],
  ['crash', 0.7, 2],
] as const

for (const kit of RECORDED_KITS) {
  for (const [voice, velocity, step] of RECORDED_VOICES) {
    const render = async (page: Page, options: { count: number; step: number; samples: boolean }) => {
      await page.reload()
      return page.evaluate(
        async ({ voice, kit, options }) => {
          const harness = '/src/test/levels.ts'
          const { renderDrumVoice } = await import(/* @vite-ignore */ harness)
          return renderDrumVoice(voice, kit, options) as Promise<DrumLevel>
        },
        { voice, kit, options: { velocity, ...options } },
      )
    }
    test(`${kit} ${voice} at ${velocity}: the recording sits within ${DRUM_MARGIN} dB of the synthesized voice`, async ({
      page,
    }) => {
      const synthesized = await render(page, { count: 12, step, samples: false })
      const recorded = await render(page, { count: 12, step, samples: true })
      console.log(
        `${kit} ${voice}: synthesized ${synthesized.lufs.toFixed(1)} LUFS, recording ${recorded.lufs.toFixed(1)} LUFS (${(recorded.lufs - synthesized.lufs).toFixed(1)} dB)`,
      )
      expect(synthesized.recorded, 'the synthesized render plays no recording').toBe(0)
      expect(recorded.recorded, 'the recording render plays recordings').toBe(12)
      expect(Math.abs(recorded.lufs - synthesized.lufs)).toBeLessThanOrEqual(DRUM_MARGIN)
    })
    if (voice === 'snare' || voice === 'rim' || voice === 'closedHat')
      test(`${kit} ${voice}: the recording has a short tail`, async ({ page }) => {
        const synthesized = await render(page, { count: 1, step: 1, samples: false })
        const recorded = await render(page, { count: 1, step: 1, samples: true })
        console.log(
          `${kit} ${voice} tail: synthesized ${synthesized.tail.toFixed(1)} dB, recording ${recorded.tail.toFixed(1)} dB`,
        )
        expect(recorded.tail).toBeLessThanOrEqual(DRUM_TAIL)
      })
  }
}

for (const id of SAMPLED) {
  test(`${id}: renders on the oscillator recipes when its samples do not load`, async ({ page }) => {
    test.setTimeout(180_000)
    const { parts, voices } = await page.evaluate(
      async ({ id, seconds }) => {
        const harness = '/src/test/levels.ts'
        const { renderLevels } = await import(/* @vite-ignore */ harness)
        return renderLevels(id, seconds, false) as Promise<Levels>
      },
      { id, seconds: SECONDS },
    )
    console.log(`${id} on the recipes: ${parts.map((p) => `${p.name} ${p.lufs.toFixed(1)}`).join(', ')}`)
    expect(voices.sampled).toBe(0)
    expect(voices.oscillators).toBeGreaterThan(0)
    for (const p of parts) expect(p.lufs, `${p.name} is audible`).toBeGreaterThan(-60)
  })
}

for (const id of DRUM_SAMPLED) {
  test(`${id}: plays its drums on the synthesized kit when the recordings do not load`, async ({ page }) => {
    test.setTimeout(180_000)
    const { parts, voices } = await page.evaluate(
      async ({ id, seconds }) => {
        const harness = '/src/test/levels.ts'
        const { renderLevels } = await import(/* @vite-ignore */ harness)
        return renderLevels(id, seconds, false) as Promise<Levels>
      },
      { id, seconds: 12 },
    )
    expect(voices.drums).toBe(0)
    for (const p of parts) expect(p.lufs, `${p.name} is audible`).toBeGreaterThan(-60)
  })
}

// The measured hall sits where the procedural hall sat: the wet part of the same phrase, which is what a render with the
// hall minus the same render with no hall, is no further apart on both than this, in LUFS. The hall of a demo takes 0.2
// to 0.5 of the signal.
const HALL_MARGIN = 1.5

interface HallLevel {
  lufs: number
  tail: number
  ir: 'measured' | 'procedural' | null
}

const power = (lufs: number) => 10 ** (lufs / 10)

test('the measured hall sits within the margin of the procedural hall in wet level', async ({ page }) => {
  const render = async (measuredIr: boolean, level: number) => {
    await page.reload()
    return page.evaluate(
      async ({ measuredIr, level }) => {
        const harness = '/src/test/levels.ts'
        const { renderHall } = await import(/* @vite-ignore */ harness)
        return renderHall(measuredIr, level) as Promise<HallLevel>
      },
      { measuredIr, level },
    )
  }
  const dry = await render(true, 0)
  expect(dry.ir, 'a hall with no level still builds the space').toBe('measured')
  for (const level of [0.3, 0.6]) {
    const measured = await render(true, level)
    const procedural = await render(false, level)
    expect(measured.ir).toBe('measured')
    expect(procedural.ir).toBe('procedural')
    const wet = (h: HallLevel) => 10 * Math.log10(power(h.lufs) - power(dry.lufs))
    console.log(
      `hall at ${level}: wet ${wet(measured).toFixed(1)} LUFS measured, ${wet(procedural).toFixed(1)} procedural (${(wet(measured) - wet(procedural)).toFixed(1)} dB), tail ${(measured.tail - procedural.tail).toFixed(1)} dB`,
    )
    expect(Math.abs(wet(measured) - wet(procedural))).toBeLessThanOrEqual(HALL_MARGIN)
  }
})

// The demos that have a hall on a channel they play: the render has to run it on the measured impulse. The others have
// no hall, and no space is built for them.
const HALL_DEMOS = [
  'canon',
  'four-seasons',
  'gnossienne',
  'greensleeves',
  'gymnopedie',
  'michao',
  'mountain-king',
  'nachtmusik',
  'promenade',
  'symphony-40',
]

// A few demos whose hall is on the lead, rendered again with the measured impulse failing to load: the procedural hall
// runs, and no part is further from the measured render than this, in LUFS.
const WET_DEMOS = ['gnossienne', 'gymnopedie', 'promenade', 'canon']
const DEMO_HALL_MARGIN = 1

for (const id of WET_DEMOS) {
  test(`${id}: falls back to the procedural hall, within ${DEMO_HALL_MARGIN} dB of the measured one`, async ({
    page,
  }) => {
    test.setTimeout(180_000)
    const render = async (measuredIr: boolean) => {
      await page.reload()
      return page.evaluate(
        async ({ id, measuredIr }) => {
          const harness = '/src/test/levels.ts'
          const { renderLevels } = await import(/* @vite-ignore */ harness)
          return renderLevels(id, 14, true, measuredIr) as Promise<Levels>
        },
        { id, measuredIr },
      )
    }
    const measured = await render(true)
    const fallback = await render(false)
    expect(measured.ir).toBe('measured')
    expect(fallback.ir).toBe('procedural')
    expect(fallback.parts).toHaveLength(measured.parts.length)
    const steps = measured.parts.map((p, i) => p.lufs - fallback.parts[i].lufs)
    console.log(`${id}: measured minus procedural hall per part, ${steps.map((d) => d.toFixed(2)).join(' ')} dB`)
    console.log(
      `${id}: voices ${JSON.stringify(measured.voices)} measured, ${JSON.stringify(fallback.voices)} procedural`,
    )
    for (const d of steps) expect(Math.abs(d)).toBeLessThanOrEqual(DEMO_HALL_MARGIN)
  })
}

for (const id of IDS) {
  test(`${id}: no part is a cliff from the one before`, async ({ page }, testInfo) => {
    test.setTimeout(180_000)
    const { parts, ms, voices, format, ir } = await page.evaluate(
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
    console.log(`${id} (${timing}, ${format}, ${voices.sampled} sampled voices)\n${table}`)
    if (SAMPLED.includes(id)) expect(voices.sampled, `${id}: notes played from a recording`).toBeGreaterThan(0)
    expect(ir, `${id}: the impulse of the hall`).toBe(HALL_DEMOS.includes(id) ? 'measured' : null)
    if (DRUM_SAMPLED.includes(id)) expect(voices.drums, `${id}: drum hits played from a recording`).toBeGreaterThan(0)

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
