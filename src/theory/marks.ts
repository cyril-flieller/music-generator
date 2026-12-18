import { roleOfPc, toneOfPc, type Chord } from './chords'
import { mod, noteName, type SpelledNote } from './notes'

export type Mark = { role: string; label?: string; sounding?: boolean; target?: boolean }

export function chordMarks(chord: Chord, midis: number[]): Map<number, Mark> {
  const marks = new Map<number, Mark>()
  for (const m of midis) {
    const tone = toneOfPc(chord, m)
    marks.set(m, { role: roleOfPc(chord, m) ?? 'scale', label: tone && noteName(tone) })
  }
  return marks
}

export function pcMarks(range: [number, number], scale: SpelledNote[], chord?: Chord): Map<number, Mark> {
  const marks = new Map<number, Mark>()
  for (let m = range[0]; m <= range[1]; m++) {
    const chordRole = chord && roleOfPc(chord, m)
    const tone = (chord && toneOfPc(chord, m)) ?? scale.find((t) => t.pc === mod(m, 12))
    if (chordRole) marks.set(m, { role: chordRole, label: tone && noteName(tone) })
    else if (tone) marks.set(m, { role: 'scale', label: noteName(tone) })
  }
  return marks
}
