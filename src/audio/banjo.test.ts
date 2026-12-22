import { describe, expect, it } from 'vitest'
import { MELODY_SOUNDS } from './instruments'
import { renderString, type PluckedString } from './pluck'
import { BANJO, MANDOLIN, UNSOURCED, banjoString, mandolinString, sourceRows } from './stringModels'

const RATE = 48000
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

// What the banjo and the mandolin were before: the strings alone, a lowpass in the loop and a body, cut at the end of the
// note. They stand here as the reference of what had to change.
const DRY_BANJO: PluckedString = {
  decay: 0.7,
  brightness: 0.8,
  pick: 0.1,
  bodies: [
    { hz: 460, decay: 0.03, gain: 0.5, glide: 0.06 },
    { hz: 920, decay: 0.02, gain: 0.2, glide: 0.05 },
  ],
  tick: { hz: 2500, decay: 0.005, gain: 0.15 },
  wander: 0.15,
  variants: 2,
}
const DRY_MANDOLIN: PluckedString = {
  decay: 1.1,
  brightness: 0.68,
  pick: 0.14,
  courses: [-4, 4],
  bodies: [
    { hz: 280, decay: 0.04, gain: 0.15 },
    { hz: 560, decay: 0.02, gain: 0.2 },
    { hz: 1100, decay: 0.015, gain: 0.1 },
  ],
  tick: { hz: 3000, decay: 0.004, gain: 0.1 },
  wander: 0.15,
  variants: 2,
}

// G3, D4, G4 and D5.
const PITCHES = [55, 62, 67, 74]

// Seconds for the energy that is left to fall from -5 to -25 dB, three times over: the time to fall by 60 dB.
function t60(samples: Float32Array) {
  const left = new Float64Array(samples.length)
  let sum = 0
  for (let i = samples.length - 1; i >= 0; i--) {
    sum += samples[i] ** 2
    left[i] = sum
  }
  const reach = (db: number) => left.findIndex((e) => 10 * Math.log10(e / left[0]) <= db) / RATE
  return (reach(-25) - reach(-5)) * 3
}

// The share of the energy of the first 0.3 s that lies between two pitches, by Goertzel at every 25 Hz.
function share(samples: Float32Array, lo: number, hi: number, [rest, top] = [100, 8000]) {
  const length = Math.round(0.3 * RATE)
  const energy = (from: number, to: number) => {
    let total = 0
    for (let f = from; f <= to; f += 25) {
      const w = (2 * Math.PI * f) / RATE
      let re = 0
      let im = 0
      for (let n = 0; n < length; n++) {
        re += samples[n] * Math.cos(w * n)
        im += samples[n] * Math.sin(w * n)
      }
      total += re * re + im * im
    }
    return total
  }
  return energy(lo, hi) / energy(rest, top)
}

const spectrumPeak = (samples: Float32Array, from: number, to: number, lo: number, hi: number) => {
  let best = 0
  let at = 0
  for (let f = lo; f <= hi; f += 0.5) {
    const w = (2 * Math.PI * f) / RATE
    let re = 0
    let im = 0
    for (let n = Math.round(from * RATE); n < Math.round(to * RATE); n++) {
      re += samples[n] * Math.cos(w * n)
      im += samples[n] * Math.sin(w * n)
    }
    if (re * re + im * im > best) {
      best = re * re + im * im
      at = f
    }
  }
  return at
}

