import { afterEach, describe, expect, it, vi } from 'vitest'
import { scaleOf } from '../test/helpers'
import { DEGREE_FUNCTION, validTypes } from './chords'
import { PRESETS, presetByName, presetChords, presetLength, type Slot } from './presets'
import { seededRng } from './random'
import { parseNote } from './notes'
import { ALL_MODES, getMode, scaleNotes } from './scales'
import {
  RANDOM,
  RANDOM_KEYS,
  anotherPreset,
  applyPreset,
  padBars,
  swapSlots,
  type KeyedSlot,
  randomKeyAndMode,
  randomProgression,
  randomStart,
  rerolled,
  reseed,
  sourceLabel,
  type BassBar,
} from './progression'

const scale = scaleOf('C', 'major-0')
let nextId = 1000
const free = (degree: number, type: Slot['type'] = 'triad'): KeyedSlot => ({
  id: nextId++,
  degree,
  type,
  locked: false,
})
const locked = (degree: number, type: Slot['type'] = 'triad'): KeyedSlot => ({
  id: nextId++,
  degree,
  type,
  locked: true,
})
const bare = ({ id: _id, ...slot }: KeyedSlot): Slot => slot

afterEach(() => {
  vi.restoreAllMocks()
})

describe('sourceLabel', () => {
  it('calls hand-made chords Custom and keeps a preset name', () => {
    expect(sourceLabel(RANDOM)).toBe('Custom')
    expect(sourceLabel('Pop axis')).toBe('Pop axis')
  })
})

describe('applyPreset', () => {
  const preset = presetByName('Pop axis add9')
  const target = presetChords(preset)

  it('applies preset degrees and types to unlocked slots', () => {
    const result = applyPreset(preset, [free(2, '7'), free(2, '7')])
    expect(result.source).toBe('Pop axis add9')
    expect(result.modified).toBe(false)
    expect(result.slots.map(bare)).toEqual(target.map((c) => ({ ...c, locked: false })))
  })

  it('keeps the dynamic and the tie of each position and reads as the preset', () => {
    const previous = [
      { ...free(2, '7'), dynamic: 0.4, tie: true },
      free(1),
      { ...free(3), tie: true },
      { ...free(5), dynamic: 0.7, tie: true },
    ]
    const result = applyPreset(preset, previous)
    expect(result.modified).toBe(false)
    expect(result.slots.map((s) => s.dynamic)).toEqual([0.4, undefined, undefined, 0.7])
    expect(result.slots.map((s) => s.tie)).toEqual([true, undefined, true, undefined])
    expect(result.slots.at(-1)).not.toHaveProperty('tie')
  })

  it('gives no expression to the positions it adds and drops the one it removes', () => {
    const longer = applyPreset(presetByName('Pop axis'), [{ ...free(0), dynamic: 0.5 }])
    expect(longer.slots.map((s) => s.dynamic)).toEqual([0.5, undefined, undefined, undefined])
    const shorter = applyPreset(presetByName('Plagal vamp'), [
      free(0),
      { ...free(1), tie: true, dynamic: 0.5 },
      free(2),
    ])
    expect(shorter.slots.map((s) => [s.dynamic, s.tie])).toEqual([
      [undefined, undefined],
      [0.5, undefined],
    ])
  })

  it('keeps a locked slot and flags the progression as modified when it differs', () => {
    const lockedSlot = locked(3, '9')
    const result = applyPreset(preset, [free(0), lockedSlot])
    expect(result.slots[1]).toBe(lockedSlot)
    expect(bare(result.slots[0])).toEqual({ ...target[0], locked: false })
    expect(result.modified).toBe(true)
  })

  it('is not modified when a locked slot matches the preset', () => {
    const result = applyPreset(preset, [{ ...target[0], id: 1, locked: true }])
    expect(result.slots[0].locked).toBe(true)
    expect(result.modified).toBe(false)
  })

  it('drops previous slots beyond the preset length', () => {
    const result = applyPreset(
      preset,
      Array.from({ length: 8 }, () => free(1)),
    )
    expect(result.slots).toHaveLength(target.length)
  })
})

