import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  banksReady,
  bankStatus,
  bufferFor,
  configureSamples,
  loadBanks,
  pickFormat,
  resetSamples,
  setSongBanks,
  type BankManifest,
  type SampleLoader,
} from './samples'

const buffer = (tag: string, length = 100) =>
  ({ tag, length, numberOfChannels: 2 }) as unknown as AudioBuffer & { tag: string }

const MANIFEST: BankManifest = {
  gain: 0.8,
  layers: [
    {
      from: 0,
      to: 0.5,
      samples: [
        { root: 60, file: 'soft-60' },
        { root: 48, file: 'soft-48' },
        { root: 72, file: 'soft-72' },
      ],
    },
    {
      from: 0.5,
      to: 1,
      samples: [
        { root: 48, file: 'loud-48' },
        { root: 60, file: 'loud-60' },
      ],
    },
  ],
}

function fakeLoader(manifests: Record<string, BankManifest> = { piano: MANIFEST }) {
  const gates = new Map<string, (() => void)[]>()
  const calls = { manifest: [] as string[], decode: [] as string[] }
  const loader: SampleLoader = {
    manifest: async (bank) => {
      calls.manifest.push(bank)
      const m = manifests[bank]
      if (!m) throw new Error('no such bank')
      return m
    },
    decode: (bank, file) => {
      calls.decode.push(`${bank}/${file}`)
      if (bank === 'broken') return Promise.reject(new Error('decode'))
      return new Promise((done) => {
        const open = () => done(buffer(file))
        const held = gates.get(bank)
        if (held) held.push(open)
        else open()
      })
    },
  }
  return {
    loader,
    calls,
    hold: (bank: string) => gates.set(bank, []),
    release: (bank: string) => {
      const held = gates.get(bank) ?? []
      gates.delete(bank)
      held.forEach((open) => open())
    },
  }
}

const tag = (id: string, midi: number, velocity: number) =>
  (bufferFor(id, midi, velocity)?.buffer as unknown as { tag: string } | undefined)?.tag

beforeEach(() => resetSamples())
afterEach(() => vi.useRealTimers())

