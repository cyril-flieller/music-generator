import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { expect, openSettings, test } from './fixtures.ts'

// The preview under /music-generator/ is how GitHub Pages serves the app: the sample URLs have to resolve from there.
test.use({ baseURL: `http://localhost:${Number(process.env.E2E_PORT ?? 4173) + 1}/music-generator/` })

interface Manifest {
  layers: { samples: { file: string; loopStart?: number; loopEnd?: number }[] }[]
}
const manifestOf = (bank: string) =>
  JSON.parse(readFileSync(`public/samples/${bank}/manifest.json`, 'utf8')) as Manifest
const filesOf = (bank: string) => [...new Set(manifestOf(bank).layers.flatMap((l) => l.samples.map((s) => s.file)))]

const DEMOS = [
  { menu: 'Gymnopedie No. 1', banks: ['piano'], first: /^Playing Intro/ },
  {
    menu: 'The Four Seasons',
    banks: ['violin', 'cello', 'strings', 'spiccato', 'harpsichord'],
    first: /^Playing Spring/,
  },
  { menu: 'La jument de Michao', banks: ['accordion', 'bagpipe', 'picked'], first: /^Playing Intro/ },
  { menu: 'Greensleeves', banks: ['finger', 'picked', 'reed'], first: /^Playing Intro/ },
]

for (const demo of DEMOS) {
  test(`${demo.menu}: the recordings of ${demo.banks.join(', ')} load when the song does, and play`, async ({
    page,
  }) => {
    await page.addInitScript((banks) => {
      const w = window as unknown as { sampled: number }
      w.sampled = 0
      // A note plays from a recording of the songs' banks when its buffer was decoded from a file of one of them.
      const urls = new WeakMap<object, string>()
      const arrayBuffer = Response.prototype.arrayBuffer
      Response.prototype.arrayBuffer = async function (this: Response) {
        const data = await arrayBuffer.call(this)
        urls.set(data, this.url)
        return data
      }
      const decode = BaseAudioContext.prototype.decodeAudioData as (
        this: BaseAudioContext,
        data: ArrayBuffer,
      ) => Promise<AudioBuffer>
      const decoded = new WeakSet<object>()
      BaseAudioContext.prototype.decodeAudioData = async function (this: BaseAudioContext, data: ArrayBuffer) {
        const url = urls.get(data) ?? ''
        const buffer = await decode.call(this, data)
        if (banks.some((bank) => url.includes(`/samples/${bank}/`))) decoded.add(buffer)
        return buffer
      } as typeof BaseAudioContext.prototype.decodeAudioData
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer && decoded.has(this.buffer)) w.sampled++
        return start.apply(this, args)
      }
    }, demo.banks)
    const fetched = new Set<string>()
    page.on('response', (r) => {
      const { pathname } = new URL(r.url())
      if (pathname.startsWith('/music-generator/samples/') && r.status() === 200) fetched.add(pathname)
    })

    await page.goto('/')
    await openSettings(page)
    await page.getByRole('button', { name: 'Load demo' }).click()
    await page.getByRole('menuitem', { name: demo.menu }).click()
    await expect(page.getByRole('list', { name: /^Parts, / })).toBeVisible()

    for (const bank of demo.banks) {
      const root = `/music-generator/samples/${bank}/`
      await expect
        .poll(() => [...fetched].filter((p) => p.startsWith(root) && !p.endsWith('.json')).length, {
          message: `the ${bank} bank is requested when the song loads`,
        })
        .toBe(filesOf(bank).length)
      expect(fetched).toContain(`${root}manifest.json`)
      const formats = new Set(
        [...fetched].filter((p) => p.startsWith(root) && !p.endsWith('.json')).map((p) => p.slice(-4)),
      )
      expect(formats.size, `${bank} is read in one format`).toBe(1)
    }

    await page.getByRole('button', { name: 'Play song' }).click()
    await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(demo.first)
    await expect.poll(() => page.evaluate(() => (window as unknown as { sampled: number }).sampled)).toBeGreaterThan(0)
    await page.getByRole('button', { name: 'Stop' }).first().click()
  })
}

const BANKS = readdirSync('public/samples').filter((d) => existsSync(`public/samples/${d}/manifest.json`))

