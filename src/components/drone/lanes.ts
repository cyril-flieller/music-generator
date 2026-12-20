import type { Tone } from '../../display/tones'
import { barBeats } from '../../theory/time'

// A run of chords over which a held note keeps one tone.
export interface ColorSpan {
  tone: Tone
  from: number
  to: number
  beats: number
}

// One note of one voice, held from chord `from` to chord `to` (both included) with the same MIDI number. The audio holds
// it as one note. The colors can change inside it, because a tone is a role above the chord that sounds under it.
export interface LaneHold {
  midi: number
  from: number
  to: number
  beats: number
  spans: ColorSpan[]
}

// The holds of every voice. `voicings` is indexed chord, then voice, voice 1 first (the highest). Consecutive chords
// with the same MIDI note on a voice merge into one hold, whatever their tones.
export function buildLanes(
  voicings: number[][],
  lengths: number[],
  toneOf: (midi: number, chord: number) => Tone,
  bar = barBeats(),
): LaneHold[][] {
  const voices = voicings[0]?.length ?? 0
  return Array.from({ length: voices }, (_, voice) => {
    const holds: LaneHold[] = []
    voicings.forEach((chord, i) => {
      const midi = chord[voice]
      const beats = lengths[i] ?? bar
      const tone = toneOf(midi, i)
      const last = holds.at(-1)
      if (last && last.midi === midi) {
        last.to = i
        last.beats += beats
        const tail = last.spans[last.spans.length - 1]
        if (tail.tone === tone) {
          tail.to = i
          tail.beats += beats
        } else last.spans.push({ tone, from: i, to: i, beats })
        return
      }
      holds.push({ midi, from: i, to: i, beats, spans: [{ tone, from: i, to: i, beats }] })
    })
    return holds
  })
}

// A hold as one row of chords shows it: the part of the hold, and of its color spans, that falls in chords from..to
// (both included). `cont` is set when the hold began on an earlier row.
export interface RowHold {
  hold: LaneHold
  from: number
  to: number
  cont: boolean
  spans: ColorSpan[]
}

export function holdsIn(holds: LaneHold[], from: number, to: number): RowHold[] {
  return holds
    .filter((h) => h.to >= from && h.from <= to)
    .map((hold) => ({
      hold,
      from: Math.max(hold.from, from),
      to: Math.min(hold.to, to),
      cont: hold.from < from,
      spans: hold.spans
        .filter((s) => s.to >= from && s.from <= to)
        .map((s) => ({ ...s, from: Math.max(s.from, from), to: Math.min(s.to, to) })),
    }))
}
