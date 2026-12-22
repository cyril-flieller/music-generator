import { beforeEach, describe, expect, it, vi } from 'vitest'

interface FakeNode {
  kind: string
  buffer: unknown
  gain: { calls: [string, number, number?][] }
  frequency: { calls: [string, number, number?][] }
  connect: (target: FakeNode) => FakeNode
}

const created: FakeNode[] = []

const make = (kind: string): FakeNode => {
  const gainCalls: [string, number, number?][] = []
  const frequencyCalls: [string, number, number?][] = []
  const node = {
    kind,
    buffer: null,
    playbackRate: { value: 1 },
    gain: {
      value: 0,
      calls: gainCalls,
      setValueAtTime: (v: number, t: number) => gainCalls.push(['set', v, t]),
      linearRampToValueAtTime: (v: number, t: number) => gainCalls.push(['ramp', v, t]),
      setTargetAtTime: (v: number, t: number) => gainCalls.push(['target', v, t]),
    },
    frequency: {
      value: 0,
      calls: frequencyCalls,
      setValueAtTime: (v: number, t: number) => frequencyCalls.push(['set', v, t]),
      setTargetAtTime: (v: number, t: number) => frequencyCalls.push(['target', v, t]),
    },
    detune: { value: 0 },
    Q: { value: 0 },
    type: '',
    connect: (target: FakeNode) => target,
    start: () => {},
    stop: () => {},
    onended: null,
  }
  created.push(node as unknown as FakeNode)
  return node as unknown as FakeNode
}

vi.mock('./graph', () => ({
  context: () => ({
    ctx: {
      sampleRate: 8000,
      createBuffer: (_: number, length: number) => {
        const data = new Float32Array(length)
        return { length, getChannelData: () => data }
      },
      createBufferSource: () => make('bufferSource'),
      createGain: () => make('gain'),
      createBiquadFilter: () => make('biquad'),
      createWaveShaper: () => make('shaper'),
      createOscillator: () => make('oscillator'),
    },
    master: make('master'),
  }),
}))

import { BASS_SOUNDS, CHORD_SOUNDS, MELODY_SOUNDS } from './instruments'
import { note, touch } from './voice'

const cutoff = () => created.find((n) => n.kind === 'biquad')?.frequency.calls[0][1] ?? 0
const envelope = () => created.find((n) => n.kind === 'gain')?.gain.calls ?? []
const peakOf = () => Math.max(...envelope().map(([, v]) => v))
const attackOf = (start: number) => envelope().find(([kind]) => kind === 'ramp')![2]! - start

const play = (inst: Parameters<typeof note>[4], velocity: number, bus: 'chords' | 'bass' = 'chords') => {
  created.length = 0
  note(60, 0, 2, 0.4, inst, bus, velocity)
}

beforeEach(() => {
  created.length = 0
})

describe('the timbre of an oscillator voice', () => {
  it('is darker when played softly', () => {
    play(CHORD_SOUNDS.pluck, 1)
    const loud = cutoff()
    play(CHORD_SOUNDS.pluck, 0.4)
    expect(cutoff()).toBeLessThan(loud * 0.8)
    expect(loud).toBe(CHORD_SOUNDS.pluck.filter + (CHORD_SOUNDS.pluck.filterEnv ?? 0))
  })

  it('moves a pad less than a plucked sound', () => {
    const ratio = (inst: Parameters<typeof note>[4]) => {
      play(inst, 1)
      const loud = cutoff()
      play(inst, 0.4)
      return cutoff() / loud
    }
    expect(ratio(CHORD_SOUNDS.pad)).toBeGreaterThan(ratio(MELODY_SOUNDS.marimba))
    expect(ratio(CHORD_SOUNDS.pad)).toBeGreaterThan(0.8)
  })

  it('takes the amount from the instrument when it sets one', () => {
    play({ ...CHORD_SOUNDS.keys, velocityFilter: 0 }, 0.2)
    expect(cutoff()).toBe(CHORD_SOUNDS.keys.filter)
    expect(touch({ ...CHORD_SOUNDS.keys, velocityFilter: 2, velocityAttack: 0 })).toEqual({ filter: 2, attack: 0 })
  })

  it('opens the attack a little for a loud note', () => {
    play(CHORD_SOUNDS.keys, 1)
    const loud = attackOf(0)
    play(CHORD_SOUNDS.keys, 0.4)
    expect(attackOf(0)).toBeGreaterThan(loud)
    expect(loud).toBeCloseTo(CHORD_SOUNDS.keys.attack, 10)
  })
})

describe('the level of a voice', () => {
  it.each([1, 0.8, 0.5])('is the level times the velocity %s, as before the timbre followed it', (velocity) => {
    play(CHORD_SOUNDS.keys, velocity)
    expect(peakOf()).toBeCloseTo(0.4 * velocity, 10)
  })
})

describe('the attack of a bass', () => {
  it('keeps the short attack the sound is set to', () => {
    expect(BASS_SOUNDS.slap.attack).toBeLessThan(0.004)
    play(BASS_SOUNDS.slap, 1, 'bass')
    expect(attackOf(0)).toBeCloseTo(0.002, 10)
    play(BASS_SOUNDS.finger, 1, 'bass')
    expect(attackOf(0)).toBeCloseTo(BASS_SOUNDS.finger.attack, 10)
  })
})
