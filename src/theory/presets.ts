import {
  CHORD_TYPES,
  DEGREE_FUNCTION,
  isBorrowed,
  seventhsOf,
  typeFits,
  validTypes,
  type Alteration,
  type ChordType,
} from './chords'
import type { BassStyle } from './bassTypes'
import type { SpelledNote } from './notes'
import { pick, type Rng } from './random'
import { fitsMeter, type Meter } from './time'
import { CHORD_RHYTHMS } from './comping'
import { RHYTHMS } from './bassRhythms'
import { DRUM_PATTERNS } from './drums'

export type TonicCategory = 'major' | 'minor' | 'other'

export interface Preset {
  name: string
  chords: string
  fit?: TonicCategory[]
  modes?: string[]
}

export interface PresetChord {
  degree: number
  type: ChordType
}

export function presetChords(preset: Preset): PresetChord[] {
  return preset.chords.split(' ').map((token) => {
    const [d, t = 'triad'] = token.split(':')
    if (!CHORD_TYPES.includes(t as ChordType)) throw new Error(`Unknown chord type in ${preset.name}: ${t}`)
    return { degree: Number(d) - 1, type: t as ChordType }
  })
}

export const presetLength = (preset: Preset) => preset.chords.split(' ').length

const MAJOR: TonicCategory[] = ['major']
const MINOR: TonicCategory[] = ['minor']

