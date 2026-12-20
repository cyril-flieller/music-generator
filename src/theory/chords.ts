import { accidental, mod, noteName, spell, type SpelledNote } from './notes'

export type HarmonicFunction = 'T' | 'PD' | 'D'
// A chord that is not the one of the key on its scale degree: D major in A minor, Bb major in C, G#dim in A minor.
// The quality is the triad it is built on. The alteration moves the root by a semitone and keeps the letter of the
// degree (Bb, not A#). The seventh is the colour of the seventh of a seventh chord: dominant is the minor seventh
// (C7, Cm7, Cm7b5), major the major seventh (Cmaj7), minor the diminished seventh and only on a diminished triad.
export type Quality = 'major' | 'minor' | 'dim' | 'aug'
export const QUALITY_IDS: readonly Quality[] = ['major', 'minor', 'dim', 'aug']
export type Alter = -1 | 1
export type Seventh = 'dominant' | 'major' | 'minor'
export const SEVENTH_IDS: readonly Seventh[] = ['dominant', 'major', 'minor']

export interface Alteration {
  quality?: Quality
  alter?: Alter
  seventh?: Seventh
}

// A chord is outside the key as soon as it has a quality or an altered root. The root alone reads as major.
export const isBorrowed = (a: Alteration | undefined): boolean => !!a && (a.quality !== undefined || !!a.alter)

export type Role = 'R' | '2' | '3' | '4' | '5' | '6' | '7' | '9'

export const DEGREE_FUNCTION: HarmonicFunction[] = ['T', 'PD', 'T', 'PD', 'D', 'T', 'D']

export const CHORD_TYPES = ['triad', 'sus2', 'sus4', '6', 'add9', '7', '7sus4', '9'] as const
export type ChordType = (typeof CHORD_TYPES)[number]

const SHAPES: Record<ChordType, { steps: number[]; roles: Role[]; fallback?: ChordType }> = {
  triad: { steps: [0, 2, 4], roles: ['R', '3', '5'] },
  sus2: { steps: [0, 1, 4], roles: ['R', '2', '5'], fallback: 'triad' },
  sus4: { steps: [0, 3, 4], roles: ['R', '4', '5'], fallback: 'triad' },
  '6': { steps: [0, 2, 4, 5], roles: ['R', '3', '5', '6'], fallback: 'triad' },
  add9: { steps: [0, 2, 4, 1], roles: ['R', '3', '5', '9'], fallback: 'triad' },
  '7': { steps: [0, 2, 4, 6], roles: ['R', '3', '5', '7'], fallback: 'triad' },
  '7sus4': { steps: [0, 3, 4, 6], roles: ['R', '4', '5', '7'], fallback: '7' },
  '9': { steps: [0, 2, 4, 6, 1], roles: ['R', '3', '5', '7', '9'], fallback: '7' },
}

const MAJOR_OFFSETS = [0, 2, 4, 5, 7, 9, 11]
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']

const QUALITIES: Record<string, { symbol: string; roman: string }> = {
  '4,7': { symbol: '', roman: '' },
  '3,7': { symbol: 'm', roman: '' },
  '3,6': { symbol: '°', roman: '°' },
  '4,8': { symbol: '+', roman: '+' },
  '4,8,10': { symbol: '+7', roman: '+7' },
  '2,7': { symbol: 'sus2', roman: 'sus2' },
  '5,7': { symbol: 'sus4', roman: 'sus4' },
  '4,7,9': { symbol: '6', roman: '6' },
  '3,7,9': { symbol: 'm6', roman: '6' },
  '4,7,2': { symbol: 'add9', roman: 'add9' },
  '3,7,2': { symbol: 'm(add9)', roman: 'add9' },
  '4,7,11': { symbol: 'maj7', roman: 'maj7' },
  '4,7,10': { symbol: '7', roman: '7' },
  '3,7,10': { symbol: 'm7', roman: '7' },
  '3,7,11': { symbol: 'm(maj7)', roman: 'maj7' },
  '3,6,10': { symbol: 'm7♭5', roman: 'ø7' },
  '3,6,9': { symbol: '°7', roman: '°7' },
  '4,8,11': { symbol: '+maj7', roman: '+maj7' },
  '5,7,10': { symbol: '7sus4', roman: '7sus4' },
  '4,7,11,2': { symbol: 'maj9', roman: 'maj9' },
  '4,7,10,2': { symbol: '9', roman: '9' },
  '3,7,10,2': { symbol: 'm9', roman: '9' },
  '3,7,11,2': { symbol: 'm(maj9)', roman: 'maj9' },
  '4,7,10,1': { symbol: '7♭9', roman: '7♭9' },
}

export interface Chord {
  degree: number
  type: ChordType
  root: SpelledNote
  tones: SpelledNote[]
  roles: Role[]
  intervals: number[]
  symbol: string
  roman: string
  func: HarmonicFunction
  // Set when the chord is outside the key, with what it was built on. The root alone reads as a major triad.
  quality?: Quality
  alter?: Alter
  seventh?: Seventh
  // The key scale with the letters the chord alters spelled as the chord has them: the notes to play over it.
  scale: SpelledNote[]
}

const TRIADS: Record<Quality, [number, number]> = { major: [4, 7], minor: [3, 7], dim: [3, 6], aug: [4, 8] }
const SEVENTH_SEMITONES: Record<Seventh, number> = { dominant: 10, major: 11, minor: 9 }

// What a type makes of a chord outside the key. A suspension, a sixth or a ninth sit on a perfect fifth.
const PERFECT_ONLY: readonly ChordType[] = ['sus2', 'sus4', '6', 'add9', '7sus4', '9']

