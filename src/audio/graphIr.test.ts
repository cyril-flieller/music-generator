import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BankManifest, SampleLoader } from './samples'

const param = () => ({
  value: 0,
  setTargetAtTime: vi.fn(),
  setValueAtTime: vi.fn(),
  cancelScheduledValues: vi.fn(),
  linearRampToValueAtTime: vi.fn(),
})

const fakeNode = (kind: string) => {
  const edges: unknown[] = []
  return {
    kind,
    edges,
    gain: param(),
    frequency: param(),
    Q: param(),
    threshold: param(),
    knee: param(),
    ratio: param(),
    attack: param(),
    release: param(),
    delayTime: param(),
    detune: param(),
    pan: param(),
    fftSize: 0,
    type: '',
    buffer: null as unknown,
    curve: null,
    getFloatTimeDomainData: vi.fn(),
    connect: vi.fn((target: unknown) => {
      edges.push(target)
      return target
    }),
    disconnect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  }
}
type FakeNode = ReturnType<typeof fakeNode>

let created: FakeNode[]
let rendered: { channels: number; length: number; rate: number }[]

class FakeAudioContext {
  state = 'running'
  currentTime = 1
  sampleRate = 8000
  destination = fakeNode('destination')
  resume = vi.fn()
  private make(kind: string) {
    const node = fakeNode(kind)
    created.push(node)
    return node
  }
  createGain = () => this.make('gain')
  createBiquadFilter = () => this.make('biquad')
  createDynamicsCompressor = () => this.make('compressor')
  createWaveShaper = () => this.make('shaper')
  createDelay = () => this.make('delay')
  createOscillator = () => this.make('oscillator')
  createConvolver = () => this.make('convolver')
  createStereoPanner = () => this.make('panner')
  createAnalyser = () => this.make('analyser')
  createBuffer = (channels: number, length: number) => ({ getChannelData: () => new Float32Array(length), channels })
}

class FakeOfflineContext {
  destination = {}
  private channels: number
  private length: number
  private rate: number
  constructor(channels: number, length: number, rate: number) {
    this.channels = channels
    this.length = length
    this.rate = rate
  }
  createBufferSource = () => ({ buffer: null, connect: vi.fn(), start: vi.fn() })
  startRendering = async () => {
    rendered.push({ channels: this.channels, length: this.length, rate: this.rate })
    return { id: 'resampled', sampleRate: this.rate } as unknown as AudioBuffer
  }
}

const MANIFEST: BankManifest = { gain: 0.7, layers: [{ from: 0, to: 1, samples: [{ root: 0, file: 'hall' }] }] }

const ir = (sampleRate: number) => ({ id: 'measured', sampleRate, duration: 1.5, length: 12000, numberOfChannels: 2 })

const loader = (sampleRate = 8000, fail = false) => {
  const asked: string[] = []
  const it: SampleLoader = {
    manifest: async (bank) => {
      asked.push(bank)
      if (fail) throw new Error('offline')
      return MANIFEST
    },
    decode: async () => ir(sampleRate) as unknown as AudioBuffer,
  }
  return { loader: it, asked }
}

type Graph = typeof import('./graph')
type Samples = typeof import('./samples')
let graph: Graph
let samples: Samples

beforeEach(async () => {
  created = []
  rendered = []
  vi.stubGlobal('AudioContext', FakeAudioContext)
  vi.stubGlobal('OfflineAudioContext', FakeOfflineContext)
  vi.resetModules()
  samples = await import('./samples')
  graph = await import('./graph')
})

const convolvers = () => created.filter((n) => n.kind === 'convolver')

describe('the hall of the graph', () => {
  it('runs on the measured impulse from the start when the bank is decoded', async () => {
    const { loader: l } = loader()
    samples.configureSamples({ loader: l })
    await samples.loadBanks(['ir/hall'])
    graph.context('melody')
    expect(graph.reverbSource('hall')).toBe('measured')
    expect(convolvers()).toHaveLength(1)
    const hall = convolvers().find((c) => (c.buffer as { id?: string }).id === 'measured')
    expect(hall).toBeDefined()
    await graph.reverbsReady()
    expect(convolvers()).toHaveLength(1)
  })

  it('plays the procedural hall first and swaps to the measured one when the bank arrives', async () => {
    const { loader: l } = loader()
    samples.configureSamples({ loader: l })
    graph.context('melody')
    expect(graph.reverbSource('hall')).toBe('procedural')
    expect(convolvers()).toHaveLength(1)
    expect((convolvers()[0].buffer as { id?: string } | null)?.id).not.toBe('measured')
    await graph.reverbsReady()
    expect(graph.reverbSource('hall')).toBe('measured')
    expect(convolvers()).toHaveLength(2)
    expect(convolvers().some((c) => (c.buffer as { id?: string }).id === 'measured')).toBe(true)
  })

  it('keeps the procedural hall when the bank does not load', async () => {
    const { loader: l, asked } = loader(8000, true)
    samples.configureSamples({ loader: l })
    graph.context('melody')
    await graph.reverbsReady()
    expect(asked).toEqual(['ir/hall'])
    expect(graph.reverbSource('hall')).toBe('procedural')
    expect(convolvers().some((c) => (c.buffer as { id?: string } | null)?.id === 'measured')).toBe(false)
  })

  it('brings the measured impulse to the rate of the context before the convolver takes it', async () => {
    const { loader: l } = loader(44100)
    samples.configureSamples({ loader: l })
    await samples.loadBanks(['ir/hall'])
    graph.context('melody')
    expect(graph.reverbSource('hall')).toBe('procedural')
    await graph.reverbsReady()
    expect(rendered).toEqual([{ channels: 2, length: 12000, rate: 8000 }])
    expect(graph.reverbSource('hall')).toBe('measured')
    expect(convolvers().some((c) => (c.buffer as { id?: string }).id === 'resampled')).toBe(true)
  })

  it('does not ask for the measured hall when only the other spaces are used', async () => {
    const { loader: l, asked } = loader()
    samples.configureSamples({ loader: l })
    graph.context('chords')
    graph.context('drums')
    await graph.reverbsReady()
    expect(asked).toEqual([])
    expect(graph.reverbSource('hall')).toBeNull()
    expect(graph.reverbSource('room')).toBe('procedural')
  })
})
