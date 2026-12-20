import { useMemo, useRef, type CSSProperties } from 'react'
import { toneOfNote } from '../../display/tones'
import { since, useLiveHighlight } from '../../hooks/useLiveHighlight'
import { usePrefs } from '../../hooks/usePrefs'
import type { SceneDrone } from '../../song/types'
import { ChordRows } from '../compact/ChordRows'
import { CompactFrame } from '../compact/CompactFrame'
import { NotesStack } from '../compact/NotesStack'
import { chordNoteTags } from '../compact/noteTags'
import { OptionsLine } from '../compact/OptionsLine'
import { buildLanes, holdsIn } from './lanes'
import { useScene } from '../sceneContext'

const FOLLOW_NAMES: Record<SceneDrone['notes']['follow'], string> = { key: 'Key', shared: 'Shared', root: 'Root' }

// How the notes follow the chords, with the octave when it is moved.
const notesText = ({ follow, octave }: SceneDrone['notes']) =>
  octave === 0 ? FOLLOW_NAMES[follow] : `${FOLLOW_NAMES[follow]}, ${octave > 0 ? '+' : ''}${octave} oct`

interface Props {
  drone: SceneDrone
  voicings: number[][]
}

// Playing: one thin row per voice that sounds, on the chords' columns. A held note is one block in its tone that appears when
// the playhead reaches it and stays until the progression wraps, like the notes of the other strips.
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
  useLiveHighlight(root, position, 'on', since)
  return (
    <ChordRows
      ref={root}
      lengths={chordLengths}
      count={chords.length}
      bar={bar}
      rowClass="cs-drone"
      aria-hidden
      style={{ '--rows': rows.length } as CSSProperties}
    >
      {(row) =>
        rows.flatMap((holds, r) =>
          holdsIn(holds, row.from, row.to - 1).flatMap(({ spans }) =>
            spans.map((span) => (
              <li
                key={`${r}-${span.from}`}
                className="cs-drone-note"
                data-tone={span.tone}
                data-start={starts[span.from]}
                data-end={starts[span.to + 1]}
                style={{ gridRow: r + 1, gridColumn: `${span.from - row.from + 1} / ${span.to - row.from + 2}` }}
              />
            )),
          ),
        )
      }
    </ChordRows>
  )
}

// Stopped: the preset and how the notes follow, then the held notes as tags. Playing: the held notes on the chords' columns, like the other modules.
export function DroneSummary({ drone, voicings }: Props) {
  const { chords, scale, playing } = useScene()
  const { noteColors } = usePrefs()
  const line = (
    <OptionsLine
      items={[
        { label: 'Preset', value: drone.preset },
        { label: 'Notes', value: notesText(drone.notes) },
      ]}
    />
  )
  const tags = chordNoteTags(
    voicings.map((chordVoicing) => chordVoicing.filter((_, voice) => drone.notes.voices[voice])),
    chords,
    scale,
    noteColors,
  )
  return (
    <CompactFrame playing={playing !== null} options={line} line={<NotesStack label="Held notes" tags={tags} />}>
      <DroneStrip drone={drone} voicings={voicings} />
    </CompactFrame>
  )
}
