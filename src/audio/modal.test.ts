import { describe, expect, it } from 'vitest'
import { cents, fakeContext, t60Of } from '../test/audioFake'
import { CHORD_SOUNDS, MELODY_SOUNDS } from './instruments'
import { modalPartials, playModal, type ModalSpec } from './modal'
import { freq, type Voice } from './voiceKit'

const specOf = (inst: { engine?: unknown }) => inst.engine as ModalSpec
const bell = specOf(CHORD_SOUNDS.bell)
const keys = specOf(CHORD_SOUNDS.keys)
const steel = specOf(MELODY_SOUNDS.steelDrum)
const box = specOf(MELODY_SOUNDS.musicBox)

function play(spec: ModalSpec, midi: number, velocity = 1) {
  const fake = fakeContext()
  const voice: Voice = {
    ctx: fake.ctx,
    input: fake.ctx.createGain(),
    out: fake.ctx.createGain(),
    peak: 0.5,
    vibrato: null,
    midi,
    start: 0,
    end: 2,
    release: 0.3,
    velocity,
  }
  return { ...fake, sources: playModal(spec, voice) }
}

describe('modal voices', () => {
  it('are modal engines', () => {
    for (const spec of [bell, keys, steel, box]) expect(spec.kind).toBe('modal')
  })

  it('put every mode on its ratio to the note', () => {
    for (const [spec, midi] of [
      [bell, 60],
      [keys, 48],
      [steel, 72],
      [box, 60],
    ] as const) {
      const modes = modalPartials(spec, midi, 1, 48000)
      for (const mode of modes) {
        const found = spec.partials.some(
          (p) =>
            Math.abs(cents(mode.hz, freq(midi) * p.ratio)) < 0.01 ||
            (p.beat !== undefined && Math.abs(mode.hz - freq(midi) * p.ratio - p.beat) < 1e-9),
        )
        expect(found).toBe(true)
      }
    }
  })

  it('tunes the first mode of the keys on the note, within the stretch of the felt', () => {
    for (const midi of [36, 48, 60, 72]) {
      const [first] = modalPartials(keys, midi, 1, 48000)
      expect(Math.abs(cents(first.hz, freq(midi)))).toBeLessThan(0.01)
    }
  })

  it('has inharmonic bells and harmonic keys', () => {
    const off = (spec: ModalSpec) => spec.partials.filter((p) => Math.abs(p.ratio - Math.round(p.ratio)) > 0.05).length
    expect(off(bell)).toBeGreaterThanOrEqual(4)
    expect(off(keys)).toBe(0)
  })

  it('lets every mode of a sound fall at its own rate, the upper ones faster', () => {
    for (const spec of [bell, keys, steel]) {
      const decays = spec.partials.map((p) => p.t60)
      expect(new Set(decays).size).toBe(decays.length)
      expect(decays[decays.length - 1]).toBeLessThan(decays[0])
    }
    const { of } = play(bell, 60)
    const fall = of('gain')
      .filter((g) => g.gain.calls.some(([m]) => m === 'target'))
      .map((g) => t60Of(g.gain))
    expect(Math.max(...fall)).toBeGreaterThan(2 * Math.min(...fall.filter((t) => t > 0.1)))
  })

  it('brightens with the velocity: the soft note has the same energy and less of it in the high modes', () => {
    for (const spec of [bell, keys, steel, box]) {
      const soft = modalPartials(spec, 60, 0.3, 48000)
      const loud = modalPartials(spec, 60, 1, 48000)
      const energy = (m: typeof soft) => Math.sqrt(m.reduce((s, x) => s + x.gain ** 2, 0))
      expect(energy(soft)).toBeCloseTo(energy(loud), 10)
      const tilt = (m: typeof soft) => m[m.length - 1].gain / m[0].gain
      expect(tilt(loud)).toBeGreaterThan(tilt(soft) * 1.3)
    }
  })

  it('keeps the energy of the modes at the level of the sound, whatever the velocity', () => {
    for (const spec of [bell, keys, steel, box]) {
      for (const velocity of [0.2, 1]) {
        const modes = modalPartials(spec, 48, velocity, 48000)
        expect(Math.sqrt(modes.reduce((s, m) => s + m.gain ** 2, 0))).toBeCloseTo(spec.level, 6)
      }
    }
  })

  it('splits a doubled mode into two a few Hz apart, of the same energy', () => {
    const modes = modalPartials(steel, 60, 1, 48000)
    expect(modes.length).toBe(steel.partials.length + steel.partials.filter((p) => p.beat).length)
    expect(modes[1].hz - modes[0].hz).toBeCloseTo(0.7, 6)
    expect(modes[1].gain).toBeCloseTo(modes[0].gain, 10)
  })

  it('dies sooner as it climbs the keyboard', () => {
    const low = modalPartials(bell, 48, 1, 48000)[0].t60
    const high = modalPartials(bell, 84, 1, 48000)[0].t60
    expect(high).toBeLessThan(low)
  })

  it('drops a mode above the band of the ear', () => {
    expect(modalPartials(box, 96, 1, 48000)).toHaveLength(1)
    expect(modalPartials(box, 60, 1, 48000)).toHaveLength(2)
  })

  it('starts the knock with the note and stops it soon after', () => {
    const { of } = play(bell, 60)
    const [knock] = of('bufferSource')
    expect(knock.started).toEqual([0])
    expect(knock.stopped[0]).toBeLessThan(0.1)
  })

  it('stays finite over the keyboard and the velocities', () => {
    for (const spec of [bell, keys, steel, box]) {
      for (let midi = 24; midi <= 108; midi += 12) {
        for (const velocity of [0, 0.5, 1]) {
          for (const n of play(spec, midi, velocity).nodes) {
            for (const v of [n.frequency.value, n.gain.value, ...n.gain.calls.map((c) => c[1])])
              expect(Number.isFinite(v)).toBe(true)
          }
        }
      }
    }
  })
})
