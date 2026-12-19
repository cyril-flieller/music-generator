import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultParams, type Bus, type FxParams, type FxSlot, type FxType, type Mix } from './fx'

const load = async () => ({
  ...(await import('./fx')),
  ...(await import('./mixStore')),
  ...(await import('./graph')),
  ...(await import('./voice')),
  ...(await import('./engine')),
})

type Engine = Awaited<ReturnType<typeof load>>

const fakeParam = () => ({ value: 0, setTargetAtTime: vi.fn() })

const fakeNode = (kind: string) => {
  const edges: unknown[] = []
  return {
    kind,
    edges,
    gain: fakeParam(),
    frequency: fakeParam(),
    Q: fakeParam(),
    threshold: fakeParam(),
    knee: fakeParam(),
    ratio: fakeParam(),
    attack: fakeParam(),
    release: fakeParam(),
    delayTime: fakeParam(),
    detune: fakeParam(),
    pan: fakeParam(),
    fftSize: 0,
    type: '',
    buffer: null as unknown,
    curve: null as Float32Array | null,
    onended: null as (() => void) | null,
    getFloatTimeDomainData: vi.fn((data: Float32Array): void => {
      data.fill(0)
    }),
    connect: vi.fn((target: unknown) => {
      edges.push(target)
      return target
    }),
    disconnect: vi.fn((target?: unknown) => {
      if (target === undefined) edges.length = 0
      else if (edges.includes(target)) edges.splice(edges.indexOf(target), 1)
    }),
    start: vi.fn(),
    stop: vi.fn(),
  }
}
type FakeNode = ReturnType<typeof fakeNode>

let created: FakeNode[]

let contexts: number

class FakeAudioContext {
  state = 'running'
  currentTime = 0
  sampleRate = 8000
  destination = fakeNode('destination')
  resume = vi.fn()
  constructor() {
    contexts++
  }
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
  createBuffer = (channels: number, length: number) => ({
    getChannelData: () => new Float32Array(length),
    channels,
  })
}

const sources = (n: number) => Array.from({ length: n }, () => fakeNode('source'))
const asSources = (nodes: FakeNode[]) => nodes as unknown as AudioScheduledSourceNode[]

let engine: Engine

beforeEach(async () => {
  created = []
  contexts = 0
  vi.stubGlobal('AudioContext', FakeAudioContext)
  vi.resetModules()
  engine = await load()
})

describe('track and stopAll', () => {
  it('stops every node of a group when only the first one has ended', () => {
    const nodes = sources(4)
    engine.track(asSources(nodes), 'drums')
    nodes[0].onended?.()
    engine.stopAll()
    nodes.forEach((n) => expect(n.stop).toHaveBeenCalled())
  })

  it('unregisters a group once every node has ended', () => {
    const nodes = sources(3)
    engine.track(asSources(nodes), 'drums')
    nodes.forEach((n) => n.onended?.())
    engine.stopAll()
    nodes.forEach((n) => expect(n.stop).not.toHaveBeenCalled())
  })

  it('stops the remaining nodes even if one of them throws', () => {
    const nodes = sources(3)
    nodes[0].stop.mockImplementation(() => {
      throw new Error('InvalidStateError')
    })
    engine.track(asSources(nodes), 'drums')
    engine.stopAll()
    expect(nodes[1].stop).toHaveBeenCalled()
    expect(nodes[2].stop).toHaveBeenCalled()
  })

  it('only stops the requested buses', () => {
    const [a] = sources(1)
    const [b] = sources(1)
    engine.track(asSources([a]), 'drums')
    engine.track(asSources([b]), 'bass')
    engine.stopAll(['drums'])
    expect(a.stop).toHaveBeenCalled()
    expect(b.stop).not.toHaveBeenCalled()
  })
})

const slotOf = <T extends FxType>(type: T, id: number, patch: Partial<FxParams[T]> = {}, on = true) =>
  ({ id, on, type, params: { ...defaultParams(type), ...patch } }) as unknown as FxSlot

