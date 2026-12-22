import { beforeEach, describe, expect, it, vi } from 'vitest'

interface FakeNode {
  kind: string
  buffer: { file?: string; length?: number } | null
  gain: { value: number; targets: [number, number][] }
  started: number[]
  stopped: number[]
  connect: (target: FakeNode) => FakeNode
  start: (when: number) => void
  stop: (when?: number) => void
  onended: (() => void) | null
  type: string
  curve: unknown
  frequency: { value: number; setValueAtTime: () => void; exponentialRampToValueAtTime: () => void }
}

const created: FakeNode[] = []

const make = (kind: string): FakeNode => {
  const node: FakeNode = {
    kind,
    buffer: null,
    gain: Object.assign(
      { value: 0, targets: [] as [number, number][] },
      {
        setValueAtTime: () => {},
        exponentialRampToValueAtTime: () => {},
        setTargetAtTime: (v: number, t: number) => node.gain.targets.push([v, t]),
      },
    ),
    started: [],
    stopped: [],
    connect: (target) => target,
    start: (when) => node.started.push(when),
    stop: (when = -1) => node.stopped.push(when),
    onended: null,
    type: '',
    curve: null,
    frequency: { value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
  }
  created.push(node)
  return node
}

vi.mock('./graph', () => ({
  startTime: (delay = 0) => delay,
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

import { DRUM_KITS, nextRobin, playDrum, resetDrums } from './drums'
import { configureSamples, loadBanks, resetSamples, type BankManifest, type SampleLoader } from './samples'
import { stopAll } from './voice'

const KICK = 36
const SNARE = 38
const OPEN = 46
const CLOSED = 42

const layer = (from: number, to: number, root: number, name: string, robins: number) => ({
  from,
  to,
  samples: Array.from({ length: robins }, (_, i) => ({ root, file: `${name}-${from}-${i + 1}` })),
})

const manifest = (): BankManifest => ({
  gain: 1,
  layers: [
    {
      from: 0,
      to: 0.5,
      samples: [layer(0, 0.5, KICK, 'kick', 3), layer(0, 0.5, SNARE, 'snare', 2)].flatMap((l) => l.samples),
    },
    {
      from: 0.5,
      to: 0.85,
      samples: [layer(0.5, 0.85, KICK, 'kick', 3), layer(0.5, 0.85, SNARE, 'snare', 2)].flatMap((l) => l.samples),
    },
    {
      from: 0.85,
      to: 1,
      samples: [
        layer(0.85, 1, KICK, 'kick', 3),
        layer(0.85, 1, SNARE, 'snare', 2),
        layer(0.85, 1, OPEN, 'open', 1),
        layer(0.85, 1, CLOSED, 'closed', 1),
      ].flatMap((l) => l.samples),
    },
  ],
})

const loader = (fail = false): SampleLoader => ({
  manifest: async () => {
    if (fail) throw new Error('offline')
    return manifest()
  },
  decode: async (_, file) => ({ file, length: 4800, duration: 2, numberOfChannels: 1 }) as unknown as AudioBuffer,
})

const recorded = () => created.filter((n) => n.kind === 'bufferSource' && n.buffer?.file)
const files = () => recorded().map((n) => n.buffer?.file)

beforeEach(() => {
  created.length = 0
  resetSamples()
  resetDrums()
  stopAll()
  configureSamples({ loader: loader() })
})

describe('a sampled drum kit', () => {
  it('names a bank for the kits that have recordings, and none for the electronic ones', () => {
    for (const id of ['acoustic', 'rock', 'vintage', 'lofi', 'jazz'])
      expect(DRUM_KITS[id].sample?.bank, id).toMatch(/^drums\//)
    for (const id of ['tr808', 'tr909', 'trap', 'techno']) expect(DRUM_KITS[id].sample, id).toBeUndefined()
  })

  it('picks the layer from the velocity of the hit', async () => {
    await loadBanks(['drums/close'])
    playDrum('kick', 'acoustic', 0, 0.35)
    playDrum('kick', 'acoustic', 0, 0.7)
    playDrum('kick', 'acoustic', 0, 1)
    expect(files().map((f) => f?.split('-').slice(0, 2).join('-'))).toEqual(['kick-0', 'kick-0.5', 'kick-0.85'])
  })

  it('hits harder on a kit that pushes the velocity', async () => {
    expect(DRUM_KITS.rock.sample?.push).toBeLessThan(1)
    await loadBanks(['drums/rock'])
    playDrum('snare', 'rock', 0, 0.35)
    expect(files()[0]).toMatch(/^snare-0\.5-/)
    resetSamples()
    configureSamples({ loader: loader() })
    created.length = 0
    await loadBanks(['drums/close'])
    playDrum('snare', 'acoustic', 0, 0.35)
    expect(files()[0]).toMatch(/^snare-0-/)
  })

  it('plays the recording at the time of the hit, with no oscillator', async () => {
    await loadBanks(['drums/close'])
    playDrum('kick', 'acoustic', 1.5, 0.7)
    expect(recorded()[0].started).toEqual([1.5])
    expect(created.map((n) => n.kind)).not.toContain('oscillator')
  })

  it('runs a lo-fi hit through a highpass, a lowpass and a saturation, and a plain kit through none', async () => {
    await loadBanks(['drums/close'])
    playDrum('kick', 'lofi', 0, 1)
    expect(created.filter((n) => n.kind === 'biquad').map((n) => n.type)).toEqual(['highpass', 'lowpass'])
    expect(created.map((n) => n.kind)).toContain('shaper')
    created.length = 0
    playDrum('kick', 'acoustic', 0, 1)
    expect(created.map((n) => n.kind)).not.toContain('biquad')
    expect(created.map((n) => n.kind)).not.toContain('shaper')
  })

  it('plays the synthesized voice while the bank is not loaded', () => {
    playDrum('kick', 'acoustic', 0, 1)
    expect(recorded()).toEqual([])
    expect(created.map((n) => n.kind)).toContain('oscillator')
  })

  it('plays the synthesized voice when the bank failed to load', async () => {
    configureSamples({ loader: loader(true) })
    await loadBanks(['drums/close'])
    playDrum('kick', 'acoustic', 0, 1)
    expect(recorded()).toEqual([])
    expect(created.map((n) => n.kind)).toContain('oscillator')
  })

  it('keeps the voices the bank has no recording of synthesized', async () => {
    await loadBanks(['drums/close'])
    playDrum('clap', 'acoustic', 0, 1)
    playDrum('ride', 'acoustic', 0, 1)
    expect(recorded()).toEqual([])
  })

  it('keeps the electronic kits synthesized with the banks loaded', async () => {
    await loadBanks(['drums/close'])
    playDrum('kick', 'tr808', 0, 1)
    expect(recorded()).toEqual([])
    expect(created.map((n) => n.kind)).toContain('oscillator')
  })
})

describe('the round robins', () => {
  it('cycle through every recording without repeating the one before', () => {
    const run = Array.from({ length: 40 }, () => nextRobin('drums/close/kick', 3))
    for (let i = 1; i < run.length; i++) expect(run[i]).not.toBe(run[i - 1])
    expect(new Set(run)).toEqual(new Set([0, 1, 2]))
  })

  it('alternate when there are two', () => {
    const run = Array.from({ length: 6 }, () => nextRobin('drums/close/tom', 2))
    expect(run.slice(1)).toEqual(run.slice(1).map((_, i) => (run[0] + i + 1) % 2))
  })

  it('give a song the same hits every time it starts from a fresh state', () => {
    const play = () => Array.from({ length: 20 }, () => nextRobin('drums/close/snare', 3))
    const first = play()
    resetDrums()
    expect(play()).toEqual(first)
  })

  it('keep a stream for each voice and bank, whatever the order they are asked in', () => {
    const kick = Array.from({ length: 8 }, () => nextRobin('drums/close/kick', 3))
    resetDrums()
    const mixed = Array.from({ length: 8 }, () => {
      nextRobin('drums/close/snare', 3)
      return nextRobin('drums/close/kick', 3)
    })
    expect(mixed).toEqual(kick)
  })

  it('pick the recordings of a played voice in the same order on a replay', async () => {
    await loadBanks(['drums/close'])
    const hits = () => {
      created.length = 0
      for (let i = 0; i < 10; i++) playDrum('kick', 'acoustic', i, 0.7)
      return files()
    }
    const first = hits()
    resetDrums()
    expect(hits()).toEqual(first)
    expect(new Set(first).size).toBe(3)
  })
})

describe('the open hat', () => {
  const sourceOf = (file: string) => recorded().find((n) => n.buffer?.file === file)
  const gains = () => created.filter((n) => n.kind === 'gain')

  beforeEach(async () => {
    await loadBanks(['drums/close'])
  })

  it('is shut by the closed hat that comes while it rings', () => {
    playDrum('openHat', 'acoustic', 0, 1)
    const open = sourceOf('open-0.85-1')
    expect(open?.stopped).toEqual([])
    playDrum('closedHat', 'acoustic', 0.5, 1)
    expect(open?.stopped).toEqual([0.5 + 0.06])
    expect(gains()[0].gain.targets).toEqual([[0, 0.5]])
  })

  it('rings out when the closed hat comes after the recording ended', () => {
    playDrum('openHat', 'acoustic', 0, 1)
    playDrum('closedHat', 'acoustic', 3, 1)
    expect(sourceOf('open-0.85-1')?.stopped).toEqual([])
  })

  it('rings out when the closed hat comes before it', () => {
    playDrum('closedHat', 'acoustic', 0, 1)
    playDrum('openHat', 'acoustic', 0.5, 1)
    expect(sourceOf('open-0.85-1')?.stopped).toEqual([])
  })

  it('is shut once, by the first closed hat', () => {
    playDrum('openHat', 'acoustic', 0, 1)
    playDrum('closedHat', 'acoustic', 0.5, 1)
    playDrum('closedHat', 'acoustic', 0.75, 1)
    expect(sourceOf('open-0.85-1')?.stopped).toEqual([0.56])
  })

  it('does not shut the other voices', () => {
    playDrum('kick', 'acoustic', 0, 1)
    playDrum('closedHat', 'acoustic', 0.5, 1)
    expect(sourceOf('kick-0.85-1')?.stopped.concat(sourceOf('kick-0.85-2')?.stopped ?? [])).toEqual([])
  })
})

describe('the synthesized fallback', () => {
  it('has a noise buffer that lasts as long as the crash decays', () => {
    playDrum('crash', 'tr808', 0, 1)
    const buffers = created.filter((n) => n.kind === 'bufferSource').map((n) => n.buffer?.length ?? 0)
    expect(buffers.length).toBeGreaterThan(0)
    for (const length of buffers) expect(length).toBeGreaterThanOrEqual(Math.ceil((1.4 + 0.05) * 48000))
  })
})