export const PRESETS: Preset[] = [
  { name: 'Plagal vamp', chords: '1 4', fit: MAJOR },
  { name: 'Authentic vamp', chords: '1 5:7', fit: MAJOR },
  { name: 'Maj7 float', chords: '1:7 4:7', fit: MAJOR },
  { name: 'Sus vamp', chords: '1:sus2 1', fit: MAJOR },
  { name: 'Jazz ii-V-I', chords: '2:7 5:7 1:7', fit: MAJOR },
  { name: 'Three-chord rock', chords: '1 4 5', fit: MAJOR },
  { name: 'Rising cadence', chords: '4 5:7 1', fit: MAJOR },
  { name: 'Reverse rock', chords: '1 5 4', fit: MAJOR },
  { name: 'Plagal bounce', chords: '1 4 1', fit: MAJOR },
  { name: 'Sus resolution', chords: '5:sus4 5:7 1', fit: MAJOR },
  { name: 'Ninth ii-V-I', chords: '2:9 5:9 1:9', fit: MAJOR },
  { name: 'Pop axis', chords: '1 5 6 4', fit: MAJOR },
  { name: 'Pop axis add9', chords: '1:add9 5 6:7 4:add9', fit: MAJOR },
  { name: '50s doo-wop', chords: '1 6 4 5', fit: MAJOR },
  { name: 'Axis from vi', chords: '6 4 1 5', fit: MAJOR },
  { name: 'Jazz turnaround', chords: '1:7 6:7 2:7 5:7', fit: MAJOR },
  { name: 'Sixth turnaround', chords: '1:6 6:7 2:7 5:7', fit: MAJOR },
  { name: 'Royal road', chords: '4:7 5:7 3:7 6', fit: MAJOR },
  { name: 'Neo-soul descent', chords: '4:7 3:7 2:7 1:7', fit: MAJOR },
  { name: 'Lo-fi loop', chords: '2:9 5:7sus4 1:9 6:7', fit: MAJOR },
  { name: 'Rock anthem', chords: '1 4 5 4', fit: MAJOR },
  { name: 'Folk cadence', chords: '1 4 1 5', fit: MAJOR },
  { name: 'Mediant climb', chords: '1 3 4 5', fit: MAJOR },
  { name: 'Pop resolve', chords: '1 4 6 5:sus4', fit: MAJOR },
  { name: 'Leading-tone lift', chords: '1 4 5 7:7', fit: MAJOR },
  { name: 'Extended cadence', chords: '1 4 2:7 5:7 1', fit: MAJOR },
  { name: 'Doo-wop resolved', chords: '1 6 4 5:7 1', fit: MAJOR },
  { name: 'Mediant walk', chords: '1 3 4 5 1', fit: MAJOR },
  { name: 'Axis return', chords: '1 5 6 4 1', fit: MAJOR },
  { name: 'Rock round', chords: '1 4 5 4 1', fit: MAJOR },
  { name: 'Gospel walk-up', chords: '1 1:6 4:add9 5:7sus4 5:7', fit: MAJOR },
  { name: 'Pop axis resolved', chords: '1 5 6 4 5:sus4 1', fit: MAJOR },
  { name: 'Descending thirds', chords: '1:7 6:7 4:7 2:7 5:7 1:7', fit: MAJOR },
  { name: 'Pop canon (6)', chords: '1 5 6 3 4 5', fit: MAJOR },
  { name: 'Turnaround resolved', chords: '1 4 2:7 5:7 1 5', fit: MAJOR },
  { name: 'Diatonic circle', chords: '1:7 4:7 7:7 3:7 6:7 2:7 5:7', fit: MAJOR },
  { name: 'Short canon', chords: '1 5 6 3 4 1 4', fit: MAJOR },
  { name: 'Circle from iii', chords: '1 3 6 2 5 1 4', fit: MAJOR },
  { name: 'Pachelbel canon', chords: '1 5 6 3 4 1 4 5', fit: MAJOR },
  { name: 'Circle of fifths', chords: '1:7 4:7 7:7 3:7 6:7 2:7 5:7 1:7', fit: MAJOR },
  { name: 'Double turnaround', chords: '1:7 6:7 2:7 5:7 1:6 6:7 2:9 5:9', fit: MAJOR },
  { name: 'Folk song', chords: '1 4 1 5 1 4 5:7 1', fit: MAJOR },

  { name: 'Minor plagal vamp', chords: '1 4', fit: MINOR },
  { name: 'Aeolian vamp', chords: '1 7', fit: MINOR },
  { name: 'Epic vamp', chords: '1 6', fit: MINOR },
  { name: 'Minor seventh vamp', chords: '1:7 4:9', fit: MINOR },
  { name: 'Minor ii-V-i', chords: '2:7 5:7 1:7', fit: MINOR },
  { name: 'Aeolian cadence', chords: '1 6 7', fit: MINOR },
  { name: 'Minor three-chord', chords: '1 4 5', fit: MINOR },
  { name: 'Minor step down', chords: '1 7 6', fit: MINOR },
  { name: 'Minor plagal bounce', chords: '1 4 1', fit: MINOR },
  { name: 'Moody sus', chords: '1:add9 6:7 7:sus2', fit: MINOR },
  { name: 'Andalusian cadence', chords: '1 7 6 5', fit: MINOR },
  { name: 'Epic minor', chords: '1 6 3 7', fit: MINOR },
  { name: 'Epic minor add9', chords: '1:add9 6:7 3:add9 7:sus4', fit: MINOR },
  { name: 'Minor circle', chords: '1:7 4:7 7:7 3:7', fit: MINOR },
  { name: 'Aeolian loop', chords: '1 6 7 1', fit: MINOR },
  { name: 'Minor cadence', chords: '1 4 5 1', fit: MINOR },
  { name: 'Aeolian rock', chords: '1 7 6 7', fit: MINOR },
  { name: 'Minor lament', chords: '1 4 6 5', fit: MINOR },
  { name: 'Minor soul', chords: '1:9 4:7 1:9 5:7', fit: MINOR },
  { name: 'Minor circle (5)', chords: '1 4 7 3 6', fit: MINOR },
  { name: 'Andalusian resolved', chords: '1 7 6 5 1', fit: MINOR },
  { name: 'Epic loop', chords: '1 6 3 7 1', fit: MINOR },
  { name: 'Minor round', chords: '1 4 5 4 1', fit: MINOR },
  { name: 'Epic build', chords: '1 6 3 7 4 5', fit: MINOR },
  { name: 'Minor descent', chords: '1 7 6 7 4 5', fit: MINOR },
  { name: 'Minor ballad', chords: '1:add9 6:7 4:7 5:sus4 1 7', fit: MINOR },
  { name: 'Minor circle (7)', chords: '1:7 4:7 7:7 3:7 6:7 2:7 5:7', fit: MINOR },
  { name: 'Stepwise descent', chords: '1 7 6 5 4 3 7', fit: MINOR },
  { name: 'Minor circle of fifths', chords: '1:7 4:7 7:7 3:7 6:7 2:7 5:7 1:7', fit: MINOR },
  { name: 'Double Andalusian', chords: '1 7 6 5 1 7 6 5', fit: MINOR },

  { name: 'Soul vamp', chords: '1:9 4:9', fit: MAJOR },
  { name: 'Soft pop', chords: '1 6 4', fit: MAJOR },
  { name: 'Lift to IV', chords: '1:add9 4:7 1:add9', fit: MAJOR },
  { name: 'Blues turnaround', chords: '1:7 4:7 1:7 5:7', fit: MAJOR },
  { name: 'Montgomery-Ward', chords: '1 4 2:7 5:7', fit: MAJOR },
  { name: 'Ragtime circle', chords: '3:7 6:7 2:7 5:7', fit: MAJOR },
  { name: 'Optimistic', chords: '4 1 5 6', fit: MAJOR },
  { name: 'Ballad mediant', chords: '1 3 6 4', fit: MAJOR },
  { name: 'Step up', chords: '1 2 3 4', fit: MAJOR },
  { name: 'Canon fragment', chords: '1 5 6 3', fit: MAJOR },
  { name: 'Dreamy sus', chords: '1:sus2 4:add9 6:7 5:sus4', fit: MAJOR },
  { name: 'ii-V chain', chords: '3:7 6:7 2:7 5:7 1:7', fit: MAJOR },
  { name: 'Turnaround home', chords: '1 6 2:7 5:7 1', fit: MAJOR },
  { name: 'Royal road extended', chords: '4:7 5:7 3:7 6:7 2:7 5:7', fit: MAJOR },
  { name: 'Anthem build', chords: '6 4 1 5 6 4', fit: MAJOR },
  { name: 'Scale climb', chords: '1 2 3 4 5 6 5', fit: MAJOR },
  { name: 'Eight-bar blues', chords: '1:7 4:7 1:7 1:7 4:7 4:7 1:7 5:7', fit: MAJOR },
  { name: 'Autumn circle', chords: '2:7 5:7 1:7 4:7 7:7 3:7 6:7 6:7', fit: MAJOR },
  { name: 'Pop chorus', chords: '1 5 6 4 1 5 4 5:sus4', fit: MAJOR },

  { name: 'Trap minor', chords: '1:add9 6:7', fit: MINOR },
  { name: 'Minor drift', chords: '1 4 7', fit: MINOR },
  { name: 'Minor sus fall', chords: '1:sus2 7 6:7', fit: MINOR },
  { name: 'Dark pop', chords: '1 3 7 4', fit: MINOR },
  { name: 'Rising minor', chords: '1 4 6 7', fit: MINOR },
  { name: 'Minor turnaround', chords: '1:7 6:7 2:7 5:7', fit: MINOR },
  { name: 'Minor blues', chords: '1:7 4:7 1:7 5:7', fit: MINOR },
  { name: 'Cinematic', chords: '1 6 3 7:sus4', fit: MINOR },
  { name: 'Minor anthem', chords: '1 3 6 4 5', fit: MINOR },
  { name: 'Lo-fi minor', chords: '1:9 4:9 7:7 3:7 6:7', fit: MINOR },
  { name: 'Film noir', chords: '1:7 6:7 2:7 5:7 1:7 4:7', fit: MINOR },
  { name: 'Minor scale walk', chords: '1 2 3 4 5 6 7', fit: MINOR },
  { name: 'Epic double', chords: '1 6 3 7 1 6 4 5', fit: MINOR },
  { name: 'Minor eight-bar blues', chords: '1:7 4:7 1:7 1:7 4:7 4:7 1:7 5:7', fit: MINOR },

  { name: 'Dorian ii', chords: '1:7 2:7', modes: ['major-1'] },
  { name: 'Dorian soul', chords: '1:9 4:7 7 1:9', modes: ['major-1'] },
  { name: 'Lydian lift', chords: '1:7 2 7:7 1:7', modes: ['major-3'] },
  { name: 'Mixolydian rock', chords: '1 7 4 4', modes: ['major-4'] },
  { name: 'Mixolydian jam', chords: '1:7 4 7 4', modes: ['major-4'] },
  { name: 'Phrygian metal', chords: '1 2 1 7', modes: ['major-2'] },
  { name: 'Harmonic drama', chords: '1 6 4 5:7', modes: ['harmonic-0'] },
  { name: 'Melodic minor jazz', chords: '1:6 2:7 5:7 1:6', modes: ['melodic-0'] },
  { name: 'Dorian vamp', chords: '1:7 4:7', modes: ['major-1'] },
  { name: 'Dorian groove', chords: '1:9 4:9 1:9 4:6', modes: ['major-1'] },
  { name: 'Dorian rock', chords: '1 7 4 1', modes: ['major-1'] },
  { name: 'Phrygian vamp', chords: '1 2', modes: ['major-2'] },
  { name: 'Phrygian loop', chords: '1:7 2:7 7 1', modes: ['major-2'] },
  { name: 'Phrygian descent', chords: '4 3 2 1', modes: ['major-2'] },
  { name: 'Lydian vamp', chords: '1:7 2:7', modes: ['major-3'] },
  { name: 'Lydian float', chords: '1:add9 2 1:7 5', modes: ['major-3'] },
  { name: 'Mixolydian vamp', chords: '1:7 7', modes: ['major-4'] },
  { name: 'Mixolydian cadence', chords: '1 7 4', modes: ['major-4'] },
  { name: 'Rock ♭VII', chords: '1:7sus4 7 4 1:7', modes: ['major-4'] },
  { name: 'Locrian vamp', chords: '1 2', modes: ['major-6'] },
  { name: 'Locrian loop', chords: '1:7 2:7 7 1', modes: ['major-6'] },
  { name: 'Harmonic cadence', chords: '1 4 5:7 1', modes: ['harmonic-0', 'melodic-0'] },
  { name: 'Harmonic ii°-V-i', chords: '2:7 5:9 1:7', modes: ['harmonic-0'] },
  { name: 'Minor with ♭VI', chords: '1 4 6:7 5:7', modes: ['harmonic-0'] },
  { name: 'Jazz minor vamp', chords: '1:6 4:9', modes: ['melodic-0'] },
  { name: 'Flamenco vamp', chords: '1 2', modes: ['harmonic-4'] },
  { name: 'Flamenco cadence', chords: '4 2 1:9', modes: ['harmonic-4'] },
  { name: 'Flamenco loop', chords: '1 2 1 7', modes: ['harmonic-4'] },
  { name: 'Lydian dominant vamp', chords: '1:9 2', modes: ['melodic-3'] },
  { name: 'Lydian dominant loop', chords: '1:7 7 2 1:9', modes: ['melodic-3'] },
  { name: 'Mixolydian ♭6 vamp', chords: '1 7', modes: ['melodic-4'] },
  { name: 'Mixolydian ♭6 loop', chords: '1 4:7 7 1', modes: ['melodic-4'] },
]

