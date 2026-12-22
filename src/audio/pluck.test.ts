import { describe, expect, it } from 'vitest'
import { BASS_SOUNDS, CHORD_SOUNDS, MELODY_SOUNDS } from './instruments'
import { pluckBuffer, renderString, stringSeconds, type PluckedString } from './pluck'

const RATE = 48000
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

const plucked = Object.entries({ ...CHORD_SOUNDS, ...BASS_SOUNDS, ...MELODY_SOUNDS })
  .filter(([, inst]) => inst.string)
  .map(([id, inst]) => [id, inst.string as PluckedString] as const)

const rms = (samples: Float32Array, from: number, to: number) => {
  let sum = 0
  for (let n = Math.round(from * RATE); n < Math.round(to * RATE); n++) sum += samples[n] ** 2
  return Math.sqrt(sum / ((to - from) * RATE))
}

// The pitch of the window, from the first autocorrelation peak past the first dip that nears the strongest one,
// refined between two samples.
function pitch(samples: Float32Array, from: number, to: number) {
  const a = Math.round(from * RATE)
  const b = Math.round(to * RATE)
  const corr = (lag: number) => {
    let sum = 0
    for (let n = a; n < b - lag; n++) sum += samples[n] * samples[n + lag]
    return sum
  }
  const lags = Array.from({ length: 1200 }, (_, i) => i + 8)
  const values = lags.map(corr)
  const dip = values.findIndex((v) => v < 0)
  const top = Math.max(...values.slice(dip))
  let best = dip
  while (values[best] < 0.9 * top || values[best] < values[best + 1]) best++
  const [l, c, r] = [values[best - 1], values[best], values[best + 1]]
  return RATE / (lags[best] + (0.5 * (l - r)) / (l - 2 * c + r))
}

describe('renderString', () => {
  it('has at least a banjo, a mandolin, an acoustic guitar and an acoustic bass to render', () => {
    expect(plucked.map(([id]) => id)).toEqual(
      expect.arrayContaining(['acousticGuitar', 'acousticBass', 'banjo', 'mandolin']),
    )
  })

  for (const [id, spec] of plucked) {
    describe(id, () => {
      it('stays finite and under full scale, from the lowest to the highest note', () => {
        for (const midi of [28, 40, 52, 60, 72, 84, 96]) {
          const samples = renderString(spec, midi, RATE)
          expect(samples.length).toBe(Math.ceil(stringSeconds(spec) * RATE))
          let peak = 0
          for (const v of samples) {
            expect(Number.isFinite(v)).toBe(true)
            peak = Math.max(peak, Math.abs(v))
          }
          expect(peak).toBeGreaterThan(0.05)
          expect(peak).toBeLessThanOrEqual(0.9 + 1e-6)
          expect(Math.abs(samples[samples.length - 1])).toBe(0)
        }
      })

      it('decays and dies away', () => {
        const samples = renderString(spec, 60, RATE)
        const seconds = stringSeconds(spec)
        expect(rms(samples, 0, 0.1)).toBeGreaterThan(2 * rms(samples, 0.1 + seconds / 3, 0.2 + seconds / 3))
        expect(rms(samples, seconds - 0.1, seconds - 0.02)).toBeLessThan(0.2 * rms(samples, 0, 0.1))
      })

      it('rings at the pitch of the note', () => {
        for (const midi of [40, 52, 60, 69, 79]) {
          const found = pitch(renderString(spec, midi, RATE), 0.25, 0.4)
          const cents = 1200 * Math.log2(found / hz(midi))
          expect(Math.abs(cents), `${id} ${midi}`).toBeLessThan(25)
        }
      })

      it('renders the same samples every time', () => {
        expect(renderString(spec, 64, RATE)).toEqual(renderString(spec, 64, RATE))
      })
    })
  }

  it('tunes a bare string within 5 cents, whatever the period', () => {
    const bare: PluckedString = { decay: 1.5, brightness: 0.5, pick: 0 }
    for (const midi of [45, 57, 64, 76, 88]) {
      const cents = 1200 * Math.log2(pitch(renderString(bare, midi, RATE), 0.2, 0.5) / hz(midi))
      expect(Math.abs(cents), `${midi}`).toBeLessThan(5)
    }
  })

  it('makes a brighter string keep its highs longer', () => {
    const highs = (brightness: number) => {
      const samples = renderString({ decay: 1.5, brightness, pick: 0 }, 55, RATE)
      let diff = 0
      let sum = 0
      for (let n = Math.round(0.3 * RATE); n < Math.round(0.6 * RATE); n++) {
        diff += (samples[n] - samples[n - 1]) ** 2
        sum += samples[n] ** 2
      }
      return diff / sum
    }
    expect(highs(0.9)).toBeGreaterThan(2 * highs(0.2))
  })

  it('beats between two detuned strings', () => {
    const bare: PluckedString = { decay: 1.5, brightness: 0.5, pick: 0 }
    const pair = renderString({ ...bare, courses: [-15, 15] }, 60, RATE)
    const single = renderString(bare, 60, RATE)
    const envelope = (samples: Float32Array) => {
      const values = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8].map((t) => rms(samples, t, t + 0.1))
      return Math.max(...values) / Math.min(...values)
    }
    expect(envelope(pair)).toBeGreaterThan(envelope(single))
  })
})

describe('pluckBuffer', () => {
  it('renders a pitch once per sample rate and hands the same buffer back', () => {
    let created = 0
    const ctx = (sampleRate: number) =>
      ({
        sampleRate,
        createBuffer: (_: number, length: number) => {
          created++
          const data = new Float32Array(length)
          return { length, getChannelData: () => data } as unknown as AudioBuffer
        },
      }) as unknown as BaseAudioContext
    const spec = plucked[0][1]
    const first = pluckBuffer(ctx(RATE), spec, 60)
    expect(pluckBuffer(ctx(RATE), spec, 60)).toBe(first)
    expect(created).toBe(1)
    pluckBuffer(ctx(RATE), spec, 62)
    pluckBuffer(ctx(44100), spec, 60)
    expect(created).toBe(3)
  })
})