export const typeFits = (type: ChordType, quality: Quality) =>
  !PERFECT_ONLY.includes(type) || quality === 'major' || quality === 'minor'

// The sevenths a type takes on a quality, the first one being the default.
export function seventhsOf(type: ChordType, quality: Quality): Seventh[] {
  if (type === '7') return quality === 'dim' ? ['dominant', 'minor'] : ['dominant', 'major']
  if (type === '9') return ['dominant', 'major']
  if (type === '7sus4') return ['dominant']
  return []
}

// The chord on the degree, built from the triad the alteration asks for and not from the key.
function borrowedTones(
  scale: SpelledNote[],
  degree: number,
  type: ChordType,
  { quality, alter, seventh }: Alteration,
): { tones: SpelledNote[]; seventh?: Seventh } | null {
  const q = quality ?? 'major'
  if (!typeFits(type, q)) return null
  const key = scale[degree]
  const root = spell(key.letter, key.pc + (alter ?? 0))
  const at = (steps: number, semitones: number) => spell(scale[(degree + steps) % 7].letter, root.pc + semitones)
  const [third, fifth] = TRIADS[q]
  const colour = seventhsOf(type, q)
  const chosen = colour.find((x) => x === seventh) ?? colour[0]
  const top = chosen && at(6, SEVENTH_SEMITONES[chosen])
  switch (type) {
    case 'triad':
      return { tones: [root, at(2, third), at(4, fifth)] }
    case 'sus2':
      return { tones: [root, at(1, 2), at(4, fifth)] }
    case 'sus4':
      return { tones: [root, at(3, 5), at(4, fifth)] }
    case '6':
      return { tones: [root, at(2, third), at(4, fifth), at(5, 9)] }
    case 'add9':
      return { tones: [root, at(2, third), at(4, fifth), at(1, 14)] }
    case '7':
      return { tones: [root, at(2, third), at(4, fifth), top!], seventh: chosen }
    case '7sus4':
      return { tones: [root, at(3, 5), at(4, fifth), top!], seventh: chosen }
    case '9':
      return { tones: [root, at(2, third), at(4, fifth), top!, at(1, 14)], seventh: chosen }
  }
}

// An altered root says what it leads to: the flat degrees lean on the dominant, a sharp fourth too. A major triad with
// a minor seventh away from the dominant is a dominant of its own.
function functionOf(degree: number, type: ChordType, alt: Alteration | undefined, seventh?: Seventh): HarmonicFunction {
  if (!isBorrowed(alt)) return DEGREE_FUNCTION[degree]
  if (alt?.alter === -1 && [1, 5, 6].includes(degree)) return 'PD'
  if (alt?.alter === 1 && degree === 3) return 'PD'
  if (alt?.alter) return DEGREE_FUNCTION[degree]
  const dominant = ['7', '9', '7sus4'].includes(type) && seventh === 'dominant'
  return dominant && (alt?.quality ?? 'major') === 'major' ? 'D' : DEGREE_FUNCTION[degree]
}

function tryBuild(scale: SpelledNote[], degree: number, type: ChordType, alt?: Alteration): Chord | null {
  const shape = SHAPES[type]
  const borrowed = isBorrowed(alt) ? borrowedTones(scale, degree, type, alt!) : null
  if (isBorrowed(alt) && !borrowed) return null
  const tones = borrowed?.tones ?? shape.steps.map((o) => scale[(degree + o) % 7])
  const root = tones[0]
  const intervals = tones.map((t) => mod(t.pc - root.pc, 12))
  const quality = QUALITIES[intervals.slice(1).join(',')]
  if (!quality) return null
  const offset = mod(root.pc - scale[0].pc - MAJOR_OFFSETS[degree] + 6, 12) - 6
  const numeral = intervals[1] === 3 ? ROMAN[degree].toLowerCase() : ROMAN[degree]
  const seventh = borrowed?.seventh
  const changed = [...scale]
  for (const t of tones) changed[mod(t.letter - scale[0].letter, 7)] = t
  return {
    degree,
    type,
    root,
    tones,
    roles: shape.roles,
    intervals,
    symbol: noteName(root) + quality.symbol,
    roman: accidental(offset) + numeral + quality.roman,
    func: functionOf(degree, type, alt, seventh),
    ...(borrowed ? { quality: alt?.quality ?? ('major' as const) } : {}),
    ...(borrowed && alt?.alter ? { alter: alt.alter } : {}),
    ...(seventh ? { seventh } : {}),
    scale: changed,
  }
}

// What a chord outside the key cannot be built as becomes the nearest type it can be.
export function buildChord(
  scale: SpelledNote[],
  degree: number,
  type: ChordType = 'triad',
  alteration?: Alteration,
): Chord {
  let current: ChordType | undefined = type
  while (current) {
    const chord = tryBuild(scale, degree, current, alteration)
    if (chord) return chord
    current = SHAPES[current].fallback
  }
  throw new Error(`No chord on degree ${degree + 1}`)
}

// The types a chord can take on its degree, outside the key as well.
export const validTypes = (scale: SpelledNote[], degree: number, alteration?: Alteration) =>
  CHORD_TYPES.filter((t) => tryBuild(scale, degree, t, alteration) !== null)

export const roleOfPc = (chord: Chord, pc: number): Role | undefined => {
  const i = chord.tones.findIndex((t) => t.pc === mod(pc, 12))
  return i < 0 ? undefined : chord.roles[i]
}

export const toneOfPc = (chord: Chord, pc: number) => chord.tones.find((t) => t.pc === mod(pc, 12))
