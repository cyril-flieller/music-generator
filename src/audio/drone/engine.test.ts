import { describe, expect, it } from 'vitest'
import { defaultDrone } from '../../song/scene'
import type { Corners, DroneParam, SceneDrone } from '../../theory/droneTypes'
import { DroneEngine, STOP_FADE, type DroneMessage } from './engine'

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
})