describe('sample banks', () => {
  it('answers null until the bank is decoded, then the nearest root', async () => {
    const { loader } = fakeLoader()
    configureSamples({ loader })
    expect(bufferFor('piano', 60, 1)).toBeNull()
    const loading = loadBanks(['piano'])
    expect(bankStatus('piano')).toBe('loading')
    expect(bufferFor('piano', 60, 1)).toBeNull()
    await loading
    expect(bankStatus('piano')).toBe('ready')
    expect(bufferFor('piano', 60, 1)).not.toBeNull()
  })

  it('shifts the pitch by 2^(semitones/12) from the nearest root, and carries the gain trim', async () => {
    configureSamples({ loader: fakeLoader().loader })
    await loadBanks(['piano'])
    const up = bufferFor('piano', 64, 0.9)
    expect(tag('piano', 64, 0.9)).toBe('loud-60')
    expect(up?.rate).toBeCloseTo(2 ** (4 / 12), 10)
    expect(up?.gain).toBe(0.8)
    const down = bufferFor('piano', 46, 0.9)
    expect(tag('piano', 46, 0.9)).toBe('loud-48')
    expect(down?.rate).toBeCloseTo(2 ** (-2 / 12), 10)
    expect(bufferFor('piano', 60, 0.9)?.rate).toBe(1)
  })

  it('takes the lower root on a tie, and clamps outside the range', async () => {
    configureSamples({ loader: fakeLoader().loader })
    await loadBanks(['piano'])
    expect(tag('piano', 54, 0.9)).toBe('loud-48')
    expect(tag('piano', 100, 0.9)).toBe('loud-60')
    expect(bufferFor('piano', 100, 0.9)?.rate).toBeCloseTo(2 ** (40 / 12), 10)
    expect(tag('piano', 10, 0.9)).toBe('loud-48')
  })

  it('picks the velocity layer by range, the last one taking 1 and the first taking 0', async () => {
    configureSamples({ loader: fakeLoader().loader })
    await loadBanks(['piano'])
    expect(tag('piano', 60, 0)).toBe('soft-60')
    expect(tag('piano', 60, 0.49)).toBe('soft-60')
    expect(tag('piano', 60, 0.5)).toBe('loud-60')
    expect(tag('piano', 60, 1)).toBe('loud-60')
  })

  it('requests a bank once however many callers ask while it loads', async () => {
    const { loader, calls, hold, release } = fakeLoader()
    hold('piano')
    configureSamples({ loader })
    const a = loadBanks(['piano'])
    const b = loadBanks(['piano'])
    const c = banksReady(['piano'], 10_000)
    release('piano')
    await Promise.all([a, b, c])
    expect(calls.manifest).toEqual(['piano'])
    expect(calls.decode).toHaveLength(5)
    await loadBanks(['piano'])
    expect(calls.manifest).toEqual(['piano'])
  })

  it('leaves a bank that fails out of play, and asks again the next time', async () => {
    const { loader, calls } = fakeLoader({ broken: MANIFEST, missing: MANIFEST })
    configureSamples({ loader })
    await expect(loadBanks(['broken'])).resolves.toBeUndefined()
    expect(bankStatus('broken')).toBe('failed')
    expect(bufferFor('broken', 60, 1)).toBeNull()
    await loadBanks(['absent'])
    expect(bankStatus('absent')).toBe('failed')
    await loadBanks(['broken'])
    expect(calls.manifest.filter((b) => b === 'broken')).toHaveLength(2)
  })

  it('stops waiting after the delay and lets the load finish on its own', async () => {
    vi.useFakeTimers()
    const { loader, hold, release } = fakeLoader()
    hold('piano')
    configureSamples({ loader })
    const waiting = banksReady(['piano'], 1500)
    await vi.advanceTimersByTimeAsync(1500)
    await waiting
    expect(bufferFor('piano', 60, 1)).toBeNull()
    release('piano')
    await vi.advanceTimersByTimeAsync(0)
    await loadBanks(['piano'])
    expect(bufferFor('piano', 60, 1)).not.toBeNull()
  })

  describe('cache bound', () => {
    const bank = (n: number): BankManifest => ({
      gain: 1,
      layers: [{ from: 0, to: 1, samples: [{ root: 60, file: `s${n}` }] }],
    })
    // One sample of 100 frames, 2 channels, 4 bytes: 800 bytes a bank.
    const manifests = { a: bank(1), b: bank(2), c: bank(3) }

    it('drops the least recently used banks the song does not use', async () => {
      configureSamples({ loader: fakeLoader(manifests).loader, maxBytes: 1700 })
      await setSongBanks(['a'])
      await setSongBanks(['b'])
      await loadBanks(['a'])
      bufferFor('a', 60, 1)
      await setSongBanks(['c'])
      expect(bankStatus('b')).toBe('idle')
      expect(bankStatus('a')).toBe('ready')
      expect(bankStatus('c')).toBe('ready')
    })

    it('never drops the banks of the current song', async () => {
      configureSamples({ loader: fakeLoader(manifests).loader, maxBytes: 1000 })
      await setSongBanks(['a', 'b', 'c'])
      expect(['a', 'b', 'c'].map(bankStatus)).toEqual(['ready', 'ready', 'ready'])
      await setSongBanks(['c'])
      expect(['a', 'b', 'c'].map(bankStatus)).toEqual(['idle', 'idle', 'ready'])
    })

    it('loads a dropped bank again when asked', async () => {
      const { loader, calls } = fakeLoader(manifests)
      configureSamples({ loader, maxBytes: 800 })
      await setSongBanks(['a'])
      await setSongBanks(['b'])
      expect(bankStatus('a')).toBe('idle')
      await loadBanks(['a'])
      expect(calls.manifest.filter((b) => b === 'a')).toHaveLength(2)
    })
  })
})

describe('loops', () => {
  it('hands the loop points of a recording to the voice, and none for a recording without', async () => {
    const manifest: BankManifest = {
      gain: 1,
      layers: [
        {
          from: 0,
          to: 1,
          samples: [
            { root: 48, file: 'a', loopStart: 1.2, loopEnd: 2.4 },
            { root: 72, file: 'b' },
          ],
        },
      ],
    }
    configureSamples({ loader: fakeLoader({ held: manifest }).loader })
    await loadBanks(['held'])
    expect(bufferFor('held', 50, 1)?.loop).toEqual({ start: 1.2, end: 2.4 })
    expect(bufferFor('held', 70, 1)?.loop).toBeUndefined()
  })
})

describe('format', () => {
  it('takes ogg when the browser plays Vorbis, m4a otherwise', () => {
    expect(pickFormat((t) => (t.includes('vorbis') ? 'probably' : ''))).toBe('ogg')
    expect(pickFormat(() => '')).toBe('m4a')
  })
})