export function presetByName(name: string): Preset {
  const preset = PRESETS.find((p) => p.name === name)
  if (!preset) throw new Error(`Unknown preset: ${name}`)
  return preset
}

export function pickerPresets(length: number, modeId: string, category: TonicCategory) {
  const sized = PRESETS.filter((p) => presetLength(p) === length)
  const suggested = sized.filter(
    (p) => p.modes?.includes(modeId) || (!p.modes && (category === 'other' || p.fit?.includes(category))),
  )
  const other = sized.filter((p) => !p.modes && !suggested.includes(p))
  return { suggested, other }
}

const TYPE_WEIGHTS: Record<ChordType, number> = {
  triad: 4,
  '7': 3,
  sus2: 1,
  sus4: 1,
  '6': 1,
  add9: 1,
  '7sus4': 0.5,
  '9': 1,
}

export function randomType(scale: SpelledNote[], degree: number, rng: Rng): ChordType {
  const types = validTypes(scale, degree)
  const total = types.reduce((s, t) => s + TYPE_WEIGHTS[t], 0)
  let r = rng() * total
  for (const t of types) {
    r -= TYPE_WEIGHTS[t]
    if (r < 0) return t
  }
  return types[types.length - 1]
}

// An alteration is a chord that is not the one of the key. Absent reads as diatonic.
export interface Slot extends PresetChord, Alteration {
  locked: boolean
  // The level of the chord, from above 0 to under 1, as a note velocity: absent plays at full level.
  dynamic?: number
  // The chord is tied into the next one: the notes they share keep ringing across the change. Absent is not tied.
  tie?: boolean
}