// A strip creates its six nodes right after the master gain and the limiter, in this order.
const STRIP_AT = 2
const stripNodes = () => {
  const [input, tone, fader, mute, panner, output] = created.slice(STRIP_AT, STRIP_AT + 6)
  return { input, tone, fader, mute, panner, output }
}
const last = (param: { setTargetAtTime: ReturnType<typeof vi.fn> }) => param.setTargetAtTime.mock.calls.at(-1)

describe('disposeTrack', () => {
  it('tears down the strip, its LFO, its sources and its mix entry', () => {
    engine.context('chords')
    const before = created.length
    const bus = engine.trackBus(7)
    engine.setChannel(bus, { volume: 0.5, fx: [slotOf('chorus', 1)] })
    engine.context(bus)
    const stripNodes = created.slice(before)
    const lfo = stripNodes.find((n) => n.kind === 'oscillator')
    expect(lfo?.start).toHaveBeenCalled()
    expect(engine.getMix().channels[bus]).toBeDefined()
    const playing = sources(2)
    engine.track(asSources(playing), bus)
    const other = sources(1)
    engine.track(asSources(other), 'chords')

    engine.disposeTrack(7)

    playing.forEach((n) => expect(n.stop).toHaveBeenCalled())
    expect(other[0].stop).not.toHaveBeenCalled()
    expect(lfo?.stop).toHaveBeenCalled()
    stripNodes.forEach((n) => expect(n.disconnect).toHaveBeenCalled())
    expect(engine.getMix().channels[bus]).toBeUndefined()
  })

  it('leaves the other strips connected', () => {
    engine.context('chords')
    const fixed = [...created]
    fixed.forEach((n) => n.disconnect.mockClear())
    engine.setChannel(engine.trackBus(1), { fx: [] })
    engine.context(engine.trackBus(1))
    engine.disposeTrack(1)
    fixed.forEach((n) => expect(n.disconnect).not.toHaveBeenCalled())
  })

  it('builds a fresh strip if the track bus is requested again', () => {
    engine.context('chords')
    engine.context(engine.trackBus(2))
    engine.disposeTrack(2)
    const before = created.length
    engine.context(engine.trackBus(2))
    expect(created.length).toBeGreaterThan(before)
  })

  it('ignores a track that has no strip', () => {
    expect(() => engine.disposeTrack(99)).not.toThrow()
  })
})

describe('strip', () => {
  it('is built lazily, with the fader after the effects and the pan before the output', () => {
    expect(created).toHaveLength(0)
    engine.setMix({
      ...engine.DEFAULT_MIX,
      channels: { ...engine.DEFAULT_MIX.channels, bass: { ...engine.DEFAULT_MIX.channels.bass, fx: [] } },
    })
    engine.context('bass')
    const { input, tone, fader, mute, panner, output } = stripNodes()
    expect(input.edges).toEqual([tone])
    expect(tone.edges).toEqual([fader])
    expect(fader.edges).toEqual([mute])
    expect(mute.edges).toEqual([panner])
    expect(panner.edges).toEqual([output])
    expect(output.edges).toEqual([created[0]])
    expect(created.filter((n) => n.kind === 'panner')).toHaveLength(1)
  })

  it('applies volume and pan to the fader and the panner', () => {
    engine.context('bass')
    engine.setChannel('bass', { volume: 0.4, pan: -0.5 })
    const { fader, panner } = stripNodes()
    expect(last(fader.gain)?.[0]).toBe(0.4)
    expect(last(panner.pan)?.[0]).toBe(-0.5)
  })
})

