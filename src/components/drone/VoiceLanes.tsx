import { Switch } from '@mantine/core'
import { Fragment, useMemo, type CSSProperties } from 'react'
import { toneOfNote, type NoteColors } from '../../display/tones'
import type { Chord } from '../../theory/chords'
import { nameOfNote } from '../../theory/noteNames'
import type { SpelledNote } from '../../theory/notes'
import { barBeats } from '../../theory/time'
import { ChordChip } from '../ChordChip'
import { chordColumns } from '../compact/columns'
import { buildLanes, type LaneHold } from './lanes'
import { formatBars } from './scales'

interface Props {
  voicings: number[][]
  chords: Chord[]
  scale: SpelledNote[]
  // Chord lengths in beats.
  lengths: number[]
  // The length of a bar in beats.
  bar?: number
  noteColors: NoteColors
  voices: boolean[]
  // The chord under the playhead.
  playing: number | null
  onToggle: (voice: number) => void
}

const octaveOf = (midi: number) => Math.floor(midi / 12) - 1

function lengthText(hold: LaneHold, count: number, bar: number) {
  if (count > 1 && hold.from === 0 && hold.to === count - 1) return 'held'
  const bars = hold.beats / bar
  return bars >= 2 ? formatBars(bars) : ''
}

// One row per voice, voice 1 (the highest) on top, on the columns of the chords. A note held through several chords is one
// block. Its color is the role of the note over the chord under it, so it can change at a chord boundary.
export function VoiceLanes({
  voicings,
  chords,
  scale,
  lengths,
  bar = barBeats(),
  noteColors,
  voices,
  playing,
  onToggle,
}: Props) {
  const lanes = useMemo(
    () =>
      buildLanes(voicings, lengths, (midi, i) => toneOfNote({ midi, chord: chords[i], scale, noteColors }).tone, bar),
    [voicings, lengths, chords, scale, noteColors, bar],
  )
  const columns = chordColumns(lengths, chords.length, bar)
  const rows = lanes.length + 1
  return (
    <div
      className="drone-lanes"
      role="group"
      aria-label="Voice notes"
      style={{ '--cols': columns, '--rows': rows } as CSSProperties}
    >
      <span className="drone-lanes-corner" />
      <ol className="drone-lane-head" aria-label="Chords">
        {chords.map((chord, i) => (
          <ChordChip key={i} as="li" chord={chord} active={playing === i} className="drone-lane-chord" />
        ))}
      </ol>
      {lanes.map((holds, voice) => (
        <Fragment key={voice}>
          <Switch
            size="sm"
            className="drone-voice"
            style={{ gridRow: voice + 2 }}
            data-off={!voices[voice] || undefined}
            checked={voices[voice] ?? false}
            onChange={() => onToggle(voice)}
            aria-label={`Voice ${voice + 1}`}
            label={
              <>
                <span className="drone-voice-word">Voice </span>
                {voice + 1}
              </>
            }
          />
          <ol
            className="drone-lane"
            aria-label={`Voice ${voice + 1} notes`}
            style={{ gridRow: voice + 2 }}
            data-off={!voices[voice] || undefined}
          >
            {holds.map((hold) => {
              const name = `${nameOfNote(hold.midi, chords[hold.from], scale)}${octaveOf(hold.midi)}`
              const length = lengthText(hold, chords.length, bar)
              return (
                <li
                  key={hold.from}
                  className="drone-hold"
                  style={{ gridColumn: `${hold.from + 1} / ${hold.to + 2}` }}
                  aria-label={length ? `${name}, ${length}` : name}
                >
                  {hold.spans.map((span, k) => (
                    <span
                      key={span.from}
                      className="drone-tint"
                      data-tone={span.tone}
                      data-active={(playing !== null && span.from <= playing && playing <= span.to) || undefined}
                      style={{ gridColumn: `${span.from - hold.from + 1} / ${span.to - hold.from + 2}` }}
                      aria-hidden
                    >
                      {k === 0 && (
                        <>
                          <span className="drone-hold-name">{name}</span>
                          {length && <span className="drone-hold-length">{length}</span>}
                        </>
                      )}
                    </span>
                  ))}
                </li>
              )
            })}
          </ol>
        </Fragment>
      ))}
    </div>
  )
}
