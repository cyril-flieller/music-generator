import { useMemo, useRef, type CSSProperties } from 'react'
import { toneOfNote } from '../../display/tones'
import { useLiveHighlight } from '../../hooks/useLiveHighlight'
import { usePrefs } from '../../hooks/usePrefs'
import { nameOfNote } from '../../theory/noteNames'
import { puckAt } from '../../theory/drone/path'
import type { SceneDrone } from '../../song/types'
import { chordColumns } from '../compact/columns'
import { OptionsLine } from '../compact/OptionsLine'
import { buildLanes } from './lanes'
import { useScene } from '../sceneContext'
import { STILL, modAt, routeCount } from './motion'
import { modSpan } from './canvas'

const SAMPLES = 64

// The path at rest, small: the same curve as the pad, one unit square wide.
function MiniPath({ drone }: { drone: SceneDrone }) {
  const { path, puck } = drone
  const points =
    path.mode === 'still'
      ? []
      : Array.from({ length: SAMPLES + 1 }, (_, i) => puckAt(path, puck, (path.bars * i) / SAMPLES))
  return (
    <svg className="drone-mini" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
      {points.length > 1 && (
        <polyline className="drone-mini-path" points={points.map(([x, y]) => `${x},${y}`).join(' ')} />
      )}
      <circle className="drone-mini-puck" cx={puck[0]} cy={puck[1]} r={0.07} />
    </svg>
  )
}

// The first modulator at rest, over two of its cycles: the curve of the Motion zone, small.
function MiniMod({ drone }: { drone: SceneDrone }) {
  const span = modSpan(drone, 0, STILL.bpm)
  const points = Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const x = i / SAMPLES
    return `${x},${0.5 - modAt(drone, 0, STILL, x * span) * 0.42}`
  })
  return (
    <svg className="drone-mini" viewBox="0 0 1 1" preserveAspectRatio="none" role="img" aria-label="Wave 1 curve">
      <polyline className="drone-mini-mod" points={points.join(' ')} />
    </svg>
  )
}

interface Props {
  drone: SceneDrone
  voicings: number[][]
}

// Playing: one thin row per voice that sounds, on the chords' columns. A held note is one block in the soft tint of its
// tone, and the note under the playhead takes the full fill.
function DroneStrip({ drone, voicings }: Props) {
  const { chords, scale, chordLengths, position } = useScene()
  const { noteColors } = usePrefs()
  const root = useRef<HTMLDivElement>(null)
  const lanes = useMemo(
    () =>
      buildLanes(voicings, chordLengths, (midi, i) => toneOfNote({ midi, chord: chords[i], scale, noteColors }).tone),
    [voicings, chordLengths, chords, scale, noteColors],
  )
  const starts = useMemo(() => {
    const at = [0]
    for (const beats of chordLengths) at.push(at.at(-1)! + beats)
    return at
  }, [chordLengths])
  const rows = lanes.flatMap((holds, voice) => (drone.notes.voices[voice] ? [holds] : []))
  useLiveHighlight(root, position, 'on')
  return (
    <div
      ref={root}
      className="cs-drone"
      aria-hidden
      style={{ gridTemplateColumns: chordColumns(chordLengths, chords.length), '--rows': rows.length } as CSSProperties}
    >
      {rows.flatMap((holds, row) =>
        holds.flatMap((hold) =>
          hold.spans.map((span) => (
            <span
              key={`${row}-${span.from}`}
              className="cs-drone-note"
              data-tone={span.tone}
              data-start={starts[span.from]}
              data-end={starts[span.to + 1]}
              style={{ gridRow: row + 1, gridColumn: `${span.from + 1} / ${span.to + 2}` }}
            />
          )),
        ),
      )}
    </div>
  )
}

// Stopped, the collapsed module is one line: the preset, the notes held under the current chord, the path. Playing, it is
// the held notes on the chords' columns, like the other modules.
export function DroneSummary({ drone, voicings }: Props) {
  const { chords, scale, active, playing } = useScene()
  const { noteColors } = usePrefs()
  if (playing !== null) return <DroneStrip drone={drone} voicings={voicings} />
  const at = Math.min(active ?? 0, voicings.length - 1)
  const chord = chords[at]
  const held = (voicings[at] ?? []).flatMap((midi, voice) =>
    drone.notes.voices[voice] && chord
      ? [{ voice, name: nameOfNote(midi, chord, scale), tone: toneOfNote({ midi, chord, scale, noteColors }).tone }]
      : [],
  )
  return (
    <OptionsLine
      items={[
        { label: 'Preset', value: drone.preset },
        { label: 'Routes', value: routeCount(drone.routes) },
      ]}
    >
      <span className="drone-held" aria-label={chord ? `Held under ${chord.symbol}` : 'Held notes'}>
        {held.map((n) => (
          <span key={n.voice} className="drone-held-note" data-tone={n.tone} title={`Voice ${n.voice + 1}`}>
            {n.name}
          </span>
        ))}
      </span>
      <MiniPath drone={drone} />
      <MiniMod drone={drone} />
    </OptionsLine>
  )
}