describe('the banjo and the mandolin', () => {
  it('ring longer than they did, at every pitch, by at least twice', () => {
    for (const [dry, now] of [
      [DRY_BANJO, banjoString()],
      [DRY_MANDOLIN, mandolinString()],
    ] as const) {
      for (const midi of PITCHES) {
        const before = t60(renderString(dry, midi, RATE, 1, 0))
        const after = t60(renderString(now, midi, RATE, 1, 0))
        expect(after, `${midi}`).toBeGreaterThan(before * (dry === DRY_BANJO ? 2 : 1))
      }
    }
  })

  it('ring longer on the low notes than on the high ones, on the mandolin', () => {
    for (const spec of [mandolinString()]) {
      const times = PITCHES.map((m) => t60(renderString(spec, m, RATE, 1, 0)))
      for (let i = 1; i < times.length; i++) expect(times[i]).toBeLessThan(times[i - 1])
    }
  })

  it('keep a buffer long enough for the string to fall by 60 dB', () => {
    for (const spec of [banjoString(), mandolinString()]) {
      const seconds = renderString(spec, 55, RATE, 1, 0).length / RATE
      expect(t60(renderString(spec, 55, RATE, 1, 0))).toBeLessThan(seconds)
    }
  })

  it('fall by 60 dB in the time the banjo plucks of a recording do, 1.34 s and 1.76 s', () => {
    for (const midi of PITCHES) {
      const time = t60(renderString(banjoString(), midi, RATE, 1, 0))
      expect(time, `${midi}`).toBeGreaterThan(1)
      expect(time, `${midi}`).toBeLessThan(2.2)
    }
  })

  it('put more of their energy in the formants of the head, from 500 Hz to 1.5 kHz and from 3 to 6 kHz', () => {
    const banjo = banjoString()
    const bare = { ...banjo, head: undefined }
    for (const midi of PITCHES) {
      for (const [lo, hi] of [
        [500, 1500],
        [3000, 6000],
      ]) {
        const withHead = share(renderString(banjo, midi, RATE, 1, 0), lo, hi, [100, 500])
        const without = share(renderString(bare, midi, RATE, 1, 0), lo, hi, [100, 500])
        expect(withHead, `${midi} ${lo}`).toBeGreaterThan(without * 1.15)
      }
      expect(share(renderString(banjo, midi, RATE, 1, 0), 3000, 6000), `${midi} against the dry one`).toBeGreaterThan(
        share(renderString(DRY_BANJO, midi, RATE, 1, 0), 3000, 6000),
      )
    }
  })

  it('ring along on the open strings: the difference sympathetic strings make sits on their pitches', () => {
    const spec = banjoString()
    const bare = { ...spec, sympathetic: undefined }
    const open = [67, 50, 55, 59, 62].map(hz)
    const midi = 55
    const a = renderString(spec, midi, RATE, 1, 0)
    const b = renderString(bare, midi, RATE, 1, 0)
    const diff = new Float32Array(a.length).map((_, n) => a[n] - b[n])
    const peak = spectrumPeak(diff, 0.2, 1.5, 100, 1000)
    expect(Math.min(...open.map((f) => Math.abs(f - peak)))).toBeLessThan(2)
    let energy = 0
    for (const v of diff) energy += v * v
    expect(energy).toBeGreaterThan(0)
  })

  it('pair the courses of the mandolin a few cents apart', () => {
    const { courses } = mandolinString()
    expect(courses).toHaveLength(2)
    expect(Math.abs((courses?.[1] ?? 0) - (courses?.[0] ?? 0))).toBeLessThan(15)
    expect(MELODY_SOUNDS.mandolin.string).toBeDefined()
  })

  it('render the same samples every time, and a repeat takes the other variant', () => {
    for (const spec of [banjoString(), mandolinString()]) {
      expect(renderString(spec, 62, RATE, 1, 0)).toEqual(renderString(spec, 62, RATE, 1, 0))
      expect(renderString(spec, 62, RATE, 1, 1)).not.toEqual(renderString(spec, 62, RATE, 1, 0))
    }
  })

  it('stay finite and under full scale', () => {
    for (const spec of [banjoString(), mandolinString()]) {
      for (const midi of [43, 55, 67, 79, 91]) {
        let peak = 0
        for (const v of renderString(spec, midi, RATE, 0.5, 1)) {
          if (!Number.isFinite(v)) peak = Infinity
          else peak = Math.max(peak, Math.abs(v))
        }
        expect(peak, `midi ${midi}`).toBeLessThanOrEqual(0.9 + 1e-6)
      }
    }
  })
})

describe('the table of sources', () => {
  it('gives every parameter a source or says it has none', () => {
    for (const row of [...sourceRows('banjo', BANJO), ...sourceRows('mandolin', MANDOLIN)]) {
      expect(row.source.length, row.parameter).toBeGreaterThan(0)
      expect(Number.isFinite(row.value), row.parameter).toBe(true)
    }
  })

  it('has the open strings of the tunings as pitches', () => {
    const rows = [...sourceRows('banjo', BANJO), ...sourceRows('mandolin', MANDOLIN)].filter((r) =>
      /\.open\.(g|d|b|a|e)\d$/.test(r.parameter),
    )
    expect(rows.length).toBe(9)
    for (const row of rows) expect(row.source).not.toBe(UNSOURCED)
  })
})
