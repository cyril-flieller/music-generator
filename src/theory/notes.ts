export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const
const NATURAL_PC = [0, 2, 4, 5, 7, 9, 11]

export interface SpelledNote {
  letter: number
  acc: number
  pc: number
}

export const mod = (n: number, m: number) => ((n % m) + m) % m

export function spell(letter: number, pc: number): SpelledNote {
  const l = mod(letter, 7)
  const p = mod(pc, 12)
  return { letter: l, acc: mod(p - NATURAL_PC[l] + 6, 12) - 6, pc: p }
}

export function parseNote(name: string): SpelledNote {
  const letter = LETTERS.indexOf(name[0] as (typeof LETTERS)[number])
  if (letter < 0) throw new Error(`Invalid note name: ${name}`)
  let acc = 0
  for (const c of name.slice(1)) acc += c === '#' ? 1 : c === 'b' ? -1 : 0
  return { letter, acc, pc: mod(NATURAL_PC[letter] + acc, 12) }
}

export function accidental(acc: number): string {
  if (acc === 0) return ''
  if (acc === 2) return '𝄪'
  if (acc === -2) return '𝄫'
  return (acc > 0 ? '♯' : '♭').repeat(Math.abs(acc))
}

export const noteName = (n: SpelledNote) => LETTERS[n.letter] + accidental(n.acc)

const SHARP_LETTERS = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6]
const FLAT_LETTERS = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6]
const DEFAULT_FLATS = [3, 10]

export const octaveOf = (midi: number) => Math.floor(midi / 12) - 1

// Context-free name of a MIDI note: sharps except for the pitch classes listed in `flats`.
export function midiName(midi: number, { flats = DEFAULT_FLATS, octave = false } = {}): string {
  const pc = mod(midi, 12)
  const name = noteName(spell((flats.includes(pc) ? FLAT_LETTERS : SHARP_LETTERS)[pc], pc))
  return octave ? name + octaveOf(midi) : name
}

export const KEY_ROOTS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B']

export const displayKey = (name: string) => noteName(parseNote(name))
