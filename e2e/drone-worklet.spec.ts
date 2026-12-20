import { readdirSync } from 'node:fs'
import { expect, test } from './fixtures.ts'

test.use({ baseURL: 'http://localhost:4174/music-generator/' })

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

  const peak = await page.evaluate(async (url) => {
    const ctx = new OfflineAudioContext(2, 4800, 48000)
    await ctx.audioWorklet.addModule(url)
    const node = new AudioWorkletNode(ctx, 'drone', { numberOfInputs: 0, outputChannelCount: [2] })
    node.parameters.get('level')!.value = 0.5
    node.connect(ctx.destination)
    const buffer = await ctx.startRendering()
    return Math.max(...buffer.getChannelData(1).map(Math.abs))
  }, file)
  expect(peak).toBeGreaterThan(0.4)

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
