import { useMemo, useRef, type CSSProperties, type ReactNode } from 'react'
import { since, useLiveHighlight } from '../../hooks/useLiveHighlight'
import type { MelodyTrack } from '../../hooks/usePlayback'
import { STEPS_PER_BEAT } from '../../theory/melody'
import { EPS } from '../../theory/time'
import type { Chord } from '../../theory/chords'
import type { SpelledNote } from '../../theory/notes'
import type { RollNote } from '../rollTones'
import type { Position } from '../../types'
import { ChordRows } from './ChordRows'
import { CompactFrame } from './CompactFrame'
import { NoteStrip } from './NoteStrip'
import { NotesStack } from './NotesStack'
import { boxesOf } from './columns'
import { OptionsLine, type SummaryItem } from './OptionsLine'
import { useTrackView } from './trackView'
import { useWrittenNotes } from './useWrittenNotes'

interface Props {
  track: MelodyTrack
  heard: RollNote[]
  chords: Chord[]
  scale: SpelledNote[]
  lengths: number[]
  // The length of a bar in beats.
  bar?: number
  position?: Position
  live: boolean
  options: SummaryItem[]
}

// Stopped: the options, then the names of the notes the track plays. Playing: the notes as the playhead reaches them, as a
// mini roll or named on the chords' columns like the bass and the melody, as the track chose or else as the display
// preference says, and cleared when it wraps.
export function TrackSummary(props: Props) {
  const { track, heard, chords, scale, lengths, bar, position, live, options } = props
  const view = useTrackView(track)
  // The notes the track plays, each once, in the order they come, in the tone of the first one.
  const tags = useMemo(() => {
    const seen = new Set<number>()
    return track.notes.flatMap((n, i) => {
      const midi = n.midi + track.transpose
      if (seen.has(midi) || !heard[i]) return []
      seen.add(midi)
      return [{ name: heard[i].title.split(',')[0], tone: heard[i].tone }]
    })
  }, [track, heard])
  const frame = { options: <OptionsLine items={options} />, line: <NotesStack label="Notes" tags={tags} /> }
  return view === 'notes' ? (
    <NotesView
      {...frame}
      track={track}
      chords={chords}
      scale={scale}
      lengths={lengths}
      bar={bar}
      position={position}
      live={live}
    />
  ) : (
    <RollView {...frame} track={track} heard={heard} lengths={lengths} bar={bar} position={position} live={live} />
  )
}

interface FrameProps {
  options: ReactNode
  line: ReactNode
  track: MelodyTrack
  lengths: number[]
  bar?: number
  position?: Position
  live: boolean
}

function NotesView({
  options,
  line,
  track,
  chords,
  scale,
  lengths,
  bar,
  position,
  live,
}: FrameProps & { chords: Chord[]; scale: SpelledNote[] }) {
  const notes = useWrittenNotes(track, position, live)
  return (
    <CompactFrame playing={live && track.notes.length > 0} options={options} line={line}>
      <NoteStrip notes={notes} chords={chords} lengths={lengths} bar={bar} scaleNotes={scale} />
    </CompactFrame>
  )
}

// One cell per bar on the chords' own columns, the notes drawn in their bar as the playhead reaches them, like the drums.
function RollView({ options, line, track, heard, lengths, bar, position, live }: FrameProps & { heard: RollNote[] }) {
  const root = useRef<HTMLDivElement>(null)
  useLiveHighlight(root, live ? position : undefined, 'on', since)
  const chords = useMemo(() => {
    let at = 0
    return lengths.map((beats) => {
      const first = at
      at += beats
      return boxesOf(first, at, bar)
    })
  }, [lengths, bar])
  // The pitches the track really uses fill the height of the strip, from its lowest to its highest note.
  const { notes, pitches } = useMemo(() => {
    const pitch = track.notes.map((n) => n.midi + track.transpose)
    const lo = Math.min(...pitch)
    const range = Math.max(...pitch) - lo
    return {
      pitches: range + 1,
      notes: track.notes.map((n, i) => ({
        start: n.step / STEPS_PER_BEAT,
        end: (n.step + n.length) / STEPS_PER_BEAT,
        height: range === 0 ? 0.5 : (pitch[i] - lo) / range,
        ...heard[i],
      })),
    }
  }, [track, heard])

  return (
    <CompactFrame playing={live && track.notes.length > 0} options={options} line={line}>
      {track.notes.length > 0 && (
        <ChordRows
          ref={root}
          lengths={lengths}
          count={lengths.length}
          bar={bar}
          aria-hidden
          style={{ '--pitches': pitches } as CSSProperties}
        >
          {(row) =>
            chords.slice(row.from, row.to).map((boxes, k) => (
              <li
                key={row.from + k}
                className="cs-roll-chord"
                style={{ gridTemplateColumns: boxes.map((b) => `minmax(0, ${b.end - b.start}fr)`).join(' ') }}
              >
                {boxes.map((box) => (
                  <span key={box.start} className="cs-roll-box" data-start={box.start} data-end={box.end}>
                    {notes
                      .filter((n) => n.start < box.end - EPS && n.end > box.start + EPS)
                      .map((n, j) => {
                        const from = Math.max(n.start, box.start)
                        const to = Math.min(n.end, box.end)
                        const width = box.end - box.start
                        return (
                          <span
                            key={j}
                            className="cs-roll-note"
                            data-tone={n.tone}
                            title={n.title}
                            data-start={n.start}
                            data-end={n.end}
                            style={
                              {
                                left: `${((from - box.start) / width) * 100}%`,
                                width: `calc(${((to - from) / width) * 100}% - 1px)`,
                                '--up': n.height,
                              } as CSSProperties
                            }
                          />
                        )
                      })}
                  </span>
                ))}
              </li>
            ))
          }
        </ChordRows>
      )}
    </CompactFrame>
  )
}
