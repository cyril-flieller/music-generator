import { describe, expect, it } from 'vitest'
import { defaultDrone } from '../../song/scene'
import type { Corners, DroneParam, SceneDrone } from '../../theory/droneTypes'
import { DroneEngine, STOP_FADE, partialRatio, type DroneMessage } from './engine'

const RATE = 48000
const BLOCK = 128

const flat = (v: number): Corners => [v, v, v, v]

// One plain oscillator per voice, filter open, no drive: the patch the spectral checks need.
function plain(patch: Partial<Record<DroneParam, number>> = {}, base: SceneDrone = defaultDrone()): SceneDrone {
  const corners = { ...base.corners }
  const values: Partial<Record<DroneParam, number>> = {
    swLevel: 100,
    swVoices: 0,
    swDetune: 0,
    swShape: 200 / 3,
    drive: 0,
    width: 0,
    hLevel: 0,
    aLevel: 0,
    ...patch,
  }
  for (const [k, v] of Object.entries(values)) corners[k as DroneParam] = flat(v)
  return {
    ...base,
    corners,
    path: { ...base.path, mode: 'still' },
    layers: { ...base.layers, filter: false },
    notes: { ...base.notes, voices: [true, false, false, false] },
  }
}

function render(engine: DroneEngine, seconds: number, from = 0) {
  const n = Math.round(seconds * RATE)
  const left = new Float32Array(n)
  const right = new Float32Array(n)
  const l = new Float32Array(BLOCK)
  const r = new Float32Array(BLOCK)
  for (let i = 0; i < n; i += BLOCK) {
    const len = Math.min(BLOCK, n - i)
    engine.process(l, r, len, from + i)
    left.set(l.subarray(0, len), i)
    right.set(r.subarray(0, len), i)
  }
  return { left, right }
}

const peak = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length)

// Power of one frequency, the Goertzel way.
function power(x: Float32Array, hz: number) {
  const w = (2 * Math.PI * hz) / RATE
  const c = 2 * Math.cos(w)
  let s1 = 0
  let s2 = 0
  for (const v of x) {
    const s = v + c * s1 - s2
    s2 = s1
    s1 = s
  }
  return s1 * s1 + s2 * s2 - c * s1 * s2
}

const started = (patch: SceneDrone, voices = [69, 57, 52, 45], fade = 0.01) => {
  const e = new DroneEngine(RATE)
  const msgs: DroneMessage[] = [
    { type: 'clock', at: 0, bars: 0, bpm: 120 },
    { type: 'patch', at: 0, patch, fade },
    { type: 'notes', at: 0, voices, glide: 0 },
  ]
  msgs.forEach((m) => e.post(m))
  return e
}

