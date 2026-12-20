import { accidental, mod, noteName, spell, type SpelledNote } from './notes'

export type HarmonicFunction = 'T' | 'PD' | 'D'
// A triad built on a scale degree but with the third the other way round: D major in A minor, E major in A minor.
export type Quality = 'major' | 'minor'
export const QUALITY_IDS: readonly Quality[] = ['major', 'minor']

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
  // Set when the chord takes a quality other than the one of the key.
  quality?: Quality
  // The key scale with the letters the chord alters spelled as the chord has them: the notes to play over it.
  scale: SpelledNote[]
}

// The triad of the degree with the third and the fifth spelled from its root, each on the letter it has in the scale.
function triadOf(scale: SpelledNote[], degree: number, quality: Quality): SpelledNote[] {
  const root = scale[degree % 7]
  const at = (o: number, semitones: number) => spell(scale[(degree + o) % 7].letter, root.pc + semitones)
  return [root, at(2, quality === 'major' ? 4 : 3), at(4, 7)]
}

function tryBuild(scale: SpelledNote[], degree: number, type: ChordType, wanted?: Quality): Chord | null {
  const shape = SHAPES[type]
  const tones = wanted ? triadOf(scale, degree, wanted) : shape.steps.map((o) => scale[(degree + o) % 7])
  const root = tones[0]
  const intervals = tones.map((t) => mod(t.pc - root.pc, 12))
  const quality = QUALITIES[intervals.slice(1).join(',')]
  if (!quality) return null
  const offset = mod(root.pc - scale[0].pc - MAJOR_OFFSETS[degree] + 6, 12) - 6
  const numeral = intervals[1] === 3 ? ROMAN[degree].toLowerCase() : ROMAN[degree]
  return {
    degree,
    type,
    root,
    tones,
    roles: shape.roles,
    intervals,
    symbol: noteName(root) + quality.symbol,
    roman: accidental(offset) + numeral + quality.roman,
    func: DEGREE_FUNCTION[degree],
    ...(wanted ? { quality: wanted } : {}),
    scale: scale.map((n, i) => (i === (degree + 2) % 7 ? tones[1] : i === (degree + 4) % 7 ? tones[2] : n)),
  }
}

// The quality counts for a triad only: any other type is built from the key.
export function buildChord(scale: SpelledNote[], degree: number, type: ChordType = 'triad', quality?: Quality): Chord {
  let current: ChordType | undefined = type
  while (current) {
    const chord = tryBuild(scale, degree, current, current === 'triad' && type === 'triad' ? quality : undefined)
    if (chord) return chord
    current = SHAPES[current].fallback
  }
  throw new Error(`No chord on degree ${degree + 1}`)
}

// A chord outside the key is a triad, and nothing else.
export const validTypes = (scale: SpelledNote[], degree: number, quality?: Quality) =>
  quality ? ['triad' as const] : CHORD_TYPES.filter((t) => tryBuild(scale, degree, t) !== null)

export const roleOfPc = (chord: Chord, pc: number): Role | undefined => {
  const i = chord.tones.findIndex((t) => t.pc === mod(pc, 12))
  return i < 0 ? undefined : chord.roles[i]
}

export const toneOfPc = (chord: Chord, pc: number) => chord.tones.find((t) => t.pc === mod(pc, 12))
