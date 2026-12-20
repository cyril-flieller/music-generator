import type { Segment } from '../audio/transport'
import type { Chord } from '../theory/chords'
import { timelineOf, type ChordTimeline } from '../theory/timeline'
import type { Position } from '../types'

interface NowChip {
  symbol: string
  roman: string
  degree: number
}

export interface NowPlaying {
  index: number
  current: NowChip
  upcoming: NowChip[]
  start: number
  length: number
  // The length of a bar in beats.
  bar: number
  bars: number
  position: Position
  // Set while the song plays.
  part?: { name: string; rep: number; repeat: number }
}

interface Source {
  // The chord under the playhead.
  playing: number | null
  songOn: boolean
  mainOn: boolean
  loop: boolean
  // The part and repetition under the playhead while the song plays.
  segment: { partId: string; rep: number } | null
  parts: readonly { id: string; name: string; repeat: number }[]
  segments: Segment[]
  chords: Chord[]
  timeline: ChordTimeline
  position: Position
}

const chipOf = ({ symbol, roman, degree }: Chord): NowChip => ({ symbol, roman, degree })

// What the bar shows of the chord that plays: it and the next ones, from the open scene or from the part being played.
export function nowPlaying(s: Source): NowPlaying | null {
  const { playing, songOn, segment } = s
  if (playing === null) return null
  const part = songOn ? s.parts.find((p) => p.id === segment?.partId) : undefined
  const inputs = songOn ? s.segments.find((g) => g.partId === segment?.partId)?.inputs : undefined
  if (songOn ? !(part && inputs) : !s.mainOn) return null
  const list = inputs?.chords ?? s.chords
  const timeline = inputs ? timelineOf(list.length, inputs.changes, inputs.meter) : s.timeline
  if (!list[playing]) return null
  const ahead = s.loop || songOn ? Math.min(3, list.length - 1) : Math.min(3, list.length - 1 - playing)
  return {
    index: playing,
    current: chipOf(list[playing]),
    upcoming: Array.from({ length: ahead }, (_, k) => chipOf(list[(playing + 1 + k) % list.length])),
    start: timeline.starts[playing] ?? 0,
    length: timeline.lengths[playing] ?? timeline.bar,
    bar: timeline.bar,
    bars: Math.max(1, Math.ceil(timeline.total / timeline.bar)),
    position: s.position,
    part: part && segment ? { name: part.name, rep: segment.rep + 1, repeat: part.repeat } : undefined,
  }
}
