import { describe, expect, it } from 'vitest'
import { cents, fakeContext, type FakeNode } from '../test/audioFake'
import type { BassSpec } from './bassVoice'
import { playBass } from './bassVoice'
import { BASS_SOUNDS } from './instruments'
import { freq, type Voice } from './voiceKit'

function play(id: keyof typeof BASS_SOUNDS, midi: number, velocity = 1) {
  const inst = BASS_SOUNDS[id]
  const fake = fakeContext()
  const input = fake.ctx.createGain()
  const out = fake.ctx.createGain()
  const voice: Voice = {
    ctx: fake.ctx,
    input,
    out,
    peak: 0.5 * velocity,
    vibrato: null,
    midi,
    start: 1,
    end: 2,
    release: 0.05,
    velocity,
  }
  const sources = playBass(inst.engine as BassSpec, inst, voice) as unknown as FakeNode[]
  return { ...fake, input, out, sources, spec: inst.engine as BassSpec }
}

describe('the bass voices', () => {
  it('are bass engines, with the oscillators of their recipe', () => {
    for (const id of ['slap', 'fretless', 'bass808']) expect(BASS_SOUNDS[id].engine?.kind).toBe('bass')
  })

  it('tune every oscillator of the recipe on its ratio to the note', () => {
    for (const id of ['slap', 'fretless', 'bass808'] as const) {
      const { of } = play(id, 40)
      const oscs = of('oscillator').slice(0, BASS_SOUNDS[id].oscs.length)
      oscs.forEach((osc, i) => {
        expect(Math.abs(cents(osc.frequency.value, freq(40) * BASS_SOUNDS[id].oscs[i].ratio))).toBeLessThan(0.01)
      })
    }
  })

  it('gives the slap a thumb that falls onto the pitch and a pop that follows the velocity', () => {
    const { of, spec } = play('slap', 40)
    const thumb = of('oscillator').at(-1)!
    expect(thumb.frequency.calls[0][1]).toBeCloseTo(freq(40) * 2 ** (spec.thump?.drop ?? 0), 8)
    expect(thumb.frequency.calls.find(([m]) => m === 'target')![1]).toBeCloseTo(freq(40), 8)
    const pop = (v: number) => {
      const { of: nodes, out } = play('slap', 40, v)
      const env = (nodes('bufferSource')[0].to[0] as FakeNode).to[0] as FakeNode
      expect(env.to).toContain(out)
      return env.gain.first
    }
    expect(pop(1) / pop(0.5)).toBeCloseTo(8, 6)
  })

  it('has the pop and the thumb reach the master, past the filter of the note', () => {
    const { of, input, out } = play('slap', 40)
    const thumbAmp = (of('oscillator').at(-1)!.to[0] as FakeNode).to
    expect(thumbAmp).toContain(out)
    expect(thumbAmp).not.toContain(input)
  })

  it('slides the fretless up into the note from under it', () => {
    const { of, spec } = play('fretless', 45)
    const [first] = of('oscillator')
    expect(first.detune.calls.find(([m]) => m === 'set')![1]).toBeCloseTo(spec.glide!.cents, 10)
    expect(first.detune.calls.find(([m]) => m === 'target')![1]).toBe(0)
  })

  it('opens the vowel of the fretless on the attack', () => {
    const { of, spec } = play('fretless', 45)
    const band = of('biquad').find((f) => f.type === 'bandpass')!
    expect(band.frequency.calls.find(([m]) => m === 'set')![1]).toBe(spec.mwah!.from)
    expect(band.frequency.calls.find(([m]) => m === 'target')![1]).toBe(spec.mwah!.to)
    expect(band.Q.value).toBe(spec.mwah!.q)
  })

  it('drops the 808 onto its pitch from above', () => {
    const { of, spec } = play('bass808', 36)
    const [first] = of('oscillator')
    expect(first.detune.calls.find(([m]) => m === 'set')![1]).toBe(spec.glide!.cents)
    expect(spec.glide!.cents).toBeGreaterThan(0)
    expect(first.detune.calls.find(([m]) => m === 'target')![1]).toBe(0)
  })

  it('stays finite over the register and the velocities', () => {
    for (const id of ['slap', 'fretless', 'bass808'] as const) {
      for (let midi = 28; midi <= 60; midi += 8) {
        for (const velocity of [0, 0.5, 1]) {
          for (const n of play(id, midi, velocity).nodes) {
            for (const v of [n.frequency.value, n.gain.value, ...n.gain.calls.map((c) => c[1])])
              expect(Number.isFinite(v)).toBe(true)
          }
        }
      }
    }
  })
})
