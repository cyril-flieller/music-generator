import { describe, expect, it } from 'vitest'
import { cents, fakeContext, type FakeNode } from '../test/audioFake'
import { CHORD_SOUNDS, MELODY_SOUNDS } from './instruments'
import { DRAWBAR_HARMONICS, drawbarSpectrum, playOrgan, type OrganSpec } from './organ'
import { freq, type Voice } from './voiceKit'

const chord = CHORD_SOUNDS.organ.engine as OrganSpec
const melody = MELODY_SOUNDS.organ.engine as OrganSpec

function setup() {
  const fake = fakeContext()
  const input = fake.ctx.createGain()
  const out = fake.ctx.createGain()
  const play = (spec: OrganSpec, midi: number, velocity = 1) => {
    const voice: Voice = {
      ctx: fake.ctx,
      input,
      out,
      peak: 0.4,
      vibrato: null,
      midi,
      start: 1,
      end: 3,
      release: 0.1,
      velocity,
    }
    return playOrgan(spec, voice) as unknown as FakeNode[]
  }
  return { ...fake, input, out, play }
}

describe('the organ', () => {
  it('is an organ engine in the chords and in the melodies, with its own registration', () => {
    expect(chord.kind).toBe('organ')
    expect(melody.kind).toBe('organ')
    expect(chord.drawbars).toHaveLength(9)
    expect(melody.drawbars).not.toEqual(chord.drawbars)
  })

  it('puts each drawbar on its harmonic, 3 dB under the next position', () => {
    const { imag } = drawbarSpectrum([0, 0, 8, 7, 0, 0, 0, 0, 1])
    expect(imag[DRAWBAR_HARMONICS[2]]).toBeCloseTo(1, 10)
    expect(imag[DRAWBAR_HARMONICS[3]]).toBeCloseTo(10 ** (-3 / 20), 6)
    expect(imag[DRAWBAR_HARMONICS[8]]).toBeCloseTo(10 ** (-21 / 20), 6)
    expect(imag[DRAWBAR_HARMONICS[0]]).toBe(0)
    expect(imag.filter((v) => v > 0)).toHaveLength(3)
  })

  it('sounds the 8 foot drawbar at the pitch of the note', () => {
    const { play } = setup()
    for (const midi of [36, 48, 60, 72, 84]) {
      const [osc] = play(chord, midi)
      expect(Math.abs(cents(osc.frequency.value * DRAWBAR_HARMONICS[2], freq(midi)))).toBeLessThan(0.01)
    }
  })

  it('builds one wave per registration and shares it between the notes', () => {
    const { play } = setup()
    const [a] = play(chord, 60)
    const [b] = play(chord, 64)
    const [c] = play(melody, 60)
    expect(a.wave).toBe(b.wave)
    expect(c.wave).not.toBe(a.wave)
  })

  it('clicks with the key, past the envelope', () => {
    const { play, out } = setup()
    const [, , click] = play(chord, 60)
    expect(click.started).toEqual([1])
    expect(click.stopped[0]).toBeLessThan(1.1)
    const env = (click.to[0] as FakeNode).to[0] as FakeNode
    expect(env.to).toContain(out)
    expect(env.gain.first).toBeCloseTo(chord.click * 0.4, 10)
  })

  it('sways lightly: the amplitude and the pitch move with one LFO, and the level stays at the spec', () => {
    const { play, of } = setup()
    const [osc, lfo] = play(chord, 60)
    expect(lfo.frequency.value).toBe(chord.rotary.rate)
    const gains = of('gain')
    const amp = gains.find((g) => g.gain.value === chord.level * (1 - chord.rotary.amplitude / 2))!
    const swell = gains.find((g) => g.gain.value === (chord.level * chord.rotary.amplitude) / 2)!
    expect(amp.gain.value + swell.gain.value).toBeCloseTo(chord.level, 10)
    expect(swell.to).toContain(amp.gain)
    const sway = gains.find((g) => g.gain.value === chord.rotary.vibrato)!
    expect(sway.to).toContain(osc.detune)
    expect(chord.rotary.vibrato).toBeLessThan(10)
    expect(chord.rotary.amplitude).toBeLessThan(0.15)
  })

  it('stops with the note and its release', () => {
    const { play } = setup()
    const [osc, lfo] = play(chord, 60)
    expect(osc.stopped).toEqual([3.2])
    expect(lfo.stopped).toEqual([3.2])
  })
})
