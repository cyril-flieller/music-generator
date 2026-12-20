import { useMemo, useRef, type CSSProperties } from 'react'
import { since, useLiveHighlight } from '../../hooks/useLiveHighlight'
import type { MelodyTrack } from '../../hooks/usePlayback'
import { STEPS_PER_BEAT } from '../../theory/melody'
import { EPS } from '../../theory/time'
import type { RollNote } from '../rollTones'
import type { Position } from '../../types'
import { boxesOf, chordColumns } from './columns'
import { OptionsLine, type SummaryItem } from './OptionsLine'

interface Props {
  track: MelodyTrack
  heard: RollNote[]
  lengths: number[]
  // The length of a bar in beats.
  bar?: number
  position?: Position
  live: boolean
  options: SummaryItem[]
}

// Stopped: the options. Playing: one cell per bar on the chords' own columns, the notes drawn in their bar as the playhead
// reaches them, like the drums, and cleared when it wraps.
export function TrackSummary({ track, heard, lengths, bar, position, live, options }: Props) {
  const root = useRef<HTMLOListElement>(null)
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

  if (!live || track.notes.length === 0) return <OptionsLine items={options} />
  return (
    <ol
      ref={root}
      className="cs-chords"
      aria-hidden
      style={{ gridTemplateColumns: chordColumns(lengths, lengths.length, bar), '--pitches': pitches } as CSSProperties}
    >
      {chords.map((boxes, i) => (
        <li
          key={i}
          className="cs-roll-chord"
          style={{ gridTemplateColumns: boxes.map((b) => `minmax(0, ${b.end - b.start}fr)`).join(' ') }}
        >
          {boxes.map((box) => (
            <span key={box.start} className="cs-roll-box" data-start={box.start} data-end={box.end}>
              {notes
                .filter((n) => n.start < box.end - EPS && n.end > box.start + EPS)
                .map((n, k) => {
                  const from = Math.max(n.start, box.start)
                  const to = Math.min(n.end, box.end)
                  const width = box.end - box.start
                  return (
                    <span
                      key={k}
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
      ))}
    </ol>
  )
}
