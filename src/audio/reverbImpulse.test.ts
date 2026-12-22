import { describe, expect, it } from 'vitest'
import type { ReverbSpace } from './fx'
import { impulse } from './fxNodes'
import { seededRng } from '../theory/random'

const SAMPLE_RATE = 44100
const SPACE_IDS: ReverbSpace[] = ['room', 'hall', 'plate']
const SECONDS: Record<ReverbSpace, number> = { room: 0.7, hall: 2.4, plate: 1.6 }
const PRE_DELAY: Record<ReverbSpace, number> = { room: 0.008, hall: 0.025, plate: 0.003 }
// The decay exponent of the white-noise impulse the reverb used before.
const OLD_DECAY: Record<ReverbSpace, number> = { room: 2.5, hall: 3, plate: 2 }

const ctx = {
  sampleRate: SAMPLE_RATE,
  createBuffer: (channels: number, length: number) => {
    const data = Array.from({ length: channels }, () => new Float32Array(length))
    return { length, numberOfChannels: channels, sampleRate: SAMPLE_RATE, getChannelData: (c: number) => data[c] }
  },
} as unknown as AudioContext

const build = (space: ReverbSpace) => {
  const buffer = impulse(ctx, space)
  return [buffer.getChannelData(0), buffer.getChannelData(1)]
}

const energy = (data: Float32Array, from = 0, to = data.length) => {
  let sum = 0
  for (let i = from; i < to; i++) sum += data[i] * data[i]
  return sum
}

const db = (ratio: number) => 10 * Math.log10(ratio)

function lowpass(data: Float32Array, hz: number) {
  const a = 1 - Math.exp((-2 * Math.PI * hz) / SAMPLE_RATE)
  const out = new Float32Array(data.length)
  let one = 0
  let two = 0
  for (let i = 0; i < data.length; i++) {
    one += a * (data[i] - one)
    two += a * (one - two)
    out[i] = two
  }
  return out
}

function highpass(data: Float32Array, hz: number) {
  const low = lowpass(data, hz)
  return data.map((x, i) => x - low[i])
}

// Mean square of the previous impulse: white noise under (1 - i / length) ** decay.
function oldEnergy(space: ReverbSpace) {
  const length = Math.floor(SAMPLE_RATE * SECONDS[space])
  const rng = seededRng(7)
  let sum = 0
  for (let i = 0; i < length; i++) sum += ((rng() * 2 - 1) * (1 - i / length) ** OLD_DECAY[space]) ** 2
  return sum / length
}

describe.each(SPACE_IDS)('impulse %s', (space) => {
  const [left, right] = build(space)

  it('has the length of the space', () => {
    expect(left.length).toBe(Math.floor(SAMPLE_RATE * SECONDS[space]))
    expect(right.length).toBe(left.length)
  })

  it('is silent during the pre-delay and sounds right after', () => {
    const start = Math.floor(SAMPLE_RATE * PRE_DELAY[space])
    for (const data of [left, right]) {
      expect(energy(data, 0, start)).toBe(0)
      expect(energy(data, start, start + Math.floor(SAMPLE_RATE * 0.05))).toBeGreaterThan(0)
    }
  })

  it('falls steadily to about -60 dB at the end', () => {
    for (const data of [left, right]) {
      const windows = 10
      const size = Math.floor(data.length / windows)
      const levels = Array.from({ length: windows }, (_, w) => energy(data, w * size, (w + 1) * size) / size)
      for (let w = 1; w < windows; w++) expect(levels[w]).toBeLessThan(levels[w - 1])
      const drop = db(levels[windows - 1] / levels[0])
      expect(drop).toBeLessThan(-50)
      expect(drop).toBeGreaterThan(-110)
    }
  })

  it('loses its highs before its lows', () => {
    for (const data of [left, right]) {
      const third = Math.floor(data.length / 3)
      const high = highpass(data, 4000)
      const low = lowpass(data, 500)
      const early = db(energy(high, 0, third) / energy(low, 0, third))
      const late = db(energy(high, 2 * third) / energy(low, 2 * third))
      expect(late).toBeLessThan(early - 6)
    }
  })

  it('has decorrelated channels', () => {
    let dot = 0
    for (let i = 0; i < left.length; i++) dot += left[i] * right[i]
    expect(Math.abs(dot / Math.sqrt(energy(left) * energy(right)))).toBeLessThan(0.1)
  })

  it('has no DC offset', () => {
    for (const data of [left, right]) {
      const mean = data.reduce((a, x) => a + x, 0) / data.length
      expect(Math.abs(mean)).toBeLessThan(1e-3 * Math.sqrt(energy(data) / data.length))
    }
  })

  it('is the same on every call', () => {
    const [again] = build(space)
    expect(Array.from(again)).toEqual(Array.from(left))
  })

  it('keeps the energy of the previous impulse within 1 dB', () => {
    const now = (energy(left) + energy(right)) / (2 * left.length)
    expect(Math.abs(db(now / oldEnergy(space)))).toBeLessThan(1)
  })
})

describe('impulse early reflections', () => {
  // Peak over rms of the first 30 ms after the pre-delay: noise alone stays under 2, a tap stands well above.
  const crest = (data: Float32Array, space: ReverbSpace) => {
    const from = Math.floor(SAMPLE_RATE * PRE_DELAY[space])
    const to = from + Math.floor(SAMPLE_RATE * 0.03)
    let peak = 0
    for (let i = from; i < to; i++) peak = Math.max(peak, Math.abs(data[i]))
    return peak / Math.sqrt(energy(data, from, to) / (to - from))
  }

  it.each(['room', 'hall'] as const)('puts taps in each channel of the %s', (space) => {
    for (const data of build(space)) expect(crest(data, space)).toBeGreaterThan(4)
  })

  it('leaves the plate dense from the start, with no discrete tap', () => {
    for (const data of build('plate')) expect(crest(data, 'plate')).toBeLessThan(2.5)
  })
})
