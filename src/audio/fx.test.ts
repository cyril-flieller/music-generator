import { describe, expect, it } from 'vitest'
import {
  BUSES,
  DEFAULT_MIX,
  FX_PRESETS,
  FX_SPEC,
  FX_TYPES,
  MAX_FX,
  TRACK_CHANNEL,
  addFx,
  applyFxPreset,
  canAddFx,
  defaultChannel,
  defaultParams,
  moveFx,
  newSlot,
  patchFxParams,
  removeFx,
  retypeFx,
  sanitizeParams,
  toggleFx,
  trackBus,
  type EnumParam,
  type FxSlot,
  type NumberParam,
} from './fx'

const ids = (fx: readonly FxSlot[]) => fx.map((s) => s.id)

describe('FX_SPEC', () => {
  it('has a default inside its own range for every param of every type', () => {
    for (const type of FX_TYPES) {
      for (const spec of Object.values(FX_SPEC[type].params) as (NumberParam | EnumParam)[]) {
        if (spec.kind === 'number') {
          expect(spec.min).toBeLessThan(spec.max)
          expect(spec.default).toBeGreaterThanOrEqual(spec.min)
          expect(spec.default).toBeLessThanOrEqual(spec.max)
          expect(spec.step).toBeGreaterThan(0)
        } else {
          expect(spec.options.map((o) => o.value)).toContain(spec.default)
        }
      }
    }
  })

  it('caps the delay feedback below runaway and lists the five divisions', () => {
    expect(FX_SPEC.delay.params.feedback.max).toBe(0.9)
    expect(FX_SPEC.delay.params.division.options.map((o) => o.value)).toEqual(['1/16', '1/8T', '1/8', '1/8.', '1/4'])
  })

  it('has a label, uniquely named presets and defaults that survive sanitizing for every type', () => {
    expect(new Set(FX_TYPES).size).toBe(FX_TYPES.length)
    expect(Object.keys(FX_SPEC).sort()).toEqual([...FX_TYPES].sort())
    for (const type of FX_TYPES) {
      expect(FX_SPEC[type].label).not.toBe('')
      expect(FX_PRESETS[type].length).toBeGreaterThan(0)
      expect(new Set(FX_PRESETS[type].map((p) => p.name)).size).toBe(FX_PRESETS[type].length)
      expect(sanitizeParams(type, defaultParams(type))).toEqual(defaultParams(type))
    }
  })

  it('bounds the new effects as specified', () => {
    const { eq, lofi, flanger, phaser, envelope } = FX_SPEC
    expect([eq.params.low.min, eq.params.low.max]).toEqual([-12, 12])
    expect([eq.params.midFreq.min, eq.params.midFreq.max]).toEqual([300, 5000])
    expect([lofi.params.bits.min, lofi.params.bits.max]).toEqual([2, 12])
    expect(flanger.params.feedback.max).toBeLessThan(1)
    expect(phaser.params.feedback.max).toBeLessThan(1)
    expect(envelope.label).toBe('Envelope filter')
    expect(envelope.params.mode.options.map((o) => o.value)).toEqual(['lowpass', 'bandpass'])
    expect(envelope.params.direction.options.map((o) => o.value)).toEqual(['up', 'down'])
    expect(FX_PRESETS.envelope.map((p) => p.name)).toEqual(['Funk bass', 'Quack', 'Subtle', 'Down sweep'])
    expect(FX_SPEC.pingpong.params.division).toBe(FX_SPEC.delay.params.division)
    expect(FX_SPEC.pingpong.params.feedback.max).toBe(0.9)
  })

  it('offers a limiter as a compressor preset', () => {
    expect(FX_PRESETS.compressor.find((p) => p.name === 'Limiter')?.params).toMatchObject({ ratio: 20, attack: 1 })
  })

  it('keeps every preset inside the spec', () => {
    for (const type of FX_TYPES) {
      for (const preset of FX_PRESETS[type]) {
        expect(sanitizeParams(type, preset.params)).toEqual(preset.params)
      }
    }
  })
})

describe('sanitizeParams', () => {
  it('clamps numbers, falls back on junk and ignores unknown keys', () => {
    expect(sanitizeParams('tremolo', { rate: 99, depth: 'x', extra: 1 })).toEqual({ rate: 12, depth: 0.5 })
    expect(sanitizeParams('chorus', null)).toEqual(defaultParams('chorus'))
    expect(sanitizeParams('filter', { mode: 'notch', frequency: NaN })).toEqual(defaultParams('filter'))
  })
})

describe('defaults', () => {
  it('gives each channel its own effect list, within the limits', () => {
    for (const channel of [...BUSES.map((bus) => DEFAULT_MIX.channels[bus]), TRACK_CHANNEL]) {
      expect(channel.fx.length).toBeLessThanOrEqual(MAX_FX)
      expect(channel.fx.filter((s) => s.type === 'reverb').length).toBeLessThanOrEqual(1)
      expect(new Set(ids(channel.fx)).size).toBe(channel.fx.length)
    }
    const a = defaultChannel('bass')
    a.fx.pop()
    expect(DEFAULT_MIX.channels.bass.fx).toHaveLength(1)
    expect(defaultChannel(trackBus(3))).toEqual(TRACK_CHANNEL)
    expect(defaultChannel(trackBus(3)).fx).not.toBe(TRACK_CHANNEL.fx)
  })
})

describe('effect list edits', () => {
  const list = (): FxSlot[] => [newSlot('filter', 1), newSlot('delay', 2), newSlot('chorus', 5)]

  it('adds with the next free id and refuses past the maximum', () => {
    const added = addFx(list(), 'drive')
    expect(ids(added)).toEqual([1, 2, 5, 6])
    expect(addFx(added, 'drive')).toBe(added)
    expect(canAddFx(added, 'tremolo')).toBe(false)
  })

  it('accepts a single reverb', () => {
    const one = addFx([], 'reverb')
    expect(canAddFx(one, 'reverb')).toBe(false)
    expect(addFx(one, 'reverb')).toBe(one)
    expect(canAddFx(one, 'delay')).toBe(true)
  })

  it('removes, moves and toggles by id', () => {
    expect(ids(removeFx(list(), 2))).toEqual([1, 5])
    expect(ids(moveFx(list(), 5, 0))).toEqual([5, 1, 2])
    expect(ids(moveFx(list(), 1, 99))).toEqual([2, 5, 1])
    expect(toggleFx(list(), 2, false)[1].on).toBe(false)
  })

  it('patches params through the spec', () => {
    const next = patchFxParams(list(), 2, { feedback: 7, division: '1/4' })
    expect(next[1].params).toMatchObject({ feedback: 0.9, division: '1/4' })
    expect(next[0].params).toEqual(defaultParams('filter'))
  })

  it('retypes with default params and never makes a second reverb', () => {
    const next = retypeFx(list(), 2, 'tremolo')
    expect(next[1]).toEqual({ id: 2, on: true, type: 'tremolo', params: defaultParams('tremolo') })
    const withReverb = addFx(list(), 'reverb')
    expect(retypeFx(withReverb, 2, 'reverb')).toBe(withReverb)
  })

  it('applies a preset by name', () => {
    const next = applyFxPreset(list(), 2, 'Slapback')
    expect(next[1].params).toEqual(FX_PRESETS.delay[0].params)
    expect(applyFxPreset(list(), 2, 'Nope')).toHaveLength(3)
  })
})
