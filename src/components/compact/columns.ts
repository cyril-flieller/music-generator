import { BEATS_PER_BAR, EPS } from '../../theory/time'

// One column per chord, as wide as the chord lasts. The chords strip and the bass strip share it,
// so a bass segment sits exactly under its chord.
export const chordColumns = (lengths: number[], count: number) =>
  Array.from({ length: count }, (_, i) => `minmax(0, ${lengths[i] ?? BEATS_PER_BAR}fr)`).join(' ')

export interface Box {
  start: number
  end: number
}

// The bars of one chord: the chord is cut at every bar line, so each box is one bar or the part of a bar it covers.
export function boxesOf(start: number, end: number): Box[] {
  const cuts = [start]
  for (
    let b = Math.floor(start / BEATS_PER_BAR + EPS) * BEATS_PER_BAR + BEATS_PER_BAR;
    b < end - EPS;
    b += BEATS_PER_BAR
  )
    cuts.push(b)
  cuts.push(end)
  return cuts.slice(0, -1).map((s, i) => ({ start: s, end: cuts[i + 1] }))
}
