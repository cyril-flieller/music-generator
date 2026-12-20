import { useMemo, useRef, type CSSProperties } from 'react'
import { since, useLiveHighlight } from '../../hooks/useLiveHighlight'
import type { MelodyTrack } from '../../hooks/usePlayback'
import { STEPS_PER_BEAT } from '../../theory/melody'
import { EPS } from '../../theory/time'
import type { RollNote } from '../rollTones'
import type { Position } from '../../types'
import { ChordRows } from './ChordRows'
import { CompactFrame } from './CompactFrame'
import { NotesStack } from './NotesStack'
import { boxesOf } from './columns'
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

// Stopped: the options, then the names of the notes the track plays. Playing: one cell per bar on the chords' own columns,
// the notes drawn in their bar as the playhead reaches them, like the drums, and cleared when it wraps.
export function TrackSummary({ track, heard, lengths, bar, position, live, options }: Props) {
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
    <CompactFrame
      playing={live && track.notes.length > 0}
      options={<OptionsLine items={options} />}
      line={<NotesStack label="Notes" tags={tags} />}
    >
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
