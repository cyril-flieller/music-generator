import { describeTone, toneOfNote, type NoteColors, type Tone } from '../display/tones'
import { toneOfPc, type Chord } from './chords'
import { mod, noteName, type SpelledNote } from './notes'

export interface Mark {
  tone: Tone
  // The note's name, drawn on the mark.
  label: string
  // Its role above the reference in words, for the tooltip and the screen reader.
  role: string
  // What the tooltip calls the note when the mark draws something else than its name.
  name?: string
  sounding?: boolean
  target?: boolean
  art?: 'ghost' | 'approach'
  // How far the note is pushed back: a note of the shown scale outside the focus, or only of the parent scale. A faded note has no tone color.
  fade?: 'scale' | 'parent'
}

export interface ToneContext {
  scale: SpelledNote[]
  noteColors: NoteColors
}

export function markOf(midi: number, ctx: ToneContext, chord?: Chord, name?: SpelledNote): Mark {
  const info = toneOfNote({ midi, chord, ...ctx })
  return { tone: info.tone, label: name ? noteName(name) : '', role: describeTone(info, ctx.noteColors) }
}

export const markTitle = ({ label, name, role }: Pick<Mark, 'label' | 'name' | 'role'>) =>
  [name ?? label, role].filter(Boolean).join(', ')

export function chordMarks(chord: Chord, midis: number[], ctx: ToneContext): Map<number, Mark> {
  const marks = new Map<number, Mark>()
  for (const m of midis) marks.set(m, markOf(m, ctx, chord, toneOfPc(chord, m)))
  return marks
}

// Every key of the range that is a chord tone or one of the shown scale notes.
export function pcMarks(
  range: [number, number],
  shown: SpelledNote[],
  ctx: ToneContext,
  chord?: Chord,
): Map<number, Mark> {
  const marks = new Map<number, Mark>()
  for (let m = range[0]; m <= range[1]; m++) {
    const spelled = (chord && toneOfPc(chord, m)) ?? shown.find((t) => t.pc === mod(m, 12))
    if (spelled) marks.set(m, markOf(m, ctx, chord, spelled))
  }
  return marks
}
