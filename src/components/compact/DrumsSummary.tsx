import { useMemo, useRef } from 'react'
import { HIT_LOOK } from '../../display/hits'
import { since, useLiveHighlight } from '../../hooks/useLiveHighlight'
import type { Position } from '../../types'
import { DRUM_VOICES, VOICE_LABELS, type DrumVoice, type Hit } from '../../theory/drums'
import { clsx } from '../../util/clsx'
import { barBeats } from '../../theory/time'
import { chordColumns } from './columns'
import { OptionsLine, type SummaryItem } from './OptionsLine'

// A busy pattern can sound more instruments at once than this. The extra ones share the top row.
const MAX_ROWS = 6

interface Props {
  rows: Record<DrumVoice, Hit[]>
  // Chord lengths in beats: the same columns as the chords and the bass strips.
  lengths: number[]
  // The length of a bar in beats.
  bar?: number
  position?: Position
  playing: boolean
  kitName: string
  options: SummaryItem[]
}

const LEVEL: Record<Hit, number> = { '.': 0, g: 1, x: 2, X: 3 }

// The columns the playhead has reached stay lit until the progression wraps.

function Brick({ voice, hit }: { voice: DrumVoice; hit: Hit }) {
  const { name, className } = HIT_LOOK[hit]
  return <span className={clsx('cs-brick', `voice-${voice}`, className)} title={`${VOICE_LABELS[voice]}, ${name}`} />
}

interface Cell {
  key: string
  start: number
  bricks: { voice: DrumVoice; hit: Hit; row: number }[]
}

// One cell per step of every chord, so the pattern lines up under the chords.
function buildCells(rows: Props['rows'], lengths: number[], used: DrumVoice[], bar: number): Cell[][] {
  const steps = rows.kick.length
  const perBeat = steps / bar
  const shared = Math.max(0, used.length - MAX_ROWS)
  const rowOf = (v: DrumVoice) => Math.max(0, used.indexOf(v) - shared)
  let at = 0
  return lengths.map((beats, i) => {
    const first = at
    at += beats
    return Array.from({ length: Math.round(beats * perBeat) }, (_, k) => {
      const start = first + k / perBeat
      const step = Math.round((start % bar) * perBeat) % steps
      const top = new Map<number, { voice: DrumVoice; hit: Hit; row: number }>()
      for (const voice of used) {
        const hit = rows[voice][step]
        if (hit === '.') continue
        const row = rowOf(voice)
        const held = top.get(row)
        if (!held || LEVEL[hit] > LEVEL[held.hit]) top.set(row, { voice, hit, row })
      }
      return { key: `${i}-${k}`, start, bricks: [...top.values()] }
    })
  })
}

// Stopped: the options and the voices the pattern uses. Playing: the whole progression, one column per step,
// bricks stacked by instrument. They stay until the progression wraps, then the strip clears.
export function DrumsSummary({ rows, lengths, bar = barBeats(), position, playing, kitName, options }: Props) {
  const root = useRef<HTMLOListElement>(null)
  const used = useMemo(() => DRUM_VOICES.filter((v) => rows[v].some((h) => h !== '.')), [rows])
  const cells = useMemo(() => buildCells(rows, lengths, used, bar), [rows, lengths, used, bar])

  useLiveHighlight(root, playing ? position : undefined, 'on', since)

  if (!playing) {
    return (
      <OptionsLine items={options}>
        <span className="cs-bricks" aria-label={`${kitName} instruments`}>
          {used.map((v) => (
            <Brick key={v} voice={v} hit="x" />
          ))}
        </span>
      </OptionsLine>
    )
  }
  const rowCount = Math.max(1, Math.min(MAX_ROWS, used.length))
  return (
    <ol
      ref={root}
      className="cs-chords"
      aria-hidden
      style={
        { gridTemplateColumns: chordColumns(lengths, lengths.length, bar), '--rows': rowCount } as React.CSSProperties
      }
    >
      {cells.map((chord, i) => (
        <li
          key={i}
          className="cs-drums-chord"
          style={{ gridTemplateColumns: `repeat(${chord.length}, minmax(0, 1fr))` }}
        >
          {chord.map((cell) => (
            <span key={cell.key} className="cs-step-col" data-start={cell.start}>
              {cell.bricks.map((b) => (
                <span
                  key={b.voice}
                  className={clsx('cs-brick', `voice-${b.voice}`, HIT_LOOK[b.hit].className)}
                  style={{ gridRow: b.row + 1 }}
                />
              ))}
            </span>
          ))}
        </li>
      ))}
    </ol>
  )
}