// What a slot keeps when it is stored: the keyed id and anything else does not belong to the scene.
export const plainSlot = ({ degree, type, locked, quality, alter, seventh, dynamic, tie }: Slot): Slot => ({
  degree,
  type,
  locked,
  ...(dynamic !== undefined ? { dynamic } : {}),
  ...(tie ? { tie } : {}),
  ...(quality ? { quality } : {}),
  ...(alter ? { alter } : {}),
  ...(seventh ? { seventh } : {}),
})

// The chord of a slot the user has not chosen: the key decides its chord again.
export const diatonic = <T extends Slot>({ quality: _q, alter: _a, seventh: _s, ...slot }: T): T => slot as T

// A slot whose fields agree: nothing of an alteration without one, a type the quality takes, a seventh the type takes.
export function settled<T extends Slot>(slot: T): T {
  if (!isBorrowed(slot)) return diatonic(slot)
  const quality = slot.quality ?? 'major'
  const type = typeFits(slot.type, quality) ? slot.type : 'triad'
  const { seventh, ...rest } = slot
  return (seventh && seventhsOf(type, quality).includes(seventh) ? { ...rest, type, seventh } : { ...rest, type }) as T
}

export function randomChord(scale: SpelledNote[], rng: Rng, avoid?: number): PresetChord {
  const degree = pick(
    [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== avoid),
    rng,
  )
  return { degree, type: randomType(scale, degree, rng) }
}

