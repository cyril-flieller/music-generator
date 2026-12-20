import { toneOfNote } from '../display/tones'
import type { BassNote } from '../theory/bass'
import type { Chord } from '../theory/chords'
import { compHits, compNotes, fitToLength, type ChordRhythm, type ChordSpan } from '../theory/comping'
import type { ToneContext } from '../theory/marks'
import { EPS, barBeats } from '../theory/time'
import { startsOf } from '../theory/timeline'
import { shapeNotes, type GuitarShape } from '../voicing/guitar'
import type { TabBar } from './Tab'

export const nominalSpans = (lengths: number[]): ChordSpan[] =>
  startsOf(lengths).map((start, i) => ({ start, length: lengths[i] }))

// A pushed chord sounds before its own bar, so a note belongs to the bar it is heard in.
function locate(starts: number[], lengths: number[], at: number) {
  const bar = Math.max(
    0,
    starts.findLastIndex((s) => s <= at + EPS),
  )
  const beat = Math.max(0, at - starts[bar])
  return { bar, beat, room: lengths[bar] - beat }
}

export function chordTabBars(
  chords: Chord[],
  shapes: (GuitarShape | null)[],
  comps: ChordRhythm[],
  lengths: number[],
  spans: ChordSpan[],
  tones: ToneContext,
  bar = barBeats(),
): TabBar[] {
  const starts = startsOf(lengths)
  const bars: TabBar[] = lengths.map((beats) => ({ notes: [], beats }))
  chords.forEach((chord, i) => {
    const shape = shapes[i]
    if (!shape) return
    const comp = comps[i]
    const byPitch = shapeNotes(shape).sort((a, b) => a.midi - b.midi)
    const hits = compHits(comp, spans[i].start, spans[i].length, bar)
    const picks = compNotes(
      hits,
      byPitch.map((_, k) => k),
      comp.arpeggio,
    )
    hits.forEach((h, k) => {
      const { bar, beat, room } = locate(starts, lengths, spans[i].start + h.beat)
      for (const p of picks[k]) {
        const { string, fret, midi } = byPitch[p]
        bars[bar].notes.push({
          beat,
          beats: Math.min(h.beats, room),
          string,
          text: String(fret),
          midi,
          tone: toneOfNote({ midi, chord, ...tones }).tone,
          velocity: h.velocity,
        })
      }
      if (h.kind === 'down' || h.kind === 'up') {
        const marks = (bars[bar].marks ??= [])
        marks.push({ beat, text: h.kind === 'down' ? '↓' : '↑' })
      }
    })
  })
  return bars
}

export function bassTabBars(
  line: BassNote[][],
  lengths: number[],
  spans: ChordSpan[],
  locks: boolean[],
  chords: Chord[],
  tones: ToneContext,
  bar = barBeats(),
): TabBar[] {
  const starts = startsOf(lengths)
  const bars: TabBar[] = lengths.map((beats, b) => ({
    notes: [],
    beats,
    state: locks[b] ? 'locked' : undefined,
  }))
  lengths.forEach((_, i) => {
    for (const n of fitToLength(line[i] ?? [], spans[i].length, bar)) {
      const { bar, beat, room } = locate(starts, lengths, spans[i].start + n.beat)
      bars[bar].notes.push({
        beat,
        beats: Math.min(n.beats, room),
        string: n.string,
        midi: n.midi,
        tone: toneOfNote({ midi: n.midi, chord: chords[i], ...tones }).tone,
        art: n.role === 'ghost' || n.role === 'approach' ? n.role : undefined,
        velocity: n.velocity,
        text: n.role === 'ghost' ? 'x' : n.tied ? `(${n.fret})` : String(n.fret),
      })
    }
  })
  return bars
}
