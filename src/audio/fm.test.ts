import { describe, expect, it } from 'vitest'
import { cents, fakeContext, t60Of, type FakeNode } from '../test/audioFake'
import { fmPair, playFm, type FmSpec } from './fm'
import { CHORD_SOUNDS } from './instruments'
import { freq, type Voice } from './voiceKit'

const spec = CHORD_SOUNDS.epiano.engine as FmSpec

function play(midi: number, velocity: number, sampleRate = 48000) {
  const fake = fakeContext(sampleRate)
  const input = fake.ctx.createGain()
  const out = fake.ctx.createGain()
  const voice: Voice = {
    ctx: fake.ctx,
    input,
    out,
    peak: 0.5,
    vibrato: null,
    midi,
    start: 1,
    end: 3,
    release: 0.3,
    velocity,
  }
  const sources = playFm(spec, voice)
  return { ...fake, sources: sources as unknown as FakeNode[] }
}

describe('the electric piano', () => {
  it('is an FM engine of two operator pairs', () => {
    expect(spec.kind).toBe('fm')
    expect(spec.pairs).toHaveLength(2)
  })

  it('tunes its carriers on the note and its modulators on their ratio', () => {
    for (const midi of [36, 48, 60, 69, 72, 84]) {
      const { of } = play(midi, 0.8)
      const [body, bodyMod, tine, tineMod] = of('oscillator')
      expect(Math.abs(cents(body.frequency.value, freq(midi)))).toBeLessThan(0.01)
      expect(Math.abs(cents(bodyMod.frequency.value, freq(midi)))).toBeLessThan(0.01)
      expect(Math.abs(cents(tine.frequency.value, freq(midi)))).toBeLessThan(0.01)
      expect(Math.abs(cents(tineMod.frequency.value, freq(midi) * 14))).toBeLessThan(0.01)
    }
  })

  it('lets each carrier fall by 60 dB in its own time', () => {
    const { of } = play(60, 0.8)
    const amps = of('gain').filter((g) => g.gain.calls.some(([m]) => m === 'target') && g.gain.first < 1)
    const carriers = amps.filter((g) => Math.abs(t60Of(g.gain) - 7) < 0.01 || Math.abs(t60Of(g.gain) - 1.2) < 0.01)
    expect(carriers.map((g) => t60Of(g.gain)).sort((a, b) => a - b)[0]).toBeCloseTo(1.2, 6)
    expect(carriers.map((g) => t60Of(g.gain)).sort((a, b) => a - b)[1]).toBeCloseTo(7, 6)
  })

  it('splits its level between the carriers', () => {
    const { of } = play(60, 1)
    const carriers = of('gain').filter(
      (g) => [7, 1.2].some((t) => Math.abs(t60Of(g.gain) - t) < 1e-6) && g.gain.first < 1,
    )
    expect(carriers).toHaveLength(2)
    expect(carriers.reduce((s, g) => s + g.gain.first, 0)).toBeCloseTo(spec.level, 6)
  })

  it('raises the modulation index with the velocity', () => {
    const soft = fmPair(spec, spec.pairs[0], 60, 0.3, 48000)
    const loud = fmPair(spec, spec.pairs[0], 60, 1, 48000)
    expect(loud.index).toBeGreaterThan(soft.index * 2)
    expect(loud.index).toBeCloseTo(spec.pairs[0].mod.index, 10)
    const deviation = (v: number) => {
      const swing = play(60, v)
        .of('gain')
        .filter((g) => g.gain.first > 10)
      return swing.map((g) => g.gain.first)
    }
    expect(deviation(1)[0]).toBeGreaterThan(deviation(0.3)[0])
  })

  it('lets the index of a pair fall onto its floor while the note rings', () => {
    const { of } = play(60, 1)
    const swing = of('gain').find((g) => g.gain.first > 10)!
    const target = swing.gain.calls.find(([m]) => m === 'target')!
    expect(target[1]).toBeCloseTo(swing.gain.first * spec.pairs[0].mod.floor, 6)
    expect(t60Of(swing.gain)).toBeCloseTo(spec.pairs[0].mod.t60, 6)
  })

  it('takes less index high on the keyboard', () => {
    const low = fmPair(spec, spec.pairs[0], 60, 1, 48000).index
    const high = fmPair(spec, spec.pairs[0], 96, 1, 48000).index
    expect(high).toBeLessThan(low)
  })

  it('leaves out a modulator that would fold back over the band', () => {
    const { of, sources } = play(108, 1)
    expect(of('oscillator')).toHaveLength(sources.length)
    expect(sources.length).toBeLessThan(4)
    expect(fmPair(spec, spec.pairs[1], 108, 1, 48000).index).toBe(0)
  })

  it('stays finite from the lowest to the highest note and at every velocity', () => {
    for (let midi = 24; midi <= 108; midi += 6) {
      for (const velocity of [0, 0.3, 0.7, 1]) {
        const { nodes } = play(midi, velocity)
        for (const n of nodes) {
          for (const v of [n.frequency.value, n.gain.value, ...n.gain.calls.map((c) => c[1])])
            expect(Number.isFinite(v)).toBe(true)
        }
      }
    }
  })
})
