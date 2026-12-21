import { buildChord, isBorrowed } from './chords'
import { parseNote, type SpelledNote } from './notes'
import {
  FEELS,
  diatonic,
  feelOf,
  pickerPresets,
  presetByName,
  presetChords,
  randomChord,
  randomSlots,
  rerollDegree,
  type Preset,
  type Slot,
  type TonicCategory,
} from './presets'
import { pick, type Rng } from './random'
import { ALL_MODES, getMode, scaleNotes } from './scales'

export const RANDOM = 'random'

export const sourceLabel = (source: string) => (source === RANDOM ? 'Custom' : source)
export const INITIAL_PRESET = 'Pop axis add9'

// The id follows a slot through reorders so per-card UI state stays with its chord.
export interface KeyedSlot extends Slot {
  id: number
}

export interface Progression {
  source: string
  modified: boolean
  slots: KeyedSlot[]
}

let lastId = 0
const newId = () => ++lastId

// Dynamic and tie belong to the position in the progression, not to the chord that stands there.
const withExpressionOf = <T extends Slot>(target: T, source?: Slot): T => {
  if (target.dynamic === source?.dynamic && Boolean(target.tie) === Boolean(source?.tie)) return target
  const { dynamic: _dynamic, tie: _tie, ...slot } = target
  const { dynamic, tie } = source ?? {}
  return { ...slot, ...(dynamic !== undefined ? { dynamic } : {}), ...(tie ? { tie } : {}) } as T
}

// The last chord has nothing to tie into.
const untiedEnd = (slots: KeyedSlot[]): KeyedSlot[] =>
  slots.map((slot, i) => {
    if (i < slots.length - 1 || !slot.tie) return slot
    const { tie: _tie, ...rest } = slot
    return rest
  })

// A fresh slot takes over the id and the expression of the slot it replaces at the same index, so a regenerate keeps the card.
const keyed = (slot: Slot, previous: KeyedSlot[], i: number): KeyedSlot =>
  previous[i]?.locked ? previous[i] : { ...withExpressionOf(slot, previous[i]), id: previous[i]?.id ?? newId() }

export function swapSlots(slots: KeyedSlot[], from: number, to: number): KeyedSlot[] {
  const next = [...slots]
  ;[next[from], next[to]] = [withExpressionOf(slots[to], slots[from]), withExpressionOf(slots[from], slots[to])]
  return next
}

export type BassBar = { seed: number; locked: boolean }

export function categoryOf(scale: SpelledNote[]): TonicCategory {
  const tonic = buildChord(scale, 0)
  return tonic.intervals[1] === 4 && tonic.intervals[2] === 7
    ? 'major'
    : tonic.intervals[1] === 3 && tonic.intervals[2] === 7
      ? 'minor'
      : 'other'
}

export function applyPreset(preset: Preset, previous: KeyedSlot[]): Progression {
  const target = presetChords(preset)
  const slots = untiedEnd(target.map((c, i) => keyed({ ...c, locked: false }, previous, i)))
  const modified = slots.some((s, i) => s.degree !== target[i].degree || s.type !== target[i].type || isBorrowed(s))
  return { source: preset.name, modified, slots }
}

export const randomProgression = (
  previous: KeyedSlot[],
  length: number,
  scale: SpelledNote[],
  rng: Rng = Math.random,
): Progression => ({
  source: RANDOM,
  modified: false,
  slots: untiedEnd(randomSlots(previous, length, scale, rng).map((slot, i) => keyed(slot, previous, i))),
})

export function anotherPreset(
  mode: string,
  length: number,
  scale: SpelledNote[],
  previous: Progression,
  rng: Rng = Math.random,
): Progression {
  const { suggested, other } = pickerPresets(length, mode, categoryOf(scale))
  const pool = suggested.length > 0 ? suggested : other
  if (pool.length === 0) return randomProgression(previous.slots, length, scale, rng)
  const fresh = pool.filter((p) => p.name !== previous.source)
  return applyPreset(pick(fresh.length > 0 ? fresh : pool, rng), previous.slots)
}

export function rerolled(slot: KeyedSlot, random: boolean, scale: SpelledNote[], rng: Rng = Math.random): KeyedSlot {
  if (slot.locked) return slot
  if (random) return { ...diatonic(slot), ...randomChord(scale, rng, slot.degree) }
  return { ...diatonic(slot), degree: rerollDegree(slot.degree, rng) }
}

export const padBars = (bars: BassBar[], length: number): BassBar[] =>
  Array.from({ length: Math.max(length, bars.length) }, (_, i) => bars[i] ?? { seed: i + 1, locked: false })

export const reseed = (
  bars: BassBar[],
  length: number,
  which: (i: number, b: BassBar) => boolean,
  barOf: (seeds: number[], bar: number) => string,
  rng: Rng = Math.random,
): BassBar[] => {
  const padded = padBars(bars, length)
  const seeds = padded.map((b) => b.seed)
  return padded.map((b, i) => {
    if (!which(i, b) || b.locked) return b
    const before = barOf(seeds, i)
    let seed = b.seed
    for (let attempt = 0; attempt < 12; attempt++) {
      seed = Math.floor(rng() * 2 ** 31)
      const next = [...seeds]
      next[i] = seed
      if (barOf(next, i) !== before) break
    }
    seeds[i] = seed
    return { ...b, seed }
  })
}

export const RANDOM_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']

const cleanSpelling = (key: string, modeId: string) =>
  scaleNotes(parseNote(key), getMode(modeId)).every((n) => Math.abs(n.acc) <= 1)

// A key whose spelling stays clean in the mode, other than `avoid` when another one is left.
export function randomKey(modeId: string, rng: () => number = Math.random, avoid?: string): string {
  const clean = RANDOM_KEYS.filter((k) => cleanSpelling(k, modeId))
  const pool = clean.length > 0 ? clean : RANDOM_KEYS
  const others = pool.filter((k) => k !== avoid)
  const from = others.length > 0 ? others : pool
  return from[Math.floor(rng() * from.length)]
}

export function randomKeyAndMode(rng: () => number = Math.random): { key: string; mode: string } {
  const mode = ALL_MODES[Math.floor(rng() * ALL_MODES.length)].id
  return { key: randomKey(mode, rng), mode }
}

export function randomStart(length = 4, rng: Rng = Math.random) {
  const { key, mode } = randomKeyAndMode(rng)
  const scale = scaleNotes(parseNote(key), getMode(mode))
  const progression = anotherPreset(mode, length, scale, applyPreset(presetByName(INITIAL_PRESET), []), rng)
  return { key, mode, progression, feel: FEELS[feelOf(presetByName(progression.source))] }
}