test('the ogg files decode, and the m4a files wherever the browser plays AAC', async ({ page }, testInfo) => {
  await page.goto('/')
  const probe = (url: string) =>
    page.evaluate(async (url) => {
      const res = await fetch(url)
      const ctx = new OfflineAudioContext(2, 1, 44100)
      try {
        const buffer = await ctx.decodeAudioData(await res.arrayBuffer())
        let peak = 0
        for (const v of buffer.getChannelData(0)) peak = Math.max(peak, Math.abs(v))
        return { ok: true, seconds: buffer.duration, channels: buffer.numberOfChannels, peak }
      } catch {
        return { ok: false, seconds: 0, channels: 0, peak: 0 }
      }
    }, url)
  const aac = await page.evaluate(() => new Audio().canPlayType('audio/mp4; codecs="mp4a.40.2"'))
  testInfo.annotations.push({ type: 'aac', description: `canPlayType "${aac}"` })

  for (const bank of BANKS) {
    const files = filesOf(bank)
    const file = files[Math.floor(files.length / 2)]
    const ogg = await probe(`samples/${bank}/${file}.ogg`)
    expect(ogg.ok, `${bank}/${file}.ogg decodes`).toBe(true)
    expect(ogg.seconds, `${bank}/${file}.ogg is not trimmed to nothing`).toBeGreaterThan(0.5)
    expect(ogg.seconds).toBeLessThan(10)
    expect(ogg.peak, `${bank}/${file}.ogg is not silent`).toBeGreaterThan(0.01)
    expect(ogg.peak, `${bank}/${file}.ogg does not clip`).toBeLessThan(1.5)

    const m4a = await probe(`samples/${bank}/${file}.m4a`)
    if (aac) {
      expect(m4a.ok, `${bank}/${file}.m4a decodes`).toBe(true)
      expect(Math.abs(m4a.seconds - ogg.seconds), `${bank}/${file}: same length in both formats`).toBeLessThan(0.1)
    }
  }
})

// What the loop of a sustained recording has to be: where it wraps around the signal moves no more than the signal moves
// between two of its samples anywhere in the loop, which a click would exceed, give or take the noise of the codec: the
// script checks the seam of the audio before it is encoded against 1 step, a low note decoded from Vorbis or AAC reads up to
// about 2 steps because its steps are smaller than that noise.
const SEAM = 2.5

const LOOPED = BANKS.flatMap((bank) => {
  const seen = new Map<string, { loopStart: number; loopEnd: number }>()
  for (const layer of manifestOf(bank).layers)
    for (const s of layer.samples)
      if (s.loopStart !== undefined && s.loopEnd !== undefined)
        seen.set(s.file, { loopStart: s.loopStart, loopEnd: s.loopEnd })
  return seen.size > 0 ? [{ bank, loops: [...seen].map(([file, l]) => ({ file, ...l })) }] : []
})

test('the loops of the sustained banks wrap around without a click', async ({ page }) => {
  await page.goto('/')
  expect(LOOPED.map((l) => l.bank)).toEqual(expect.arrayContaining(['violin', 'strings', 'cello', 'flute']))
  const aac = await page.evaluate(() => new Audio().canPlayType('audio/mp4; codecs="mp4a.40.2"'))
  const worst: string[] = []
  for (const { bank, loops } of LOOPED) {
    for (const ext of aac ? ['ogg', 'm4a'] : ['ogg']) {
      const seams = await page.evaluate(
        async ({ bank, loops, ext }) => {
          const ctx = new OfflineAudioContext(2, 1, 44100)
          const out: { file: string; jump: number; step: number; end: number; seconds: number }[] = []
          for (const { file, loopStart, loopEnd } of loops) {
            const buffer = await ctx.decodeAudioData(
              await (await fetch(`samples/${bank}/${file}.${ext}`)).arrayBuffer(),
            )
            const from = Math.round(loopStart * buffer.sampleRate)
            const to = Math.round(loopEnd * buffer.sampleRate)
            let jump = 0
            let step = 0
            for (let c = 0; c < buffer.numberOfChannels; c++) {
              const x = buffer.getChannelData(c)
              jump = Math.max(jump, Math.abs(x[to - 1] - x[from]))
              for (let k = from; k < to - 1; k++) step = Math.max(step, Math.abs(x[k + 1] - x[k]))
            }
            out.push({ file, jump, step, end: loopEnd, seconds: buffer.duration })
          }
          return out
        },
        { bank, loops, ext },
      )
      for (const s of seams) {
        expect(s.end, `${bank}/${s.file}.${ext}: the loop ends inside the file`).toBeLessThan(s.seconds)
        expect(
          s.jump,
          `${bank}/${s.file}.${ext}: the seam against the largest step of ${s.step.toFixed(5)}`,
        ).toBeLessThanOrEqual(SEAM * s.step)
        worst.push(`${bank}/${s.file}.${ext} ${(s.jump / s.step).toFixed(2)}`)
      }
    }
  }
  console.log(
    `worst seams in steps: ${worst
      .sort((a, b) => Number(b.split(' ')[1]) - Number(a.split(' ')[1]))
      .slice(0, 5)
      .join(', ')}`,
  )
})