describe('effect chain', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const setup = (fx: FxSlot[], bus: Bus = 'bass') => {
    engine.setChannel(bus, { fx })
    engine.context(bus)
    return stripNodes()
  }
  const biquads = () => created.filter((n) => n.kind === 'biquad').slice(1)
  const compressors = () => created.filter((n) => n.kind === 'compressor').slice(1)

  it('builds the inserts in order between the tone filter and the fader', () => {
    const { tone, fader } = setup([slotOf('compressor', 1), slotOf('filter', 2)])
    const [comp] = compressors()
    const [filter] = biquads()
    expect(tone.edges).toEqual([comp])
    expect(comp.edges).toEqual([filter])
    expect(filter.edges).toEqual([fader])
  })

  it('builds an insert only when it is enabled', () => {
    setup([slotOf('compressor', 1, {}, false), slotOf('chorus', 2, {}, false)])
    expect(compressors()).toHaveLength(0)
    expect(created.filter((n) => n.kind === 'oscillator')).toHaveLength(0)
  })

  it('writes the params of a new insert at once and ramps the following changes', () => {
    setup([slotOf('compressor', 1, { ratio: 6 })])
    const [comp] = compressors()
    expect(comp.ratio.value).toBe(6)
    expect(comp.ratio.setTargetAtTime).not.toHaveBeenCalled()
    engine.setEffectParams('bass', 1, { ratio: 9 })
    expect(last(comp.ratio)?.slice(0, 1)).toEqual([9])
    expect(last(comp.ratio)?.[2]).toBe(0.02)
  })

  it('reuses the nodes of a slot when a param changes', () => {
    setup([slotOf('compressor', 1), slotOf('chorus', 2)])
    const count = created.length
    created.forEach((n) => n.disconnect.mockClear())
    engine.setEffectParams('bass', 2, { rate: 3 })
    engine.setEffectParams('bass', 1, { threshold: -30 })
    vi.advanceTimersByTime(50)
    expect(created).toHaveLength(count)
    created.forEach((n) => expect(n.disconnect).not.toHaveBeenCalled())
  })

  it('does not rewrite a param whose value is unchanged', () => {
    setup([slotOf('compressor', 1)])
    engine.setEffectParams('bass', 1, { ratio: 9 })
    const [comp] = compressors()
    const calls = comp.ratio.setTargetAtTime.mock.calls.length
    engine.setChannel('bass', { volume: 0.3 })
    engine.setEffectParams('bass', 1, { ratio: 9 })
    expect(comp.ratio.setTargetAtTime).toHaveBeenCalledTimes(calls)
  })

  it('does not rebuild anything when setMix gives the same structure', () => {
    setup([slotOf('compressor', 1), slotOf('chorus', 2)])
    const count = created.length
    created.forEach((n) => n.disconnect.mockClear())
    const next = structuredClone(engine.getMix())
    next.channels.bass.fx[0] = slotOf('compressor', 1, { ratio: 12 })
    next.channels.bass.volume = 0.6
    engine.setMix(next)
    vi.advanceTimersByTime(50)
    expect(created).toHaveLength(count)
    created.forEach((n) => expect(n.disconnect).not.toHaveBeenCalled())
    expect(last(compressors()[0].ratio)?.[0]).toBe(12)
  })

  it('rebuilds a slot whose type changed and keeps its neighbours', () => {
    const { fader } = setup([slotOf('compressor', 1), slotOf('chorus', 2)])
    const [comp] = compressors()
    const lfo = created.find((n) => n.kind === 'oscillator')
    engine.changeEffectType('bass', 2, 'filter')
    vi.advanceTimersByTime(20)
    expect(lfo?.stop).toHaveBeenCalled()
    expect(compressors()).toEqual([comp])
    expect(comp.edges).toEqual([biquads()[0]])
    expect(biquads()[0].edges).toEqual([fader])
  })

  it('rewires on reorder without rebuilding', () => {
    const { tone, fader } = setup([slotOf('compressor', 1), slotOf('filter', 2)])
    const count = created.length
    const [comp] = compressors()
    const [filter] = biquads()
    engine.moveEffect('bass', 2, 0)
    expect(tone.edges).toEqual([comp])
    vi.advanceTimersByTime(20)
    expect(tone.edges).toEqual([filter])
    expect(filter.edges).toEqual([comp])
    expect(comp.edges).toEqual([fader])
    expect(created).toHaveLength(count)
  })

  it('ducks the output around a rewire', () => {
    const { output } = setup([slotOf('compressor', 1)])
    expect(output.gain.setTargetAtTime).not.toHaveBeenCalled()
    engine.setEffectOn('bass', 1, false)
    expect(last(output.gain)?.[0]).toBe(0)
    vi.advanceTimersByTime(20)
    expect(last(output.gain)?.[0]).toBe(1)
  })

  it('coalesces several structural changes into one rewire', () => {
    const { output } = setup([slotOf('compressor', 1)])
    engine.setEffectOn('bass', 1, false)
    engine.setEffectOn('bass', 1, true)
    engine.moveEffect('bass', 1, 0)
    vi.advanceTimersByTime(20)
    expect(output.gain.setTargetAtTime).toHaveBeenCalledTimes(2)
  })

  it('disconnects a bypassed slot, stops its LFO, and builds it again when enabled', () => {
    const { tone, fader } = setup([slotOf('tremolo', 1)])
    const lfo = created.find((n) => n.kind === 'oscillator')
    const count = created.length
    engine.setEffectOn('bass', 1, false)
    vi.advanceTimersByTime(20)
    expect(lfo?.stop).toHaveBeenCalled()
    expect(tone.edges).toEqual([fader])
    engine.setEffectOn('bass', 1, true)
    vi.advanceTimersByTime(20)
    expect(created.length).toBeGreaterThan(count)
    expect(created.filter((n) => n.kind === 'oscillator')).toHaveLength(2)
  })

  it('stops the LFO of a removed slot and of a dropped strip', () => {
    setup([slotOf('chorus', 1), slotOf('tremolo', 2)])
    const lfos = created.filter((n) => n.kind === 'oscillator')
    engine.removeEffect('bass', 1)
    vi.advanceTimersByTime(20)
    expect(lfos[0].stop).toHaveBeenCalled()
    expect(lfos[1].stop).not.toHaveBeenCalled()
    engine.disposeTrack(1)
    const track = engine.trackBus(1)
    engine.setChannel(track, { fx: [slotOf('tremolo', 1)] })
    engine.context(track)
    const trackLfo = created.filter((n) => n.kind === 'oscillator').at(-1)
    engine.disposeTrack(1)
    expect(trackLfo?.stop).toHaveBeenCalled()
  })

  it('drops a pending rewire when its strip is disposed', () => {
    const track = engine.trackBus(1)
    engine.setChannel(track, { fx: [slotOf('compressor', 1)] })
    engine.context(track)
    engine.setEffectOn(track, 1, false)
    engine.disposeTrack(1)
    expect(() => vi.advanceTimersByTime(50)).not.toThrow()
  })

  it('follows the tempo on the delay time of a division', () => {
    setup([slotOf('delay', 1, { division: '1/4' })])
    const line = created.find((n) => n.kind === 'delay')
    engine.setTempo(60)
    expect(last(line!.delayTime)?.[0]).toBeCloseTo(1)
    engine.setTempo(120)
    expect(last(line!.delayTime)?.[0]).toBeCloseTo(0.5)
    engine.setEffectParams('bass', 1, { division: '1/8.' })
    expect(last(line!.delayTime)?.[0]).toBeCloseTo(0.375)
  })

  it('shapes drive with a static curve that never changes', () => {
    setup([slotOf('drive', 1)])
    const shaper = created.find((n) => n.kind === 'shaper')
    const curve = shaper?.curve
    expect(curve).not.toBeNull()
    engine.setEffectParams('bass', 1, { drive: 0.9 })
    expect(shaper?.curve).toBe(curve)
  })
})

