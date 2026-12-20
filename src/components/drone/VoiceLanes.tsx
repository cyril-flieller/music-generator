import { Switch } from '@mantine/core'
import { Fragment, useMemo, type CSSProperties } from 'react'
import { toneOfNote, type NoteColors } from '../../display/tones'
import type { Chord } from '../../theory/chords'
import { nameOfNote } from '../../theory/noteNames'
import type { SpelledNote } from '../../theory/notes'
import { barBeats } from '../../theory/time'
import { ChordChip } from '../ChordChip'
import { rowsOf } from '../compact/columns'
import { buildLanes, holdsIn, type LaneHold } from './lanes'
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
  const rows = rowsOf(lengths, chords.length, bar)
  const per = lanes.length + 1
  return (
    <div
      className="drone-lanes"
      role="group"
      aria-label="Voice notes"
      style={{ '--rows': rows.length * per } as CSSProperties}
    >
      <span className="drone-lanes-corner" />
      {rows.map((row, g) => {
        const top = g * per
        const where = g === 0 ? '' : `, row ${g + 1}`
        return (
          <Fragment key={row.from}>
            <ol
              className="drone-lane-head"
              aria-label={`Chords${where}`}
              style={{ gridRow: top + 1, marginTop: g === 0 ? undefined : 10, '--cols': row.columns } as CSSProperties}
            >
              {chords.slice(row.from, row.to).map((chord, k) => (
                <ChordChip
                  key={row.from + k}
                  as="li"
                  chord={chord}
                  active={playing === row.from + k}
                  className="drone-lane-chord"
                />
              ))}
            </ol>
            {lanes.map((holds, voice) => (
              <Fragment key={voice}>
                {g === 0 && (
                  <Switch
                    size="sm"
                    className="drone-voice"
                    style={{ gridRow: top + voice + 2 }}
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
                )}
                <ol
                  className="drone-lane"
                  aria-label={`Voice ${voice + 1} notes${where}`}
                  style={{ gridRow: top + voice + 2, '--cols': row.columns } as CSSProperties}
                  data-off={!voices[voice] || undefined}
                >
                  {holdsIn(holds, row.from, row.to - 1).map(({ hold, from, to, cont, spans }) => {
                    const name = `${nameOfNote(hold.midi, chords[hold.from], scale)}${octaveOf(hold.midi)}`
                    const length = cont ? '' : lengthText(hold, chords.length, bar)
                    return (
                      <li
                        key={from}
                        className="drone-hold"
                        style={{ gridColumn: `${from - row.from + 1} / ${to - row.from + 2}` }}
                        aria-label={length ? `${name}, ${length}` : name}
                      >
                        {spans.map((span, k) => (
                          <span
                            key={span.from}
                            className="drone-tint"
                            data-tone={span.tone}
                            data-active={(playing !== null && span.from <= playing && playing <= span.to) || undefined}
                            style={{ gridColumn: `${span.from - from + 1} / ${span.to - from + 2}` }}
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
          </Fragment>
        )
      })}
    </div>
  )
}
