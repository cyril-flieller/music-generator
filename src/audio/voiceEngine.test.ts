import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeContext, type FakeContext, type FakeNode } from '../test/audioFake'

const shared = vi.hoisted(() => ({ fake: null as unknown as FakeContext, master: null as unknown }))

vi.mock('./graph', () => ({
  context: () => ({ ctx: shared.fake.ctx, master: shared.master }),
}))

import { BASS_SOUNDS, CHORD_SOUNDS, MELODY_SOUNDS } from './instruments'
import { note, stopAll } from './voice'

const play = (inst: Parameters<typeof note>[4], velocity = 1, bus: 'chords' | 'bass' | 'melody' = 'chords') => {
  shared.fake = fakeContext(48000)
  shared.master = shared.fake.ctx.createGain()
  shared.fake.nodes.length = 0
  note(60, 0, 2, 0.4, inst, bus, velocity)
  return shared.fake
}

const envelope = (nodes: FakeNode[]) => nodes.find((n) => n.kind === 'gain')!

beforeEach(() => stopAll())

describe('a note of a synthesis engine', () => {
  it('goes through the envelope and the filter of the instrument, at the level times the velocity', () => {
    const { nodes } = play(CHORD_SOUNDS.organ, 0.5)
    const env = envelope(nodes)
    expect(Math.max(...env.gain.calls.map((c) => c[1]))).toBeCloseTo(0.2, 10)
    expect(nodes.filter((n) => n.kind === 'biquad').length).toBeGreaterThan(0)
  })

  it('keeps the sustain of the envelope for an organ and leaves it flat for the engines that decay by themselves', () => {
    const organ = envelope(play(CHORD_SOUNDS.organ).nodes)
    const sustain = organ.gain.calls.find(([m]) => m === 'target')!
    expect(sustain[1]).toBeCloseTo(0.4 * CHORD_SOUNDS.organ.sustain, 10)
    for (const inst of [CHORD_SOUNDS.bell, CHORD_SOUNDS.epiano, CHORD_SOUNDS.keys]) {
      const env = envelope(play(inst).nodes)
      expect(env.gain.calls.find(([m]) => m === 'target')![1]).toBeCloseTo(0.4, 10)
    }
  })

  it('plays the engine, not the recipe', () => {
    const { of } = play(CHORD_SOUNDS.bell)
    expect(of('oscillator').length).toBeGreaterThan(CHORD_SOUNDS.bell.oscs.length)
    expect(CHORD_SOUNDS.bell.oscs.length).toBeGreaterThan(0)
  })

  it('hands the velocity to the engine', () => {
    const upper = (velocity: number) => {
      const amps = play(CHORD_SOUNDS.bell, velocity)
        .of('gain')
        .filter((g) => g.gain.calls.some(([m]) => m === 'target'))
      return amps[amps.length - 2].gain.first / amps[1].gain.first
    }
    expect(upper(1)).toBeGreaterThan(upper(0.3))
  })

  it('lets the vibrato of the instrument bend the reeds', () => {
    const { of } = play(MELODY_SOUNDS.bombarde, 1, 'melody')
    const lfo = of('oscillator').find((o) => o.frequency.value === MELODY_SOUNDS.bombarde.vibrato!.rate)!
    const depth = lfo.to[0] as FakeNode
    const reeds = of('oscillator').filter((o) => o.wave !== null)
    expect(reeds).toHaveLength(2)
    for (const reed of reeds) expect(depth.to).toContain(reed.detune)
  })

  it('stops every source with stopAll', () => {
    const { of } = play(CHORD_SOUNDS.epiano)
    stopAll(['chords'])
    for (const osc of of('oscillator')) expect(osc.stopped.at(-1)).toBe(0)
  })

  it('plays the thumb and the pop of the slap and the vowel of the fretless on the bass bus', () => {
    expect(play(BASS_SOUNDS.slap, 1, 'bass').of('oscillator')).toHaveLength(BASS_SOUNDS.slap.oscs.length + 1)
    expect(play(BASS_SOUNDS.slap, 1, 'bass').of('bufferSource')).toHaveLength(1)
    expect(
      play(BASS_SOUNDS.fretless, 1, 'bass')
        .of('biquad')
        .filter((f) => f.type === 'bandpass'),
    ).toHaveLength(1)
    expect(play(BASS_SOUNDS.bass808, 1, 'bass').of('oscillator')).toHaveLength(BASS_SOUNDS.bass808.oscs.length)
  })

  it('leaves an instrument without an engine on its oscillators', () => {
    const { of } = play(CHORD_SOUNDS.pad)
    expect(of('oscillator')).toHaveLength(CHORD_SOUNDS.pad.oscs.length)
  })
})