export function randomSlots(previous: Slot[], length: number, scale: SpelledNote[], rng: Rng): Slot[] {
  const out: Slot[] = []
  for (let i = 0; i < length; i++) {
    const old = previous[i]
    out.push(old?.locked ? old : { ...randomChord(scale, rng, out[i - 1]?.degree), locked: false })
  }
  return out
}

export function rerollDegree(degree: number, rng: Rng): number {
  const options = DEGREE_FUNCTION.map((f, d) => ({ f, d }))
    .filter(({ f, d }) => f === DEGREE_FUNCTION[degree] && d !== degree)
    .map(({ d }) => d)
  return pick(options, rng)
}

export type FeelId =
  'pop' | 'ballad' | 'rock' | 'jazz' | 'blues' | 'soul' | 'funk' | 'lofi' | 'latin' | 'folk' | 'hiphop' | 'epic'

export interface Feel {
  name: string
  bassStyle: BassStyle
  bassRhythm: string
  drums: string
  comp: string
}

export const FEELS: Record<FeelId, Feel> = {
  pop: { name: 'Pop', bassStyle: 'root-fifth', bassRhythm: 'pop', drums: 'pop', comp: 'eighths' },
  ballad: { name: 'Ballad', bassStyle: 'smooth', bassRhythm: 'ballad', drums: 'ballad', comp: 'arpBallad' },
  rock: { name: 'Rock', bassStyle: 'root-fifth', bassRhythm: 'rock', drums: 'rock', comp: 'strum' },
  jazz: { name: 'Jazz', bassStyle: 'walking', bassRhythm: 'quarters', drums: 'swing', comp: 'jazzComp' },
  blues: { name: 'Blues', bassStyle: 'boogie', bassRhythm: 'shuffle', drums: 'shuffle', comp: 'gospel' },
  soul: { name: 'Soul', bassStyle: 'arpeggio', bassRhythm: 'motown', drums: 'motown', comp: 'anticipation' },
  funk: { name: 'Funk', bassStyle: 'funk', bassRhythm: 'funk', drums: 'funk', comp: 'funk' },
  lofi: { name: 'Lo-fi', bassStyle: 'smooth', bassRhythm: 'neoSoul', drums: 'lofi', comp: 'arpUpDown' },
  latin: { name: 'Latin', bassStyle: 'root-fifth', bassRhythm: 'bossa', drums: 'bossa', comp: 'bossa' },
  folk: { name: 'Folk', bassStyle: 'root-fifth', bassRhythm: 'country', drums: 'twoStep', comp: 'folkStrum' },
  hiphop: { name: 'Hip-hop', bassStyle: 'pedal', bassRhythm: 'trap', drums: 'trap', comp: 'sustain' },
  epic: { name: 'Epic', bassStyle: 'octave', bassRhythm: 'eighths', drums: 'halfTime', comp: 'halves' },
}