describe('slot ids', () => {
  const preset = presetByName('Pop axis add9')
  const ids = (slots: KeyedSlot[]) => slots.map((s) => s.id)

  it('gives every slot a distinct id', () => {
    const result = applyPreset(preset, [])
    expect(new Set(ids(result.slots)).size).toBe(result.slots.length)
  })

  it('keeps the id of the slot at the same index when a preset is applied', () => {
    const previous = [free(0), free(1), free(2), free(3)]
    expect(ids(applyPreset(preset, previous).slots)).toEqual(ids(previous))
  })

  it('keeps ids through a random progression and gives new slots fresh ones', () => {
    const previous = [free(0), free(1)]
    const result = randomProgression(previous, 4, scale)
    expect(ids(result.slots).slice(0, 2)).toEqual(ids(previous))
    expect(new Set(ids(result.slots)).size).toBe(4)
  })

  it('keeps the id through a reroll', () => {
    const slot = free(0, '7')
    expect(rerolled(slot, true, scale).id).toBe(slot.id)
    expect(rerolled(slot, false, scale).id).toBe(slot.id)
  })

  it('moves ids with the slots on a swap', () => {
    const slots = [free(0), free(1), free(2)]
    const swapped = swapSlots(slots, 0, 2)
    expect(ids(swapped)).toEqual([slots[2].id, slots[1].id, slots[0].id])
    expect(swapped[0]).toBe(slots[2])
  })

  it('keeps the expression of a position through a swap', () => {
    const slots = [{ ...free(0), dynamic: 0.3 }, { ...free(1), tie: true }, free(2)]
    const swapped = swapSlots(slots, 0, 1)
    expect(swapped.map((s) => s.degree)).toEqual([1, 0, 2])
    expect(swapped.map((s) => s.dynamic)).toEqual([0.3, undefined, undefined])
    expect(swapped.map((s) => s.tie)).toEqual([undefined, true, undefined])
  })

  it('does not change the chords or consume extra randomness', () => {
    const run = () => {
      vi.spyOn(Math, 'random').mockImplementation(seededRng(7))
      const result = randomProgression([], 6, scale)
      vi.restoreAllMocks()
      return result.slots.map(bare)
    }
    expect(run()).toEqual(run())
  })
})

describe('randomProgression', () => {
  it('returns the requested length with the random source and no modified flag', () => {
    const result = randomProgression([], 6, scale)
    expect(result.source).toBe(RANDOM)
    expect(result.modified).toBe(false)
    expect(result.slots).toHaveLength(6)
  })

  it('keeps locked slots', () => {
    const keep = locked(5, '7')
    const result = randomProgression([free(0), keep], 4, scale)
    expect(result.slots[1]).toBe(keep)
  })

  it('keeps the expression of each position and never ties the last chord', () => {
    const previous = [{ ...free(0), dynamic: 0.4, tie: true }, free(1), { ...free(2), tie: true }]
    const result = randomProgression(previous, 2, scale, seededRng(4))
    expect(result.slots.map((s) => s.dynamic)).toEqual([0.4, undefined])
    expect(result.slots.map((s) => s.tie)).toEqual([true, undefined])
    expect(randomProgression(previous, 5, scale, seededRng(4)).slots.map((s) => s.tie)).toEqual([
      true,
      undefined,
      true,
      undefined,
      undefined,
    ])
  })
})

describe('anotherPreset', () => {
  const previous = applyPreset(presetByName('Pop axis'), [])

  it('returns a preset of the requested length', () => {
    const result = anotherPreset('major-0', 4, scale, previous)
    const preset = PRESETS.find((p) => p.name === result.source)
    expect(preset).toBeDefined()
    expect(presetLength(preset!)).toBe(4)
    expect(result.slots).toHaveLength(4)
  })

  it('falls back to a random progression when no preset has that length', () => {
    const result = anotherPreset('major-0', 16, scale, previous, seededRng(3))
    expect(result.source).toBe(RANDOM)
    expect(result.slots).toHaveLength(16)
  })

  it('picks a different preset than the previous one', () => {
    for (let i = 0; i < 20; i++) {
      expect(anotherPreset('major-0', 4, scale, previous).source).not.toBe('Pop axis')
    }
  })

  it('keeps locked slots from the previous progression', () => {
    const keep = locked(6, '7')
    const result = anotherPreset('major-0', 4, scale, { ...previous, slots: [keep, ...previous.slots.slice(1)] })
    expect(result.slots[0]).toBe(keep)
  })
})