describe('reverb spaces', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const convolvers = () => created.filter((n) => n.kind === 'convolver')
  const noReverb = () => {
    const mix = structuredClone(engine.DEFAULT_MIX)
    for (const bus of engine.BUSES) mix.channels[bus].fx = mix.channels[bus].fx.filter((s) => s.type !== 'reverb')
    return mix
  }

  it('creates no convolver until a reverb slot is built', () => {
    engine.setMix(noReverb())
    engine.context('bass')
    engine.context('drums')
    expect(convolvers()).toHaveLength(0)
  })

  it('creates a space the first time it is used and shares it between channels', () => {
    engine.context('chords')
    expect(convolvers()).toHaveLength(1)
    engine.context('drums')
    expect(convolvers()).toHaveLength(1)
    engine.context('melody')
    expect(convolvers()).toHaveLength(2)
    engine.setChannel('bass', { fx: [slotOf('reverb', 1, { space: 'hall' })] })
    engine.context('bass')
    expect(convolvers()).toHaveLength(2)
  })

  it('creates a space when a slot switches to it', () => {
    engine.setMix(noReverb())
    engine.setChannel('bass', { fx: [slotOf('reverb', 1, { space: 'room' })] })
    engine.context('bass')
    expect(convolvers()).toHaveLength(1)
    engine.setEffectParams('bass', 1, { space: 'plate' })
    expect(convolvers()).toHaveLength(2)
  })

  it('taps the send at the slot position and keeps the signal passing through', () => {
    engine.setMix(noReverb())
    const { tone, fader } = (() => {
      engine.setChannel('bass', { fx: [slotOf('reverb', 1), slotOf('filter', 2)] })
      engine.context('bass')
      return stripNodes()
    })()
    const [input, out] = created.slice(8, 10)
    expect(tone.edges).toEqual([input])
    expect(input.edges).toContain(out)
    expect(input.edges).toHaveLength(2)
    expect(out.edges).toEqual([biquad()])
    expect(biquad().edges).toEqual([fader])
  })

  it('scales the send with the fader and silences it with the mute, but not the return', () => {
    engine.setMix(noReverb())
    engine.setChannel('bass', { fx: [slotOf('reverb', 1)] })
    engine.context('bass')
    const gate = created[11]
    engine.setChannel('bass', { volume: 0.5 })
    expect(last(gate.gain)?.[0]).toBe(0.5)
    engine.setChannel('bass', { muted: true })
    expect(last(gate.gain)).toEqual([0, 0, 0.003])
    const space = convolvers()[0]
    expect(space.edges).toEqual([created[0]])
    expect(space.gain.setTargetAtTime).not.toHaveBeenCalled()
  })

  it('allows a reverb after the last insert', () => {
    engine.setMix(noReverb())
    engine.setChannel('bass', { fx: [slotOf('filter', 1), slotOf('reverb', 2)] })
    engine.context('bass')
    expect(convolvers()).toHaveLength(1)
  })
})