describe('DroneEngine', () => {
  it('stays silent and idle until a patch arrives', () => {
    const e = new DroneEngine(RATE)
    expect(e.idle()).toBe(true)
    expect(peak(render(e, 0.1).left)).toBe(0)
  })

  it('makes a finite, bounded sound with the default patch', () => {
    const e = started(defaultDrone())
    const { left, right } = render(e, 1)
    expect(left.every(Number.isFinite) && right.every(Number.isFinite)).toBe(true)
    expect(rms(left.subarray(RATE / 2))).toBeGreaterThan(0.01)
    expect(peak(left)).toBeLessThan(1)
    expect(peak(right)).toBeLessThan(1)
  })

  it('stays bounded at the loudest settings', () => {
    const loud = plain({ swVoices: 100, swDetune: 100, drive: 100, res: 100, swShape: 100, width: 100 })
    const e = started({
      ...loud,
      layers: { ...loud.layers, filter: true },
      notes: { ...loud.notes, voices: [true, true, true, true] },
    })
    const { left } = render(e, 1)
    expect(left.every(Number.isFinite)).toBe(true)
    expect(peak(left)).toBeLessThan(1.2)
  })

  it('renders the same samples every time', () => {
    const a = render(started(defaultDrone()), 0.3).left
    const b = render(started(defaultDrone()), 0.3).left
    expect(a).toEqual(b)
  })

  it('plays the voice pitches it is given', () => {
    const { left } = render(started(plain({ swShape: 0 })), 0.5)
    const tail = left.subarray(RATE * 0.2)
    expect(power(tail, 440)).toBeGreaterThan(power(tail, 466.16) * 100)
  })

  it('keeps the aliasing of a high saw well under its fundamental', () => {
    const high = 69 + 12 * Math.log2(5000 / 440)
    const { left } = render(started(plain(), [high, 0, 0, 0]), 0.5)
    const tail = left.subarray(RATE * 0.2)
    // The 6th harmonic, 30 kHz, folds back to 18 kHz.
    const ratio = power(tail, 18000) / power(tail, 5000)
    expect(10 * Math.log10(ratio)).toBeLessThan(-25)
  })

  it('fades in over the given time', () => {
    const { left } = render(started(plain({ swShape: 0 }), [69, 0, 0, 0], 0.5), 1)
    const early = rms(left.subarray(0, RATE * 0.05))
    const late = rms(left.subarray(RATE * 0.6, RATE * 0.7))
    expect(early).toBeLessThan(late / 4)
  })

  it('glides to the next notes instead of jumping', () => {
    const e = started(plain({ swShape: 0 }), [69, 0, 0, 0])
    e.post({ type: 'notes', at: 0.5, voices: [81, 0, 0, 0], glide: 0.5 })
    const { left } = render(e, 1.5)
    const mid = left.subarray(RATE * 0.7, RATE * 0.8)
    const end = left.subarray(RATE * 1.2)
    expect(power(end, 880)).toBeGreaterThan(power(end, 440) * 100)
    expect(power(mid, 880)).toBeLessThan(power(end, 880) / 2)
  })

  it('is silent soon after a stop and goes idle', () => {
    const e = started(defaultDrone())
    render(e, 0.5)
    e.post({ type: 'stop' })
    const { left } = render(e, STOP_FADE + 0.1, RATE / 2)
    expect(peak(left.subarray(Math.round(STOP_FADE * RATE) + 10))).toBe(0)
    expect(e.idle()).toBe(true)
  })

  it('releases over the fade out at its time', () => {
    const e = started(plain({ swShape: 0 }), [69, 0, 0, 0])
    e.post({ type: 'release', at: 0.5, fade: 1 })
    const { left } = render(e, 2)
    expect(rms(left.subarray(RATE * 0.4, RATE * 0.5))).toBeGreaterThan(0.05)
    const half = rms(left.subarray(RATE, RATE * 1.05))
    expect(half).toBeGreaterThan(0)
    expect(half).toBeLessThan(rms(left.subarray(RATE * 0.4, RATE * 0.5)))
    expect(peak(left.subarray(RATE * 1.6))).toBe(0)
    expect(e.idle()).toBe(true)
  })

  it('crossfades to a patch with another filter type without a gap', () => {
    const a = plain({ swShape: 0 })
    const e = started(a, [69, 0, 0, 0])
    e.post({ type: 'patch', at: 0.5, patch: { ...a, filter: 'bandpass' }, fade: 0.2 })
    const { left } = render(e, 1)
    for (let t = 0.3; t < 0.95; t += 0.05) expect(rms(left.subarray(RATE * t, RATE * (t + 0.05)))).toBeGreaterThan(0.05)
  })

  it('starts again right after a stop', () => {
    const e = started(plain({ swShape: 0 }), [69, 0, 0, 0])
    render(e, 0.3)
    e.post({ type: 'stop' })
    e.post({ type: 'patch', at: 0.35, patch: plain({ swShape: 0 }), fade: 0.01 })
    e.post({ type: 'notes', at: 0.35, voices: [69, 0, 0, 0], glide: 0 })
    const { left } = render(e, 1, RATE * 0.3)
    expect(rms(left.subarray(RATE * 0.5))).toBeGreaterThan(0.05)
  })

  describe('harmonics', () => {
    const only = (patch: Partial<Record<DroneParam, number>>, partials?: number[]) => {
      const p = plain({ swLevel: 0, hLevel: 100, hTilt: 75, hStretch: 0, ...patch })
      return partials ? { ...p, partials } : p
    }
    const table = (...on: number[]) => Array.from({ length: 16 }, (_, i) => (on.includes(i + 1) ? 100 : 0))

    it('plays the partials of the table at whole multiples of the voice', () => {
      const { left } = render(started(only({}, table(1, 3)), [57, 0, 0, 0]), 0.5)
      const tail = left.subarray(RATE * 0.2)
      expect(power(tail, 660)).toBeGreaterThan(power(tail, 440) * 100)
      expect(power(tail, 220)).toBeGreaterThan(power(tail, 440) * 100)
    })

    it('stretches the upper partials away from harmonic', () => {
      const { left } = render(started(only({ hStretch: 100 }, table(5)), [57, 0, 0, 0]), 0.5)
      const tail = left.subarray(RATE * 0.2)
      const stretched = 220 * partialRatio(5, 1)
      expect(power(tail, stretched)).toBeGreaterThan(power(tail, 1100) * 100)
    })

    it('drops partials above the top of the band instead of folding them back', () => {
      const high = 69 + 12 * Math.log2(6000 / 440)
      const { left } = render(started(only({}, table(1, 4)), [high, 0, 0, 0]), 0.5)
      const tail = left.subarray(RATE * 0.2)
      // The 4th partial would be 24 kHz and fold to 24 kHz exactly at 48 kHz: check its neighbours instead.
      expect(power(tail, 6000)).toBeGreaterThan(0)
      expect(power(tail, 23500) / power(tail, 6000)).toBeLessThan(1e-3)
    })
  })

  describe('air', () => {
    it('adds band limited noise around its colour, with no pitch', () => {
      const p = plain({ swLevel: 0, aLevel: 100, aColor: 50, aFlutter: 0 })
      const { left } = render(
        started(
          p,
          [0, 0, 0, 0].map(() => 60),
        ),
        1,
      )
      const tail = left.subarray(RATE * 0.2)
      expect(rms(tail)).toBeGreaterThan(0.001)
      expect(left.every(Number.isFinite)).toBe(true)
    })

    it('flutters the noise level when asked', () => {
      const flat = plain({ swLevel: 0, aLevel: 100, aFlutter: 0 })
      const fluttery = plain({ swLevel: 0, aLevel: 100, aFlutter: 100 })
      const spread = (p: SceneDrone) => {
        const { left } = render(started(p, [60, 0, 0, 0]), 2)
        const chunks = Array.from({ length: 30 }, (_, i) =>
          rms(left.subarray(RATE * (0.5 + i * 0.05), RATE * (0.55 + i * 0.05))),
        )
        return Math.max(...chunks) / Math.min(...chunks)
      }
      expect(spread(fluttery)).toBeGreaterThan(spread(flat) * 1.5)
    })
  })

  describe('filter types', () => {
    for (const filter of ['lowpass', 'bandpass', 'formant', 'comb'] as const) {
      it(`keeps ${filter} finite and bounded at full resonance and drive`, () => {
        const p = plain({ res: 100, drive: 100, cutoff: 40, swShape: 100, swVoices: 100, hLevel: 100, aLevel: 100 })
        const e = started({
          ...p,
          filter,
          layers: { ...p.layers, filter: true },
          notes: { ...p.notes, voices: [true, true, true, true] },
        })
        const { left } = render(e, 1)
        expect(left.every(Number.isFinite)).toBe(true)
        expect(peak(left)).toBeLessThan(1.5)
        expect(rms(left.subarray(RATE / 2))).toBeGreaterThan(0.001)
      })
    }

    it('tunes the comb to the cutoff', () => {
      const p = plain({ swLevel: 0, aLevel: 100, aFlutter: 0, aColor: 100, res: 95, cutoff: 50 })
      const e = started({ ...p, filter: 'comb', layers: { ...p.layers, filter: true } }, [60, 0, 0, 0])
      const { left } = render(e, 1)
      const tail = left.subarray(RATE * 0.3)
      const f = 40 * Math.pow(14000 / 40, 0.5)
      expect(power(tail, f)).toBeGreaterThan(power(tail, f * 1.5) * 4)
    })
  })
})
