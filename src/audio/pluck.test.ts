import { describe, expect, it } from 'vitest'
import { BASS_SOUNDS, CHORD_SOUNDS, MELODY_SOUNDS } from './instruments'
import { pluckBuffer, pluckCacheBytes, renderString, stringSeconds, type PluckedString } from './pluck'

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
    const spec: PluckedString = { decay: 0.2, brightness: 0.5, pick: 0.1 }
    const first = pluckBuffer(ctx(RATE), spec, 60)
    expect(pluckBuffer(ctx(RATE), spec, 60)).toBe(first)
    expect(created).toBe(1)
    pluckBuffer(ctx(RATE), spec, 62)
    pluckBuffer(ctx(44100), spec, 60)
    expect(created).toBe(3)
  })

  it('keeps one buffer per velocity bucket, at most three for a pitch', () => {
    let created = 0
    const ctx = {
      sampleRate: RATE,
      createBuffer: (_: number, length: number) => {
        created++
        const data = new Float32Array(length)
        return { length, getChannelData: () => data } as unknown as AudioBuffer
      },
    } as unknown as BaseAudioContext
    const spec: PluckedString = { decay: 0.2, brightness: 0.5, pick: 0.1 }
    const soft = pluckBuffer(ctx, spec, 60, 0.3)
    expect(pluckBuffer(ctx, spec, 60, 0.5)).toBe(soft)
    const medium = pluckBuffer(ctx, spec, 60, 0.7)
    const loud = pluckBuffer(ctx, spec, 60, 1)
    expect(new Set([soft, medium, loud]).size).toBe(3)
    expect(pluckBuffer(ctx, spec, 60, 0.9)).toBe(loud)
    for (const v of [0, 0.1, 0.45, 0.6, 0.8, 0.84, 0.95, 1.2]) pluckBuffer(ctx, spec, 60, v)
    expect(created).toBe(3)
  })

  it('stays bounded however many pitches and velocities are asked for', () => {
    let created = 0
    const ctx = {
      sampleRate: 8000,
      createBuffer: (_: number, length: number) => {
        created++
        const data = new Float32Array(length)
        return { length, getChannelData: () => data } as unknown as AudioBuffer
      },
    } as unknown as BaseAudioContext
    const spec: PluckedString = { decay: 0.2, brightness: 0.5, pick: 0.1 }
    for (let midi = 20; midi < 70; midi++) for (const v of [0.3, 0.7, 1]) pluckBuffer(ctx, spec, midi, v)
    expect(created).toBe(150)
    pluckBuffer(ctx, spec, 69, 1)
    expect(created).toBe(150)
    pluckBuffer(ctx, spec, 20, 0.3)
    expect(created).toBe(151)
  })
})

describe('renderString velocity', () => {
  const spec: PluckedString = { decay: 1.5, brightness: 0.6, pick: 0.1 }
  const highs = (samples: Float32Array) => {
    let diff = 0
    let sum = 0
    for (let n = 1; n < RATE / 4; n++) {
      diff += (samples[n] - samples[n - 1]) ** 2
      sum += samples[n] ** 2
    }
    return diff / sum
  }

  it('renders a duller pluck for a softer bucket and the same level', () => {
    const [soft, medium, loud] = [0.3, 0.7, 1].map((v) => renderString(spec, 60, RATE, v))
    expect(highs(soft)).toBeLessThan(highs(medium))
    expect(highs(medium)).toBeLessThan(highs(loud))
    expect(rms(soft, 0, 0.25)).toBeCloseTo(rms(loud, 0, 0.25), 1)
  })

  it('leaves the full velocity as it was', () => {
    expect(renderString(spec, 60, RATE, 1)).toEqual(renderString(spec, 60, RATE))
  })
})