describe('rerolled', () => {
  it('returns a locked slot unchanged', () => {
    const slot = locked(0, '7')
    expect(rerolled(slot, true, scale)).toBe(slot)
    expect(rerolled(slot, false, scale)).toBe(slot)
  })

  it('keeps the dynamic and the tie of the slot', () => {
    const slot = { ...free(0, '7'), dynamic: 0.4, tie: true }
    for (const random of [true, false]) {
      expect(rerolled(slot, random, scale)).toMatchObject({ dynamic: 0.4, tie: true })
    }
  })

  it('preset mode keeps the type and swaps the degree within the same harmonic function', () => {
    for (let degree = 0; degree < 7; degree++) {
      for (let i = 0; i < 10; i++) {
        const result = rerolled(free(degree, '7'), false, scale)
        expect(result.type).toBe('7')
        expect(result.locked).toBe(false)
        expect(result.degree).not.toBe(degree)
        expect(DEGREE_FUNCTION[result.degree]).toBe(DEGREE_FUNCTION[degree])
      }
    }
  })

  it('random mode returns a different valid degree with a type valid for it', () => {
    vi.spyOn(Math, 'random').mockImplementation(seededRng(42))
    for (let i = 0; i < 30; i++) {
      const result = rerolled(free(2), true, scale)
      expect(result.degree).toBeGreaterThanOrEqual(0)
      expect(result.degree).toBeLessThan(7)
      expect(result.degree).not.toBe(2)
      expect(validTypes(scale, result.degree)).toContain(result.type)
    }
  })
})

describe('padBars', () => {
  it('fills missing bars with seed index + 1, unlocked', () => {
    const bars: BassBar[] = [{ seed: 99, locked: true }]
    expect(padBars(bars, 3)).toEqual([
      { seed: 99, locked: true },
      { seed: 2, locked: false },
      { seed: 3, locked: false },
    ])
  })

  it('never truncates existing bars', () => {
    const bars: BassBar[] = [1, 2, 3, 4].map((seed) => ({ seed, locked: false }))
    expect(padBars(bars, 2)).toEqual(bars)
  })
})

describe('reseed', () => {
  const barOf = (seeds: number[], bar: number) => `bar:${seeds[bar]}`

  it('keeps locked bars and bars not selected', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const bars: BassBar[] = [
      { seed: 10, locked: true },
      { seed: 20, locked: false },
      { seed: 30, locked: false },
    ]
    const result = reseed(bars, 3, (i) => i !== 2, barOf)
    expect(result[0]).toBe(bars[0])
    expect(result[2]).toBe(bars[2])
    expect(result[1]).toEqual({ seed: 2 ** 30, locked: false })
  })

  it('pads to the requested length before reseeding', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.25)
    const result = reseed([], 3, () => true, barOf)
    expect(result).toHaveLength(3)
    expect(result.every((b) => b.seed === 2 ** 29)).toBe(true)
  })

  it('retries until the bar signature changes', () => {
    const random = vi.spyOn(Math, 'random')
    random
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(1 / 2 ** 31)
    const parityOf = (seeds: number[], bar: number) => String(seeds[bar] % 2)
    const result = reseed([{ seed: 2, locked: false }], 1, () => true, parityOf)
    expect(random).toHaveBeenCalledTimes(3)
    expect(result[0].seed).toBe(1)
  })

  it('gives up after 12 attempts when the signature never changes', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const result = reseed(
      [{ seed: 5, locked: false }],
      1,
      () => true,
      () => 'same',
    )
    expect(random).toHaveBeenCalledTimes(12)
    expect(result[0].seed).toBe(2 ** 30)
  })
})

describe('randomKeyAndMode', () => {
  it('picks a playable key and one of the 21 modes', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 200; i++) {
      const { key, mode } = randomKeyAndMode()
      expect(RANDOM_KEYS).toContain(key)
      expect(ALL_MODES.map((m) => m.id)).toContain(mode)
      expect(scaleNotes(parseNote(key), getMode(mode)).every((n) => Math.abs(n.acc) <= 1)).toBe(true)
      seen.add(mode)
    }
    expect(seen.size).toBeGreaterThan(10)
  })
})

describe('randomStart', () => {
  it('is reproducible with a seeded generator', () => {
    const shape = (seed: number) => {
      const { key, mode, progression, feel } = randomStart(4, seededRng(seed))
      return { key, mode, feel, source: progression.source, chords: progression.slots.map((s) => [s.degree, s.type]) }
    }
    expect(shape(7)).toEqual(shape(7))
  })

  it('draws everything from the generator it is given', () => {
    const random = vi.spyOn(Math, 'random')
    randomStart(4, seededRng(3))
    expect(random).not.toHaveBeenCalled()
    random.mockRestore()
  })
})
