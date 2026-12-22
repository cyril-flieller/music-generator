import { describe, expect, it } from 'vitest'
import { cents, fakeContext, type FakeNode } from '../test/audioFake'
import { MELODY_SOUNDS } from './instruments'
import { playReed, reedSpectrum, type ReedSpec } from './reed'
import { freq, type Voice } from './voiceKit'

const spec = MELODY_SOUNDS.bombarde.engine as ReedSpec

function play(midi: number, velocity = 1, vibrato: FakeNode | null = null, reed: ReedSpec = spec) {
  const fake = fakeContext()
  const voice: Voice = {
    ctx: fake.ctx,
    input: fake.ctx.createGain(),
    out: fake.ctx.createGain(),
    peak: 0.4,
    vibrato: vibrato as unknown as GainNode | null,
    midi,
    start: 2,
    end: 4,
    release: 0.1,
    velocity,
  }
  return { ...fake, sources: playReed(reed, voice) as unknown as FakeNode[] }
}

describe('the bombarde', () => {
  it('is a double reed engine', () => {
    expect(spec.kind).toBe('reed')
    expect(spec.formants.length).toBeGreaterThanOrEqual(2)
  })

  it('has all its harmonics, falling off, with a dip where the duty cycle puts it', () => {
    const { imag } = reedSpectrum(spec)
    expect(imag[1]).toBeGreaterThan(imag[8])
    expect(imag.slice(1, 12).every((v) => v > 0.01)).toBe(true)
    const square = reedSpectrum({ ...spec, duty: 0.25, tilt: 1 }).imag
    expect(square[4]).toBeLessThan(1e-6)
    expect(square[8]).toBeLessThan(1e-6)
    expect(square[3]).toBeGreaterThan(0.1)
  })

  it('plays two reeds around the pitch, a few cents apart', () => {
    for (const midi of [57, 69, 81]) {
      const { of } = play(midi)
      const [a, b] = of('oscillator')
      expect(Math.abs(cents(a.frequency.value, freq(midi)))).toBeLessThan(0.01)
      expect(Math.abs(cents(b.frequency.value, freq(midi)))).toBeLessThan(0.01)
      const settled = [a, b].map((o) => o.detune.calls.find(([m]) => m === 'target')![1])
      expect(settled[1] - settled[0]).toBeCloseTo(spec.beat, 10)
      expect(settled[0] + settled[1]).toBeCloseTo(0, 10)
    }
  })

  it('scoops up to the pitch on the attack', () => {
    const { of } = play(69)
    for (const osc of of('oscillator')) {
      const first = osc.detune.calls.find(([m]) => m === 'set')![1]
      const settled = osc.detune.calls.find(([m]) => m === 'target')![1]
      expect(settled - first).toBeCloseTo(spec.scoop.cents, 10)
    }
  })

  it('shapes the color with its formants', () => {
    const { of } = play(69)
    const peaks = of('biquad').filter((f) => f.type === 'peaking')
    expect(peaks.map((f) => f.frequency.value)).toEqual(spec.formants.map((f) => f.hz))
    expect(peaks.map((f) => f.gain.value)).toEqual(spec.formants.map((f) => f.db))
  })

  it('breathes through a looped noise that settles after the attack', () => {
    const { of } = play(69)
    const breath = of('bufferSource').find((s) => s.loop)!
    expect(breath.started[0]).toBe(2)
    const air = (breath.to[0] as FakeNode).to[0] as FakeNode
    const first = air.gain.first
    const settled = air.gain.calls.find(([m]) => m === 'target')![1]
    expect(first).toBeCloseTo(settled * 3, 10)
    expect(settled).toBeGreaterThan(0)
  })

  it('breathes harder when played harder', () => {
    const air = (v: number) => {
      const breath = play(69, v)
        .of('bufferSource')
        .find((s) => s.loop)!
      return ((breath.to[0] as FakeNode).to[0] as FakeNode).gain.first
    }
    expect(air(1)).toBeGreaterThan(air(0.2))
  })

  it('follows the vibrato of the instrument', () => {
    const vibrato = new (fakeContext().ctx.createGain().constructor as new (kind: string) => FakeNode)('gain')
    const { of } = play(69, 1, vibrato)
    for (const osc of of('oscillator')) expect(vibrato.to).toContain(osc.detune)
  })

  it('stays finite over the register', () => {
    for (let midi = 48; midi <= 96; midi += 4) {
      for (const n of play(midi, 0.4).nodes) {
        for (const v of [n.frequency.value, n.gain.value, ...n.gain.calls.map((c) => c[1])])
          expect(Number.isFinite(v)).toBe(true)
      }
    }
  })
})
