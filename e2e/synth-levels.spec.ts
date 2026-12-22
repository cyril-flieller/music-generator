import { createServer, type ViteDevServer } from 'vite'
import { expect, test } from './fixtures.ts'

// A sound that moved from oscillators to a synthesis engine (see src/audio/engines.ts) stays where its recipe sat in the
// mixes: the same phrase on both is no further apart than this, in LUFS.
const SYNTH_MARGIN = 2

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
  { sound: 'epiano', kind: 'chord', centre: 60, step: 1, length: 0.9 },
  { sound: 'keys', kind: 'chord', centre: 60, step: 1, length: 0.9 },
  { sound: 'bell', kind: 'chord', centre: 72, step: 1.2, length: 1 },
  { sound: 'organ', kind: 'chord', centre: 60, step: 1.2, length: 1.1 },
  { sound: 'organ', kind: 'melody', centre: 67, step: 1, length: 0.9 },
  { sound: 'bombarde', kind: 'melody', centre: 69, step: 0.6, length: 0.5 },
  { sound: 'steelDrum', kind: 'melody', centre: 72, step: 0.5, length: 0.4 },
  { sound: 'musicBox', kind: 'melody', centre: 79, step: 0.5, length: 0.4 },
  { sound: 'slap', kind: 'bass', centre: 40, step: 0.5, length: 0.3 },
  { sound: 'fretless', kind: 'bass', centre: 40, step: 0.8, length: 0.7 },
  { sound: 'bass808', kind: 'bass', centre: 36, step: 0.8, length: 0.7 },
]

const notesOf = (p: Phrase) => {
  const line = [0, 4, 7, 12, 7, 4, 0, 7].map((n) => p.centre + n)
  return p.kind === 'chord' ? line.map((n) => [n - 12, n, n + 4, n + 7]) : line.map((n) => [n])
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

for (const phrase of PHRASES) {
  for (const velocity of [0.3, 0.72]) {
    test(`${phrase.sound} (${phrase.kind}) at ${velocity}: the engine sits within ${SYNTH_MARGIN} dB of its recipe`, async ({
      page,
    }) => {
      const render = async (recipe: boolean) => {
        await page.reload()
        return page.evaluate(
          async ({ phrase, notes, velocity, recipe }) => {
            const harness = '/src/test/levels.ts'
            const { renderSynth } = await import(/* @vite-ignore */ harness)
            return renderSynth(phrase.sound, phrase.kind, notes, {
              step: phrase.step,
              length: phrase.length,
              velocity,
              recipe,
            }) as Promise<{ lufs: number; oscillators: number }>
          },
          { phrase, notes: notesOf(phrase), velocity, recipe },
        )
      }
      const recipe = await render(true)
      const engine = await render(false)
      console.log(
        `${phrase.sound} ${phrase.kind} at ${velocity}: recipe ${recipe.lufs.toFixed(1)} LUFS, engine ${engine.lufs.toFixed(1)} LUFS (${(engine.lufs - recipe.lufs).toFixed(1)} dB)`,
      )
      expect(engine.lufs).toBeGreaterThan(-60)
      expect(Math.abs(engine.lufs - recipe.lufs)).toBeLessThanOrEqual(SYNTH_MARGIN)
    })
  }
}
