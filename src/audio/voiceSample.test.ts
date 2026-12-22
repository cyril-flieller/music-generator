import { beforeEach, describe, expect, it, vi } from 'vitest'

interface FakeNode {
  kind: string
  buffer: unknown
  playbackRate: { value: number }
  gain: { value: number; calls: [string, number, number?][] }
  started: number[]
  stopped: number[]
  connect: (target: FakeNode) => FakeNode
  start: (when: number) => void
  stop: (when?: number) => void
  onended: (() => void) | null
  frequency: { value: number; setValueAtTime: () => void; setTargetAtTime: () => void }
  detune: { value: number }
  Q: { value: number }
  type: string
  loop?: boolean
  loopStart?: number
  loopEnd?: number
}

const created: FakeNode[] = []

const make = (kind: string): FakeNode => {
  const calls: [string, number, number?][] = []
  const node: FakeNode = {
    kind,
    buffer: null,
    playbackRate: { value: 1 },
    gain: {
      value: 0,
      calls,
      setValueAtTime: (v: number, t: number) => calls.push(['set', v, t]),
      linearRampToValueAtTime: (v: number, t: number) => calls.push(['ramp', v, t]),
      setTargetAtTime: (v: number, t: number) => calls.push(['target', v, t]),
    } as FakeNode['gain'],
    started: [],
    stopped: [],
    connect: (target) => target,
    start: (when) => node.started.push(when),
    stop: (when = -1) => node.stopped.push(when),
    onended: null,
    frequency: { value: 0, setValueAtTime: () => {}, setTargetAtTime: () => {} },
    detune: { value: 0 },
    Q: { value: 0 },
    type: '',
  }
  created.push(node)
  return node
}

vi.mock('./graph', () => ({
  context: () => ({
    ctx: {
      sampleRate: 48000,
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

import { CHORD_SOUNDS, MELODY_SOUNDS } from './instruments'
import { configureSamples, loadBanks, resetSamples, type BankManifest, type SampleLoader } from './samples'
import { note, stopAll } from './voice'

const MANIFEST: BankManifest = {
  gain: 0.5,
  layers: [
    { from: 0, to: 0.6, samples: [{ root: 60, file: 'soft-60' }] },
    { from: 0.6, to: 1, samples: [{ root: 60, file: 'loud-60' }] },
  ],
}

const loader = (fail = false): SampleLoader => ({
  manifest: async () => {
    if (fail) throw new Error('offline')
    return MANIFEST
  },
  decode: async (_, file) => ({ file, length: 10, numberOfChannels: 2 }) as unknown as AudioBuffer,
})

const file = (n: FakeNode | undefined) => (n?.buffer as { file: string } | null)?.file
const kinds = () => created.map((n) => n.kind)
const piano = CHORD_SOUNDS.piano

beforeEach(() => {
  created.length = 0
  resetSamples()
})

describe('a sampled instrument', () => {
  it('shares its bank between the chord and the melody piano', () => {
    expect(piano.sample).toBe('piano')
    expect(MELODY_SOUNDS.piano).toBe(piano)
  })

  it('plays the recipe while the bank is not loaded', () => {
    configureSamples({ loader: loader() })
    note(60, 0, 1, 0.5, piano)
    expect(kinds()).toContain('oscillator')
    expect(kinds()).not.toContain('bufferSource')
  })

  it('plays the recipe when the bank failed to load', async () => {
    configureSamples({ loader: loader(true) })
    await loadBanks(['piano'])
    note(60, 0, 1, 0.5, piano)
    expect(kinds()).toContain('oscillator')
    expect(kinds()).not.toContain('bufferSource')
  })

  it('plays the recording once loaded, with no oscillator and no filter', async () => {
    configureSamples({ loader: loader() })
    await loadBanks(['piano'])
    note(64, 2, 1, 0.4, piano, 'chords', 0.9)
    expect(kinds()).not.toContain('oscillator')
    expect(kinds()).not.toContain('biquad')
    const source = created.find((n) => n.kind === 'bufferSource')
    expect(file(source)).toBe('loud-60')
    expect(source?.playbackRate.value).toBeCloseTo(2 ** (4 / 12), 10)
    expect(source?.started).toEqual([2])
    const env = created.find((n) => n.kind === 'gain')
    const peak = Math.max(...(env?.gain.calls.map(([, v]) => v) ?? []))
    expect(peak).toBeCloseTo(0.4 * 0.9 * 0.5, 10)
  })

  it('picks the layer from the velocity', async () => {
    configureSamples({ loader: loader() })
    await loadBanks(['piano'])
    note(60, 0, 1, 0.4, piano, 'chords', 0.3)
    expect(file(created.find((n) => n.kind === 'bufferSource'))).toBe('soft-60')
  })

  it('releases at the end of the note and stops after the release', async () => {
    configureSamples({ loader: loader() })
    await loadBanks(['piano'])
    note(60, 1, 1, 0.4, piano)
    const env = created.find((n) => n.kind === 'gain')
    const release = Math.min(piano.release, 0.3)
    const last = env?.gain.calls.at(-1)
    expect(last?.[0]).toBe('target')
    expect(last?.[1]).toBe(0)
    expect(last?.[2]).toBeCloseTo(2 - release, 10)
    const source = created.find((n) => n.kind === 'bufferSource')
    expect(source?.stopped[0]).toBeCloseTo(2 + release * 2, 10)
  })

  it('is cut by stopAll like any other voice', async () => {
    configureSamples({ loader: loader() })
    await loadBanks(['piano'])
    note(60, 0, 4, 0.4, piano)
    const source = created.find((n) => n.kind === 'bufferSource')
    stopAll(['chords'])
    expect(source?.stopped.at(-1)).toBe(-1)
  })

  it('loops a recording that has loop points, and plays one without once', async () => {
    const looped: BankManifest = {
      gain: 1,
      layers: [
        {
          from: 0,
          to: 1,
          samples: [
            { root: 60, file: 'held-60', loopStart: 1, loopEnd: 2 },
            { root: 84, file: 'short-84' },
          ],
        },
      ],
    }
    configureSamples({ loader: { ...loader(), manifest: async () => looped } })
    await loadBanks(['piano'])
    note(60, 0, 8, 0.4, piano)
    note(84, 0, 1, 0.4, piano)
    const [held, short] = created.filter((n) => n.kind === 'bufferSource')
    expect([held.loop, held.loopStart, held.loopEnd]).toEqual([true, 1, 2])
    expect(short.loop).toBeUndefined()
  })
})