const biquad = () => created.filter((n) => n.kind === 'biquad')[1]

describe('mute and solo', () => {
  const muteOf = (index: number) => created.slice(STRIP_AT + index * 6, STRIP_AT + index * 6 + 6)[3]
  const level = (mute: FakeNode) => last(mute.gain)?.[0] ?? mute.gain.value

  const fx = (bus: Bus) => engine.setChannel(bus, { fx: [] })

  beforeEach(() => {
    fx('bass')
    fx('chords')
    engine.context('bass')
    engine.context('chords')
  })

  it('ramps the post-fader mute gain in about 10 ms', () => {
    const mute = muteOf(0)
    expect(mute.gain.value).toBe(1)
    engine.setChannel('bass', { muted: true })
    expect(last(mute.gain)).toEqual([0, 0, 0.003])
    engine.setChannel('bass', { muted: false })
    expect(level(mute)).toBe(1)
  })

  it('silences every other channel while one is soloed', () => {
    engine.setSolo('chords', true)
    expect(level(muteOf(0))).toBe(0)
    expect(level(muteOf(1))).toBe(1)
    engine.clearSolo()
    expect(level(muteOf(0))).toBe(1)
    expect(level(muteOf(1))).toBe(1)
  })

  it('lets a soloed channel play even when it is muted', () => {
    engine.setChannel('bass', { muted: true })
    engine.setSolo('bass', true)
    expect(level(muteOf(0))).toBe(1)
    expect(level(muteOf(1))).toBe(0)
  })

  it('applies a solo set before the strip exists', () => {
    engine.setSolo('drums', true)
    fx('drums')
    engine.context('drums')
    expect(muteOf(2).gain.value).toBe(1)
    expect(level(muteOf(0))).toBe(0)
  })

  it('is session-only: not in the mix, kept by an undo, cleared by a reset', () => {
    const listener = vi.fn()
    engine.subscribeSolo(listener)
    const mix = engine.getMix()
    engine.setSolo('bass', true)
    expect(engine.getMix()).toBe(mix)
    expect([...engine.getSolo()]).toEqual(['bass'])
    engine.setMix(structuredClone(engine.getMix()))
    expect([...engine.getSolo()]).toEqual(['bass'])
    engine.resetMix()
    expect(engine.getSolo().size).toBe(0)
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('notifies on change only and hands out a new snapshot each time', () => {
    const listener = vi.fn()
    const off = engine.subscribeSolo(listener)
    const empty = engine.getSolo()
    engine.setSolo('bass', false)
    engine.clearSolo()
    expect(listener).not.toHaveBeenCalled()
    engine.setSolo('bass', true)
    engine.setSolo('bass', true)
    expect(engine.getSolo()).not.toBe(empty)
    expect(listener).toHaveBeenCalledTimes(1)
    off()
    engine.clearSolo()
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('forgets the solo of a track that is disposed', () => {
    engine.setSolo(engine.trackBus(3), true)
    engine.disposeTrack(3)
    expect(engine.getSolo().size).toBe(0)
  })
})

describe('createMeter', () => {
  it('returns null and does not create the audio context when there is none', () => {
    expect(engine.createMeter('master')).toBeNull()
    expect(engine.createMeter('bass')).toBeNull()
    expect(contexts).toBe(0)
  })

  it('attaches one analyser per target and detaches it with the last meter', () => {
    engine.context('bass')
    const a = engine.createMeter('bass')
    const b = engine.createMeter('bass')
    const analysers = created.filter((n) => n.kind === 'analyser')
    expect(analysers).toHaveLength(1)
    expect(analysers[0].fftSize).toBe(256)
    expect(stripNodes().output.edges).toContain(analysers[0])
    a?.dispose()
    expect(stripNodes().output.edges).toContain(analysers[0])
    b?.dispose()
    b?.dispose()
    expect(stripNodes().output.edges).not.toContain(analysers[0])
    expect(engine.createMeter('bass')).not.toBeNull()
    expect(created.filter((n) => n.kind === 'analyser')).toHaveLength(2)
  })

  it('taps the master before the limiter', () => {
    engine.context('bass')
    const meter = engine.createMeter('master')
    const analyser = created.find((n) => n.kind === 'analyser')
    const [master, limiter] = created
    expect(master.edges).toContain(analyser)
    expect(master.edges).toContain(limiter)
    meter?.dispose()
    expect(master.edges).not.toContain(analyser)
  })

  it('reads peak and rms from the time domain data', () => {
    engine.context('bass')
    const meter = engine.createMeter('bass')
    const analyser = created.find((n) => n.kind === 'analyser')!
    analyser.getFloatTimeDomainData.mockImplementation((data: Float32Array) => {
      data.fill(0)
      data[0] = -0.5
      data[1] = 0.5
    })
    const { peak, rms } = meter!.read()
    expect(peak).toBe(0.5)
    expect(rms).toBeCloseTo(Math.sqrt(0.5 / 256))
    meter?.dispose()
    expect(meter?.read()).toEqual({ peak: 0, rms: 0 })
  })

  it('builds the strip of a track that has none yet, and goes silent when it is disposed', () => {
    engine.context('bass')
    const meter = engine.createMeter(engine.trackBus(4))
    expect(meter).not.toBeNull()
    const analyser = created.find((n) => n.kind === 'analyser')!
    analyser.getFloatTimeDomainData.mockImplementation((data: Float32Array) => {
      data.fill(1)
    })
    expect(meter?.read().peak).toBe(1)
    engine.disposeTrack(4)
    expect(meter?.read()).toEqual({ peak: 0, rms: 0 })
    expect(() => meter?.dispose()).not.toThrow()
  })
})

describe('batchMix', () => {
  it('commits once for a group of changes', () => {
    const listener = vi.fn()
    engine.subscribeMix(listener)
    engine.batchMix(() => {
      engine.setChannel('bass', { volume: 0.3 })
      engine.setChannel('bass', { pan: 0.2 })
      engine.setMaster({ master: 0.5 })
      expect(engine.getMix().channels.bass.pan).toBe(0.2)
      expect(listener).not.toHaveBeenCalled()
    })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('does not notify when nothing changed in the group', () => {
    const listener = vi.fn()
    engine.subscribeMix(listener)
    engine.batchMix(() => {})
    expect(listener).not.toHaveBeenCalled()
  })
})

describe('effect edits', () => {
  it('adds, moves, toggles, retypes and removes slots through the mix', () => {
    engine.setChannel('bass', { fx: [] })
    const id = engine.addEffect('bass', 'delay')
    expect(id).toBe(1)
    expect(engine.addEffect('bass', 'filter')).toBe(2)
    engine.moveEffect('bass', 2, 0)
    expect(engine.getMix().channels.bass.fx.map((s) => s.id)).toEqual([2, 1])
    engine.setEffectOn('bass', 1, false)
    expect(engine.getMix().channels.bass.fx[1].on).toBe(false)
    engine.changeEffectType('bass', 1, 'tremolo')
    expect(engine.getMix().channels.bass.fx[1]).toMatchObject({ id: 1, type: 'tremolo', on: false })
    engine.removeEffect('bass', 2)
    expect(engine.getMix().channels.bass.fx.map((s) => s.id)).toEqual([1])
  })

  it('refuses a fifth slot and a second reverb, and notifies only on a real change', () => {
    const listener = vi.fn()
    engine.setChannel('bass', { fx: [] })
    engine.subscribeMix(listener)
    for (let i = 0; i < 4; i++) engine.addEffect('bass', 'chorus')
    expect(engine.addEffect('bass', 'delay')).toBeNull()
    expect(listener).toHaveBeenCalledTimes(4)
    engine.setEffectParams('bass', 1, { rate: 0.7 })
    engine.setEffectOn('bass', 1, true)
    expect(listener).toHaveBeenCalledTimes(4)
    engine.setChannel('bass', { fx: [] })
    expect(engine.addEffect('bass', 'reverb')).toBe(1)
    expect(engine.addEffect('bass', 'reverb')).toBeNull()
  })
})

describe('resumeAudio', () => {
  const suspendedContext = (resume: (self: FakeAudioContext) => Promise<void>) => {
    class Suspended extends FakeAudioContext {
      state = 'suspended'
      resume = vi.fn((): Promise<void> => resume(this))
    }
    vi.stubGlobal('AudioContext', Suspended)
  }

  it('resolves true without resuming when the context already runs', async () => {
    await expect(engine.resumeAudio()).resolves.toBe(true)
  })

  it('waits for the context to resume', async () => {
    let done = false
    suspendedContext(async (ctx) => {
      await Promise.resolve()
      ctx.state = 'running'
      done = true
    })
    vi.resetModules()
    engine = await load()
    await expect(engine.resumeAudio()).resolves.toBe(true)
    expect(done).toBe(true)
  })

  it('resolves false when the browser keeps the context suspended', async () => {
    suspendedContext(async () => {})
    vi.resetModules()
    engine = await load()
    await expect(engine.resumeAudio()).resolves.toBe(false)
  })

  it('resolves false when resume rejects', async () => {
    suspendedContext(() => Promise.reject(new Error('NotAllowedError')))
    vi.resetModules()
    engine = await load()
    await expect(engine.resumeAudio()).resolves.toBe(false)
  })
})

describe('mix subscription', () => {
  it('notifies on every kind of mix change', () => {
    const listener = vi.fn()
    engine.subscribeMix(listener)
    engine.setMaster({ master: 0.5 })
    engine.setChannel('bass', { volume: 0.3 })
    engine.resetMix()
    engine.setMix(engine.DEFAULT_MIX)
    expect(listener).toHaveBeenCalledTimes(4)
  })

  it('stops notifying after unsubscribe', () => {
    const listener = vi.fn()
    const off = engine.subscribeMix(listener)
    off()
    engine.setMaster({ master: 0.5 })
    expect(listener).not.toHaveBeenCalled()
  })

  it('notifies when a track channel is dropped, but not when there is none', () => {
    const listener = vi.fn()
    engine.setChannel(engine.trackBus(3), { volume: 0.5 })
    engine.subscribeMix(listener)
    engine.disposeTrack(9)
    expect(listener).not.toHaveBeenCalled()
    engine.disposeTrack(3)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('exposes a new snapshot only when the mix changes', () => {
    const before = engine.getMix()
    expect(engine.getMix()).toBe(before)
    engine.setMaster({ master: 0.4 })
    expect(engine.getMix()).not.toBe(before)
  })
})

describe('setMix', () => {
  const custom = (): Mix => {
    const mix = structuredClone(engine.DEFAULT_MIX)
    mix.master = 0.6
    mix.masterMuted = true
    mix.channels.drums = { ...mix.channels.drums, volume: 0.25, muted: true, pan: 0.5 }
    mix.channels[engine.trackBus(4)] = { ...mix.channels.melody, volume: 0.7 }
    return mix
  }

  it('replaces the master and every channel', () => {
    engine.setMix(custom())
    const mix = engine.getMix()
    expect(mix.master).toBe(0.6)
    expect(mix.masterMuted).toBe(true)
    expect(mix.channels.drums.volume).toBe(0.25)
    expect(mix.channels[engine.trackBus(4)]?.volume).toBe(0.7)
    expect(mix.channels.chords).toEqual(engine.DEFAULT_MIX.channels.chords)
  })

  it('does not alias the object it is given', () => {
    const given = custom()
    engine.setMix(given)
    given.channels.drums.volume = 0
    expect(engine.getMix().channels.drums.volume).toBe(0.25)
  })

  it('fills the fixed buses a partial mix leaves out', () => {
    const partial = { master: 0.5, masterMuted: false, channels: {} } as unknown as Mix
    engine.setMix(partial)
    expect(engine.getMix().channels.bass).toEqual(engine.DEFAULT_MIX.channels.bass)
  })

  it('pushes the new values to the audio graph', () => {
    engine.context('drums')
    const gains = created.filter((n) => n.kind === 'gain')
    const calls = () => gains.reduce((sum, n) => sum + n.gain.setTargetAtTime.mock.calls.length, 0)
    const before = calls()
    engine.setMix(custom())
    expect(calls()).toBeGreaterThan(before)
  })

  it('tears down the strips of tracks the new mix does not have', () => {
    engine.context('chords')
    engine.setChannel(engine.trackBus(1), { volume: 0.5, fx: [] })
    const before = created.length
    engine.context(engine.trackBus(1))
    const strip = created.slice(before)
    const playing = sources(1)
    engine.track(asSources(playing), engine.trackBus(1))

    engine.setMix(custom())

    playing.forEach((n) => expect(n.stop).toHaveBeenCalled())
    strip.forEach((n) => expect(n.disconnect).toHaveBeenCalled())
    expect(engine.getMix().channels[engine.trackBus(1)]).toBeUndefined()
  })

  it('keeps the strip of a track the new mix still has', () => {
    engine.context('chords')
    engine.context(engine.trackBus(4))
    const before = created.length
    engine.setMix(custom())
    engine.context(engine.trackBus(4))
    expect(created.length).toBe(before)
  })

  it('tears down a strip that never had a channel entry', () => {
    engine.context('melody')
    const before = created.length
    engine.context(engine.trackBus(8))
    const strip = created.slice(before)
    engine.setMix(custom())
    strip.forEach((n) => expect(n.disconnect).toHaveBeenCalled())
  })
})
