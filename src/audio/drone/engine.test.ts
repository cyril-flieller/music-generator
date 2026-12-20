import { describe, expect, it } from 'vitest'
import { DRONE_PRESETS } from '../../song/dronePresets'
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
    gLevel: 0,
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

const started = (patch: SceneDrone, voices = [69, 57, 52, 45], fade = 0.01, beats = 4) => {
  const e = new DroneEngine(RATE)
  const msgs: DroneMessage[] = [
    { type: 'clock', at: 0, bars: 0, bpm: 120, beats },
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

  it('leaves the patch already fading out over its own fade when a release comes', () => {
    const a = plain({ swShape: 0 })
    const e = started(a, [69, 0, 0, 0])
    e.post({ type: 'patch', at: 0.5, patch: { ...a, filter: 'bandpass' }, fade: 0.2 })
    e.post({ type: 'release', at: 0.6, fade: 2 })
    const { left } = render(e, 1.5)
    const before = rms(left.subarray(RATE * 0.4, RATE * 0.5))
    const after = rms(left.subarray(RATE * 0.9, RATE))
    expect(after).toBeGreaterThan(0)
    expect(after).toBeLessThan(before * 0.6)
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

  describe('modulation', () => {
    const tone = () => plain({ swShape: 0 })

    it('ducks the level after each followed hit when Follow goes to Level negatively', () => {
      const p = tone()
      const e = started(
        {
          ...p,
          mods: { ...p.mods, follow: { source: 'kick', rise: 1, fall: 200 } },
          routes: [{}, {}, {}, { level: -100 }],
        },
        [69, 0, 0, 0],
      )
      e.post({ type: 'hit', at: 0.5, kind: 'drum', kick: true, velocity: 1 })
      e.post({ type: 'hit', at: 1.5, kind: 'drum', kick: false, velocity: 1 })
      const { left } = render(e, 2)
      const before = rms(left.subarray(RATE * 0.4, RATE * 0.5))
      const ducked = rms(left.subarray(RATE * 0.52, RATE * 0.56))
      const after = rms(left.subarray(RATE * 1.52, RATE * 1.56))
      expect(ducked).toBeLessThan(before / 4)
      // A snare is not a kick: nothing moves at 1.5 s.
      expect(after).toBeGreaterThan(before * 0.8)
    })

    it('moves the pitch with a route to Pitch', () => {
      const p = tone()
      const e = started(
        {
          ...p,
          mods: {
            ...p.mods,
            waves: [{ shape: 'square', sync: false, bars: 1, seconds: 2, skew: 50 }, p.mods.waves[1]],
          },
          routes: [{ pitch: 100 }, {}, {}, {}],
        },
        [69, 0, 0, 0],
      )
      const { left } = render(e, 2)
      // A square wave holds +1 for the first second: one semitone up.
      const up = left.subarray(RATE * 0.3, RATE * 0.9)
      const down = left.subarray(RATE * 1.3, RATE * 1.9)
      expect(power(up, 466.16)).toBeGreaterThan(power(up, 440) * 50)
      expect(power(down, 415.3)).toBeGreaterThan(power(down, 440) * 50)
    })

    it('counts a bar as the beats of the clock message', () => {
      const p = tone()
      const patch: SceneDrone = {
        ...p,
        mods: {
          ...p.mods,
          waves: [{ shape: 'square', sync: true, bars: 2, seconds: 2, skew: 50 }, p.mods.waves[1]],
        },
        routes: [{ pitch: 100 }, {}, {}, {}],
      }
      // At 120 bpm a bar lasts 2 s in 4/4 and 1.5 s in 3/4, so the square wave of 2 bars flips at 2 s and at 1.5 s.
      const window = (beats: number) =>
        render(started(patch, [69, 0, 0, 0], 0.01, beats), 2).left.subarray(RATE * 1.55, RATE * 1.95)
      const four = window(4)
      const three = window(3)
      expect(power(four, 466.16)).toBeGreaterThan(power(four, 415.3) * 50)
      expect(power(three, 415.3)).toBeGreaterThan(power(three, 466.16) * 50)
    })

    it('sweeps the cutoff with a wave', () => {
      const p = plain({ cutoff: 50, res: 0 })
      const e = started(
        {
          ...p,
          layers: { ...p.layers, filter: true },
          mods: {
            ...p.mods,
            waves: [{ shape: 'square', sync: false, bars: 1, seconds: 2, skew: 50 }, p.mods.waves[1]],
          },
          routes: [{ cutoff: 100 }, {}, {}, {}],
        },
        [45, 0, 0, 0],
      )
      const { left } = render(e, 2)
      const open = left.subarray(RATE * 0.3, RATE * 0.9)
      const closed = left.subarray(RATE * 1.3, RATE * 1.9)
      expect(power(open, 110 * 20)).toBeGreaterThan(power(closed, 110 * 20) * 10)
    })
  })

  describe('grain', () => {
    // The swarm plays a sine into the recording but is not heard itself, so only the grains sound.
    const grains = (patch: Partial<Record<DroneParam, number>>) => {
      const p = plain({ swShape: 0, gLevel: 100, gSize: 60, gDensity: 60, gScatter: 0, ...patch })
      return { ...p, layers: { ...p.layers, swarm: false }, grain: { source: 'swarm' as const, track: null } }
    }

    it('plays grains of its source with the source switched off', () => {
      const { left } = render(started(grains({}), [69, 0, 0, 0]), 1.5)
      const tail = left.subarray(RATE * 0.8)
      expect(rms(tail)).toBeGreaterThan(0.005)
      expect(power(tail, 440)).toBeGreaterThan(power(tail, 554.37) * 20)
    })

    it('scatters the grains in pitch', () => {
      const still = render(started(grains({}), [69, 0, 0, 0]), 1.5).left.subarray(RATE * 0.8)
      const spread = render(started(grains({ gScatter: 100 }), [69, 0, 0, 0]), 1.5).left.subarray(RATE * 0.8)
      const share = (x: Float32Array) => power(x, 440) / x.reduce((t, v) => t + v * v, 0)
      expect(share(spread)).toBeLessThan(share(still) / 2)
    })

    it('stays finite and bounded at the densest, longest grains', () => {
      const { left } = render(started(grains({ gSize: 100, gDensity: 100, gScatter: 100 }), [69, 64, 57, 45]), 2)
      expect(left.every(Number.isFinite)).toBe(true)
      expect(peak(left)).toBeLessThan(1.5)
    })

    it('is silent with the grain layer off', () => {
      const p = grains({})
      const { left } = render(started({ ...p, layers: { ...p.layers, grain: false } }, [69, 0, 0, 0]), 0.5)
      expect(peak(left)).toBe(0)
    })
  })

  it('records another channel from its input when the grain source is the chords', () => {
    const p = plain({ swLevel: 0, gLevel: 100, gSize: 60, gDensity: 60, gScatter: 0 })
    const e = started({ ...p, grain: { source: 'chords', track: null } }, [69, 0, 0, 0])
    const out = new Float32Array(RATE * 1.5)
    const l = new Float32Array(BLOCK)
    const r = new Float32Array(BLOCK)
    const inL = new Float32Array(BLOCK)
    for (let i = 0; i < out.length; i += BLOCK) {
      for (let k = 0; k < BLOCK; k++) inL[k] = Math.sin((2 * Math.PI * 300 * (i + k)) / RATE)
      e.process(l, r, BLOCK, i, inL, inL)
      out.set(l.subarray(0, Math.min(BLOCK, out.length - i)), i)
    }
    const tail = out.subarray(RATE * 0.8)
    expect(power(tail, 300)).toBeGreaterThan(power(tail, 440) * 50)
  })

  it.each(DRONE_PRESETS.map((p) => [p.name, p] as const))('plays %s audibly, finite and bounded', (_, preset) => {
    const e = started(preset.patch(), [69, 64, 57, 45])
    for (let t = 0.25; t < 2; t += 0.5) e.post({ type: 'hit', at: t, kind: 'drum', kick: true, velocity: 1 })
    const { left, right } = render(e, 2)
    expect(left.every(Number.isFinite) && right.every(Number.isFinite)).toBe(true)
    expect(Math.max(peak(left), peak(right))).toBeLessThan(1.5)
    expect(rms(left.subarray(RATE))).toBeGreaterThan(0.005)
  })
})
