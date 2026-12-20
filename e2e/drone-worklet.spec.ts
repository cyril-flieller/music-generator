import { readdirSync } from 'node:fs'
import { expect, test } from './fixtures.ts'

test.use({ baseURL: `http://localhost:${Number(process.env.E2E_PORT ?? 4173) + 1}/music-generator/` })

// The default drone patch of the app, as the worklet receives it.
const PATCH = {
  preset: 'Slow tide',
  corners: {
    swLevel: [62, 24, 88, 70],
    swVoices: [20, 14, 88, 60],
    swDetune: [14, 8, 46, 78],
    swShape: [12, 22, 72, 92],
    hLevel: [54, 86, 30, 48],
    hTilt: [26, 78, 44, 62],
    hStretch: [0, 34, 6, 72],
    gLevel: [18, 52, 34, 92],
    gSize: [88, 54, 70, 16],
    gDensity: [30, 46, 58, 94],
    gScatter: [4, 50, 16, 82],
    aLevel: [30, 14, 22, 66],
    aColor: [24, 82, 48, 66],
    aFlutter: [16, 8, 36, 84],
    cutoff: [42, 84, 58, 70],
    res: [12, 34, 26, 64],
    drive: [6, 4, 38, 82],
    width: [44, 74, 88, 62],
  },
  offsets: {},
  puck: [0.36, 0.42],
  path: { mode: 'orbit', bars: 8, size: 46, drawn: null },
  partials: [96, 62, 80, 34, 58, 22, 44, 30, 16, 26, 8, 20, 12, 5, 10, 6],
  layers: { swarm: true, harmonics: true, grain: true, air: true, filter: true },
  locks: { swarm: false, harmonics: false, grain: false, air: false, filter: false, notes: false, motion: false },
  notes: { follow: 'shared', voices: [true, true, true, true], octave: 0, glide: 1, fadeIn: 4, fadeOut: 8 },
  filter: 'lowpass',
  grain: { source: 'harmonics', track: null },
  mods: {
    waves: [
      { shape: 'sine', sync: true, bars: 4, seconds: 8, skew: 50 },
      { shape: 'triangle', sync: false, bars: 2, seconds: 9, skew: 78 },
    ],
    drift: { sync: false, bars: 8, seconds: 20, smooth: 80 },
    follow: { source: 'kick', rise: 10, fall: 600 },
  },
  routes: [{}, {}, {}, {}],
}

// Worklet module fetches do not go through Playwright's network events, so the emitted file is read from dist.
const processor = () => {
  const file = readdirSync('dist/assets').find((f) => /^processor-[\w-]+\.js$/.test(f))
  if (!file) throw new Error('no processor in dist/assets, build first')
  return `assets/${file}`
}

test('the drone worklet loads under the Pages subpath and makes sound', async ({ page, request }) => {
  const file = processor()
  expect((await request.get(file)).status()).toBe(200)

  await page.goto('./')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-drone', 'ready')

  const peak = await page.evaluate(
    async ({ url, patch }) => {
      const ctx = new OfflineAudioContext(2, 24000, 48000)
      await ctx.audioWorklet.addModule(url)
      const node = new AudioWorkletNode(ctx, 'drone', { numberOfInputs: 0, outputChannelCount: [2] })
      node.port.postMessage({ type: 'clock', at: 0, bars: 0, bpm: 120, beats: 4 })
      node.port.postMessage({ type: 'patch', at: 0, patch, fade: 0.01 })
      node.port.postMessage({ type: 'notes', at: 0, voices: [69, 64, 57, 45], glide: 0 })
      node.connect(ctx.destination)
      // The port delivers on the audio thread: the answer to the ping means the messages before it arrived.
      const delivered = new Promise((done) => (node.port.onmessage = done))
      node.port.postMessage({ type: 'ping' })
      await delivered
      const buffer = await ctx.startRendering()
      return Math.max(...buffer.getChannelData(1).map(Math.abs))
    },
    { url: file, patch: PATCH },
  )
  expect(peak).toBeGreaterThan(0.01)
  expect(peak).toBeLessThan(1)

  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
})

test('a worklet that fails to load only disables the drone', async ({ page }) => {
  await page.addInitScript(() => {
    AudioWorklet.prototype.addModule = () => Promise.reject(new DOMException('blocked', 'AbortError'))
  })
  await page.goto('./')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-drone', 'failed')
  await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(/^Playing \S+/)
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
})
