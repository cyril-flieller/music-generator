import { useMemo, useRef, type CSSProperties } from 'react'
import { toneOfNote } from '../../display/tones'
import { useLiveHighlight } from '../../hooks/useLiveHighlight'
import { usePrefs } from '../../hooks/usePrefs'
import { nameOfNote } from '../../theory/noteNames'
import type { SceneDrone } from '../../song/types'
import { chordColumns } from '../compact/columns'
import { OptionsLine } from '../compact/OptionsLine'
import { buildLanes } from './lanes'
import { useScene } from '../sceneContext'

const FOLLOW_NAMES: Record<SceneDrone['notes']['follow'], string> = { key: 'Key', shared: 'Shared', root: 'Root' }

// How the notes follow the chords, with the octave when it is moved.
const notesText = ({ follow, octave }: SceneDrone['notes']) =>
  octave === 0 ? FOLLOW_NAMES[follow] : `${FOLLOW_NAMES[follow]}, ${octave > 0 ? '+' : ''}${octave} oct`

interface Props {
  drone: SceneDrone
  voicings: number[][]
}

// Playing: one thin row per voice that sounds, on the chords' columns. A held note is one block in the soft tint of its
// tone, and the note under the playhead takes the full fill.
function DroneStrip({ drone, voicings }: Props) {
  const { chords, scale, chordLengths, bar, position } = useScene()
  const { noteColors } = usePrefs()
  const root = useRef<HTMLDivElement>(null)
  const lanes = useMemo(
    () =>
      buildLanes(
        voicings,
        chordLengths,
        (midi, i) => toneOfNote({ midi, chord: chords[i], scale, noteColors }).tone,
        bar,
      ),
    [voicings, chordLengths, chords, scale, noteColors, bar],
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
      style={
        { gridTemplateColumns: chordColumns(chordLengths, chords.length, bar), '--rows': rows.length } as CSSProperties
      }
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

// Stopped, the collapsed module is one line: the preset, how the notes follow, the notes held under the current chord. Playing, it is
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
        { label: 'Notes', value: notesText(drone.notes) },
      ]}
    >
      <span className="drone-held" aria-label={chord ? `Held under ${chord.symbol}` : 'Held notes'}>
        {held.map((n) => (
          <span key={n.voice} className="drone-held-note" data-tone={n.tone} title={`Voice ${n.voice + 1}`}>
            {n.name}
          </span>
        ))}
      </span>
    </OptionsLine>
  )
}