describe('the strings of the instruments', () => {
  const goertzel = (samples: Float32Array, hertz: number, from: number, to: number) => {
    const w = (2 * Math.PI * hertz) / RATE
    let re = 0
    let im = 0
    for (let n = Math.round(from * RATE); n < Math.round(to * RATE); n++) {
      re += samples[n] * Math.cos(w * n)
      im += samples[n] * Math.sin(w * n)
    }
    return Math.hypot(re, im)
  }

  it('ring in more than one place, in the guitar, the bass, the banjo and the mandolin', () => {
    for (const spec of [
      CHORD_SOUNDS.acousticGuitar.string,
      BASS_SOUNDS.acousticBass.string,
      MELODY_SOUNDS.banjo.string,
      MELODY_SOUNDS.mandolin.string,
    ]) {
      expect(spec?.bodies?.length).toBeGreaterThanOrEqual(2)
    }
  })

  it('adds the resonances of the body to the string', () => {
    const bare = { decay: 1, brightness: 0.5, pick: 0.1 } satisfies PluckedString
    const single = renderString({ ...bare, bodies: [{ hz: 200, decay: 0.2, gain: 0.5 }] }, 60, RATE)
    const triple = renderString(
      {
        ...bare,
        bodies: [
          { hz: 200, decay: 0.2, gain: 0.5 },
          { hz: 400, decay: 0.2, gain: 0.5 },
          { hz: 800, decay: 0.2, gain: 0.5 },
        ],
      },
      60,
      RATE,
    )
    const level = (s: Float32Array, hertz: number) => goertzel(s, hertz, 0.02, 0.2)
    expect(level(triple, 800)).toBeGreaterThan(2 * level(single, 800))
    expect(level(triple, 400)).toBeGreaterThan(2 * level(single, 400))
  })

  it('lets a skin start high and fall onto its pitch', () => {
    const bare = { decay: 0.5, brightness: 0.5, pick: 0.1 } satisfies PluckedString
    const flat = renderString({ ...bare, bodies: [{ hz: 460, decay: 0.05, gain: 2 }] }, 40, RATE)
    const falling = renderString({ ...bare, bodies: [{ hz: 460, decay: 0.05, gain: 2, glide: 0.1 }] }, 40, RATE)
    expect(goertzel(falling, 490, 0, 0.02)).toBeGreaterThan(goertzel(flat, 490, 0, 0.02))
  })

  it('takes a notch out of the sound where the pickup listens', () => {
    const bare = { decay: 0.6, brightness: 0.9, pick: 0 } satisfies PluckedString
    const midi = 52
    const f0 = hz(midi)
    const plain = renderString(bare, midi, RATE)
    const notched = renderString({ ...bare, pickup: 0.2 }, midi, RATE)
    const ratio = (s: Float32Array) => goertzel(s, 5 * f0, 0.05, 0.3) / goertzel(s, 4 * f0, 0.05, 0.3)
    expect(ratio(notched)).toBeLessThan(0.25 * ratio(plain))
  })

  it('knocks with a tick at the start that is gone soon after', () => {
    const bare = { decay: 0.6, brightness: 0.5, pick: 0.1 } satisfies PluckedString
    const plain = renderString(bare, 60, RATE)
    const ticked = renderString({ ...bare, tick: { hz: 3000, decay: 0.004, gain: 1 } }, 60, RATE)
    const attack = (s: Float32Array) => rms(s, 0, 0.01) / rms(s, 0.2, 0.25)
    expect(attack(ticked)).toBeGreaterThan(1.15 * attack(plain))
    let diff = 0
    for (let n = Math.round(0.05 * RATE); n < Math.round(0.25 * RATE); n++)
      diff = Math.max(diff, Math.abs(ticked[n] - plain[n] * (rms(ticked, 0.2, 0.25) / rms(plain, 0.2, 0.25))))
    expect(diff).toBeLessThan(0.2)
  })

  it('differs from one render to the next of a note and stays the same for the same one', () => {
    const spec = { decay: 0.5, brightness: 0.6, pick: 0.2, wander: 0.2 } satisfies PluckedString
    const first = renderString(spec, 60, RATE, 1, 0)
    const second = renderString(spec, 60, RATE, 1, 1)
    expect(second).not.toEqual(first)
    expect(renderString(spec, 60, RATE, 1, 1)).toEqual(second)
    expect(rms(second, 0, 0.25)).toBeCloseTo(rms(first, 0, 0.25), 1)
  })

  it('keeps the pitch whatever the variant', () => {
    const spec = CHORD_SOUNDS.acousticGuitar.string as PluckedString
    for (const variant of [0, 1]) {
      const cents = 1200 * Math.log2(pitch(renderString(spec, 52, RATE, 1, variant), 0.25, 0.4) / hz(52))
      expect(Math.abs(cents)).toBeLessThan(25)
    }
  })

  it('has no NaN anywhere on the keyboard, at every velocity and variant', () => {
    for (const [, spec] of plucked) {
      for (const midi of [28, 52, 76, 96]) {
        for (const velocity of [0.2, 0.7, 1]) {
          for (const variant of [0, 1]) {
            for (const v of renderString(spec, midi, RATE, velocity, variant)) {
              if (!Number.isFinite(v)) throw new Error(`${midi} ${velocity} ${variant}`)
            }
          }
        }
      }
    }
  })
})

describe('pluckBuffer variants', () => {
  const make = () => {
    let created = 0
    const ctx = {
      sampleRate: 8000,
      createBuffer: (_: number, length: number) => {
        created++
        const data = new Float32Array(length)
        return { length, getChannelData: () => data } as unknown as AudioBuffer
      },
    } as unknown as BaseAudioContext
    return { ctx, created: () => created }
  }

  it('hands out the variants of a note in turn, each rendered once', () => {
    const { ctx, created } = make()
    const spec: PluckedString = { decay: 0.2, brightness: 0.5, pick: 0.2, wander: 0.2, variants: 2 }
    const a = pluckBuffer(ctx, spec, 60)
    const b = pluckBuffer(ctx, spec, 60)
    expect(b).not.toBe(a)
    expect(pluckBuffer(ctx, spec, 60)).toBe(a)
    expect(pluckBuffer(ctx, spec, 60)).toBe(b)
    expect(created()).toBe(2)
  })

  it('keeps a pitch to at most variants times three buffers', () => {
    const { ctx, created } = make()
    const spec: PluckedString = { decay: 0.2, brightness: 0.5, pick: 0.2, variants: 2 }
    for (let i = 0; i < 20; i++) for (const v of [0.2, 0.7, 1]) pluckBuffer(ctx, spec, 60, v)
    expect(created()).toBe(6)
  })

  it('stays under its byte budget however many strings and pitches are played', () => {
    const { ctx } = make()
    const specs = Array.from({ length: 6 }, (): PluckedString => ({
      decay: 2.5,
      brightness: 0.5,
      pick: 0.1,
      variants: 2,
    }))
    for (const spec of specs) {
      for (let midi = 24; midi < 100; midi++) for (const v of [0.3, 0.7, 1]) pluckBuffer(ctx, spec, midi, v)
    }
    expect(pluckCacheBytes()).toBeLessThanOrEqual(64 * 2 ** 20)
    expect(pluckCacheBytes()).toBeGreaterThan(0)
  })
})
