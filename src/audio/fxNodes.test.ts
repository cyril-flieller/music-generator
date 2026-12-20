import { describe, expect, it, vi } from 'vitest'
import { FX_PRESETS, FX_TYPES, defaultParams, type FxSlot, type FxType } from './fx'
import { createFx } from './fxNodes'

const param = () => ({ value: 0, setTargetAtTime: vi.fn() })

const node = (kind: string) => ({
  kind,
  gain: param(),
  frequency: param(),
  Q: param(),
  detune: param(),
  delayTime: param(),
  pan: param(),
  threshold: param(),
  knee: param(),
  ratio: param(),
  attack: param(),
  release: param(),
  type: '',
  curve: null as Float32Array | null,
  oversample: 'none',
  connect: vi.fn((target: unknown) => target),
  disconnect: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
})
type FakeNode = ReturnType<typeof node>

function fakeContext() {
  const created: FakeNode[] = []
  const make = (kind: string) => () => {
    const n = node(kind)
    created.push(n)
    return n
  }
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    createGain: make('gain'),
    createBiquadFilter: make('biquad'),
    createDynamicsCompressor: make('compressor'),
    createWaveShaper: make('shaper'),
    createDelay: make('delay'),
    createOscillator: make('oscillator'),
    createStereoPanner: make('panner'),
  }
  return { ctx: ctx as unknown as AudioContext, created }
}

const env = { bpm: () => 120, space: () => node('convolver') as unknown as AudioNode }

const slotOf = (type: FxType, params: object = {}) =>
  ({ id: 1, on: true, type, params: { ...defaultParams(type), ...params } }) as unknown as FxSlot

const modulated: FxType[] = ['chorus', 'tremolo', 'autopan', 'phaser', 'flanger', 'wah']

describe('createFx', () => {
  it.each(FX_TYPES.filter((t) => t !== 'reverb'))('builds %s with defaults and every preset, then disposes', (type) => {
    for (const params of [defaultParams(type), ...FX_PRESETS[type].map((p) => p.params)]) {
      const { ctx, created } = fakeContext()
      const fx = createFx(ctx, slotOf(type, params), env)
      expect(fx.in).toBeDefined()
      expect(fx.out).toBeDefined()
      fx.set(slotOf(type, params).params, 1)
      fx.dispose()
      for (const n of created) expect(n.disconnect).toHaveBeenCalled()
      const lfos = created.filter((n) => n.kind === 'oscillator')
      expect(lfos.length).toBe(modulated.includes(type) ? 1 : 0)
      for (const lfo of lfos) {
        expect(lfo.start).toHaveBeenCalled()
        expect(lfo.stop).toHaveBeenCalled()
      }
    }
  })

  it('smooths a changed param and skips an unchanged one', () => {
    const { ctx, created } = fakeContext()
    const fx = createFx(ctx, slotOf('phaser'), env)
    const lfo = created.find((n) => n.kind === 'oscillator')!
    fx.set(slotOf('phaser', { rate: 2 }).params, 1)
    expect(lfo.frequency.setTargetAtTime).toHaveBeenCalledTimes(1)
    fx.set(slotOf('phaser', { rate: 2 }).params, 2)
    expect(lfo.frequency.setTargetAtTime).toHaveBeenCalledTimes(1)
  })

  it('sets the eq bands and swaps the lofi curve only when the bit depth changes', () => {
    const eq = fakeContext()
    createFx(eq.ctx, slotOf('eq', { low: 6, mid: -3, midFreq: 2000, high: 4 }), env)
    const [low, mid, high] = eq.created
    expect([low.type, mid.type, high.type]).toEqual(['lowshelf', 'peaking', 'highshelf'])
    expect([low.gain.value, mid.gain.value, mid.frequency.value, high.gain.value]).toEqual([6, -3, 2000, 4])

    const lo = fakeContext()
    const fx = createFx(lo.ctx, slotOf('lofi', { bits: 3 }), env)
    const shaper = lo.created.find((n) => n.kind === 'shaper')!
    const first = shaper.curve
    expect(new Set(first).size).toBe(9)
    fx.set(slotOf('lofi', { bits: 3, mix: 0.2 }).params, 1)
    expect(shaper.curve).toBe(first)
    fx.set(slotOf('lofi', { bits: 5 }).params, 2)
    expect(shaper.curve).not.toBe(first)
  })

  it('times the ping-pong legs from the tempo and pans them apart', () => {
    const { ctx, created } = fakeContext()
    createFx(ctx, slotOf('pingpong', { division: '1/4' }), env)
    const lines = created.filter((n) => n.kind === 'delay')
    expect(lines.map((n) => n.delayTime.value)).toEqual([0.5, 0.5])
    expect(created.filter((n) => n.kind === 'panner').map((n) => n.pan.value)).toEqual([-1, 1])
  })

  it('wires the envelope follower into the filter cutoff and flips it for a down sweep', () => {
    const up = fakeContext()
    const fx = createFx(up.ctx, slotOf('envelope', { mode: 'bandpass', sensitivity: 0.5, range: 2 }), env)
    const band = up.created.find((n) => n.kind === 'biquad')
    const sweep = up.created
      .filter((n) => n.kind === 'gain')
      .find((n) => n.connect.mock.calls.some(([t]) => t === band?.detune))
    expect(band?.type).toBe('bandpass')
    expect(sweep?.gain.value).toBe(0.5 * 8 * 2 * 1200)
    expect(up.created.find((n) => n.kind === 'shaper')?.curve).toEqual(new Float32Array([1, 0, 1]))
    fx.set(slotOf('envelope', { mode: 'bandpass', sensitivity: 0.5, range: 2, direction: 'down' }).params, 1)
    expect(sweep?.gain.setTargetAtTime).toHaveBeenCalledWith(-(0.5 * 8 * 2 * 1200), 1, expect.any(Number))
  })
})
