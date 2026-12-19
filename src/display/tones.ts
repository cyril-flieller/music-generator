import { roleOfPc, type Chord, type Role } from '../theory/chords'
import { mod, type SpelledNote } from '../theory/notes'

export const SLOTS = ['s1', 's2', 's3', 's4', 's5', 's6', 's7'] as const
export type Slot = (typeof SLOTS)[number]
export type Tone = Slot | 'scale' | 'out'

export const NOTE_COLORS = ['chord', 'key'] as const
export type NoteColors = (typeof NOTE_COLORS)[number]

export interface ToneInfo {
  tone: Tone
  // The exact role above the reference: R, 2, 3, 4, 5, 6, 7 or 9 over a chord, 1 to 7 over the key. Empty out of the scale.
  label: string
  chordTone: boolean
  inScale: boolean
}

const SLOT_OF_ROLE: Record<Role, Slot> = {
  R: 's1',
  '2': 's2',
  '9': 's2',
  '3': 's3',
  '4': 's4',
  '5': 's5',
  '6': 's6',
  '7': 's7',
}

export const toneOfRole = (role: Role): Slot => SLOT_OF_ROLE[role]

// The tone of a scale degree counted from 0, like Chord.degree.
export const toneOfDegree = (degree: number): Slot => SLOTS[mod(degree, 7)]

interface Input {
  midi: number
  chord?: Chord
  // The key's scale, tonic first: the reference of By key and the notes that are in the scale.
  scale: SpelledNote[]
  noteColors: NoteColors
}

export function toneOfNote({ midi, chord, scale, noteColors }: Input): ToneInfo {
  const pc = mod(midi, 12)
  const degree = scale.findIndex((n) => n.pc === pc)
  const inScale = degree >= 0
  const role = chord && roleOfPc(chord, midi)
  const chordTone = role !== undefined

  if (noteColors === 'key') {
    return inScale
      ? { tone: toneOfDegree(degree), label: String(degree + 1), chordTone, inScale }
      : { tone: 'out', label: '', chordTone, inScale }
  }
  if (role) return { tone: toneOfRole(role), label: role, chordTone, inScale }
  if (!inScale) return { tone: 'out', label: '', chordTone, inScale }
  const rootDegree = chord ? scale.findIndex((n) => n.pc === chord.root.pc) : 0
  return { tone: 'scale', label: String(mod(degree - Math.max(0, rootDegree), 7) + 1), chordTone, inScale }
}

export const ROLE_NAMES: Record<Role, string> = {
  R: 'root',
  '2': '2nd',
  '3': '3rd',
  '4': '4th',
  '5': '5th',
  '6': '6th',
  '7': '7th',
  '9': '9th',
}

const ordinal = (n: string) => (n === '1' ? '1st' : n === '2' ? '2nd' : n === '3' ? '3rd' : `${n}th`)

// The role in words, for a tooltip or a screen reader where the label has no room.
export function describeTone({ tone, label, chordTone }: ToneInfo, noteColors: NoteColors): string {
  if (tone === 'out') return 'outside the scale'
  if (noteColors === 'key') return `degree ${label}${chordTone ? ', chord tone' : ''}`
  return chordTone ? ROLE_NAMES[label as Role] : `scale note, ${ordinal(label)}`
}

// What the legend names next to the tones.
export const REFERENCE_LABEL: Record<NoteColors, string> = {
  chord: 'relative to chord root',
  key: 'relative to key',
}