test('a song with a hall loads the measured impulse, and the hall runs on it', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { convolved: number[] }
    w.convolved = []
    const set = Object.getOwnPropertyDescriptor(ConvolverNode.prototype, 'buffer')?.set
    Object.defineProperty(ConvolverNode.prototype, 'buffer', {
      configurable: true,
      get: Object.getOwnPropertyDescriptor(ConvolverNode.prototype, 'buffer')?.get,
      set(buffer: AudioBuffer | null) {
        if (buffer) w.convolved.push(Number(buffer.duration.toFixed(2)))
        set?.call(this, buffer)
      },
    })
  })
  const fetched: string[] = []
  page.on('response', (r) => {
    const { pathname } = new URL(r.url())
    if (pathname.startsWith('/music-generator/samples/ir/') && r.status() === 200) fetched.push(pathname)
  })

  await page.goto('/')
  await openSettings(page)
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name: 'Gymnopedie No. 1' }).click()
  await expect(page.getByRole('list', { name: /^Parts, / })).toBeVisible()
  await expect.poll(() => fetched.length, { message: 'the hall is requested when the song loads' }).toBe(2)
  expect(fetched).toContain('/music-generator/samples/ir/hall/manifest.json')
  expect(fetched.filter((p) => /\.(ogg|m4a)$/.test(p))).toHaveLength(1)

  await page.getByRole('button', { name: 'Play song' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Playing / })).toHaveText(/^Playing Intro/)
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { convolved: number[] }).convolved.includes(1.5)))
    .toBe(true)
  await page.getByRole('button', { name: 'Stop' }).first().click()
})

test('the hall impulse decodes in both formats, with no DC, a smooth end and a decaying tail', async ({ page }) => {
  await page.goto('/')
  const aac = await page.evaluate(() => new Audio().canPlayType('audio/mp4; codecs="mp4a.40.2"'))
  for (const ext of aac ? ['ogg', 'm4a'] : ['ogg']) {
    const ir = await page.evaluate(async (url) => {
      const ctx = new OfflineAudioContext(2, 1, 44100)
      const buffer = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer())
      const rate = buffer.sampleRate
      const rms = (x: Float32Array, from: number, to: number) => {
        let sum = 0
        for (let i = from; i < to; i++) sum += x[i] * x[i]
        return Math.sqrt(sum / Math.max(1, to - from))
      }
      const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)]
      let dot = 0
      let peak = 0
      for (let i = 0; i < left.length; i++) {
        dot += left[i] * right[i]
        peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
      }
      const channels = [left, right].map((x) => {
        let mean = 0
        for (let i = 0; i < x.length; i++) mean += x[i]
        const all = rms(x, 0, x.length)
        return {
          dc: Math.abs(mean / x.length) / all,
          first: rms(x, Math.round(0.02 * rate), Math.round(0.12 * rate)),
          last: rms(x, x.length - Math.round(0.3 * rate), x.length - Math.round(0.05 * rate)),
          start: rms(x, 0, Math.round(0.008 * rate)),
          end: rms(x, x.length - Math.round(0.005 * rate), x.length),
          all,
        }
      })
      const energy = (x: Float32Array) => rms(x, 0, x.length) ** 2
      return {
        seconds: buffer.duration,
        channels: buffer.numberOfChannels,
        peak,
        correlation: dot / Math.sqrt(energy(left) * energy(right) * left.length ** 2),
        per: channels,
      }
    }, `samples/ir/hall/hall.${ext}`)
    expect(ir.channels, ext).toBe(2)
    expect(ir.seconds, `${ext} is about as long as the natural decay`).toBeGreaterThan(1.2)
    expect(ir.seconds, `${ext} is no longer than the procedural hall`).toBeLessThan(2.5)
    expect(ir.peak, `${ext} does not clip`).toBeLessThan(1)
    expect(Math.abs(ir.correlation), `${ext} has two decorrelated channels`).toBeLessThan(0.5)
    for (const c of ir.per) {
      expect(c.dc, `${ext} has no DC`).toBeLessThan(0.02)
      expect(c.start, `${ext} has no direct sound in its first 8 ms`).toBeLessThan(0.02 * c.first)
      expect(20 * Math.log10(c.last / c.first), `${ext} decays by at least 25 dB`).toBeLessThan(-25)
      expect(c.end, `${ext} ends in silence`).toBeLessThan(0.001 * c.first)
    }
  }
})
