import { buildChord } from './chords'
import { parseNote, type SpelledNote } from './notes'
import {
  FEELS,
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
import { pick } from './random'
import { ALL_MODES, getMode, scaleNotes } from './scales'

export const RANDOM = 'random'
export const INITIAL_PRESET = 'Pop axis add9'
export const INITIAL_FEEL = FEELS[feelOf(presetByName(INITIAL_PRESET))]

export interface Progression {
  source: string
  modified: boolean
  slots: Slot[]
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

export function applyPreset(preset: Preset, previous: Slot[]): Progression {
  const target = presetChords(preset)
  const slots = target.map((c, i) => (previous[i]?.locked ? previous[i] : { ...c, locked: false }))
  const modified = slots.some((s, i) => s.degree !== target[i].degree || s.type !== target[i].type)
  return { source: preset.name, modified, slots }
}

export const randomProgression = (previous: Slot[], length: number, scale: SpelledNote[]): Progression => ({
  source: RANDOM,
  modified: false,
  slots: randomSlots(previous, length, scale, Math.random),
})

export function anotherPreset(mode: string, length: number, scale: SpelledNote[], previous: Progression): Progression {
  const { suggested, other } = pickerPresets(length, mode, categoryOf(scale))
  const pool = suggested.length > 0 ? suggested : other
  const fresh = pool.filter((p) => p.name !== previous.source)
  return applyPreset(pick(fresh.length > 0 ? fresh : pool, Math.random), previous.slots)
}

export function rerolled(slot: Slot, random: boolean, scale: SpelledNote[]): Slot {
  if (slot.locked) return slot
  if (random) return { ...slot, ...randomChord(scale, Math.random, slot.degree) }
  return { ...slot, degree: rerollDegree(slot.degree, Math.random) }
}

export const padBars = (bars: BassBar[], length: number): BassBar[] =>
  Array.from({ length: Math.max(length, bars.length) }, (_, i) => bars[i] ?? { seed: i + 1, locked: false })

export const reseed = (
  bars: BassBar[],
  length: number,
  which: (i: number, b: BassBar) => boolean,
  barOf: (seeds: number[], bar: number) => string,
): BassBar[] => {
  const padded = padBars(bars, length)
  const seeds = padded.map((b) => b.seed)
  return padded.map((b, i) => {
    if (!which(i, b) || b.locked) return b
    const before = barOf(seeds, i)
    let seed = b.seed
    for (let attempt = 0; attempt < 12; attempt++) {
      seed = Math.floor(Math.random() * 2 ** 31)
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

export function randomKeyAndMode(rng: () => number = Math.random): { key: string; mode: string } {
  const mode = ALL_MODES[Math.floor(rng() * ALL_MODES.length)].id
  const keys = RANDOM_KEYS.filter((k) => cleanSpelling(k, mode))
  const pool = keys.length > 0 ? keys : RANDOM_KEYS
  return { key: pool[Math.floor(rng() * pool.length)], mode }
}

export function randomStart(length = 4) {
  const { key, mode } = randomKeyAndMode()
  const scale = scaleNotes(parseNote(key), getMode(mode))
  const progression = anotherPreset(mode, length, scale, applyPreset(presetByName(INITIAL_PRESET), []))
  return { key, mode, progression, feel: FEELS[feelOf(presetByName(progression.source))] }
}