type FeelParts = Pick<Feel, 'bassRhythm' | 'drums' | 'comp'>

// What a feel plays in a meter its own rhythms are not written for. A meter without an entry keeps what it has.
const METER_FEELS: Partial<Record<Meter, FeelParts>> = {
  '3/4': { bassRhythm: 'waltzBass', drums: 'waltz', comp: 'waltz34' },
  '6/8': { bassRhythm: 'bass68', drums: 'sixEight', comp: 'pulse68' },
}

// The feel with the rhythms that fit the meter: the ones it has when they fit, else those of the meter.
export function feelIn(feel: Feel, meter?: Meter): Feel {
  const fallback = meter && METER_FEELS[meter]
  if (!fallback) return feel
  return {
    ...feel,
    bassRhythm: fitsMeter(RHYTHMS[feel.bassRhythm] ?? {}, meter) ? feel.bassRhythm : fallback.bassRhythm,
    drums: fitsMeter(DRUM_PATTERNS[feel.drums] ?? {}, meter) ? feel.drums : fallback.drums,
    comp: fitsMeter(CHORD_RHYTHMS[feel.comp] ?? {}, meter) ? feel.comp : fallback.comp,
  }
}

const FEEL_RULES: [RegExp, FeelId][] = [
  [/blues|boogie/i, 'blues'],
  [/jazz|ii-v|turnaround|autumn|ragtime|montgomery|circle|film noir|melodic minor/i, 'jazz'],
  [/lo-fi|lofi|neo-soul/i, 'lofi'],
  [/funk|dorian/i, 'funk'],
  [/soul|gospel|motown|doo-wop/i, 'soul'],
  [/trap|dark pop/i, 'hiphop'],
  [/flamenco|andalusian|bossa|phrygian|lydian dominant/i, 'latin'],
  [/folk|country|plagal|three-chord|canon|pachelbel/i, 'folk'],
  [/rock|mixolydian|anthem|punk|metal|locrian|harmonic/i, 'rock'],
  [/ballad|lament|cinematic|epic|descent|dreamy|lydian/i, 'ballad'],
]

export function feelOf(preset: Preset): FeelId {
  return FEEL_RULES.find(([re]) => re.test(preset.name))?.[1] ?? (preset.fit?.includes('minor') ? 'epic' : 'pop')
}
