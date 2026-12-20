import { Button, SegmentedControl, Stack, TextInput, Tooltip } from '@mantine/core'
import { IconInfoCircle } from '@tabler/icons-react'
import { memo, useCallback, useMemo, useRef, useState, type CSSProperties } from 'react'
import { toneOfDegree } from '../display/tones'
import { usePrefs } from '../hooks/usePrefs'
import { useLiveHighlight } from '../hooks/useLiveHighlight'
import { useRovingGrid } from '../hooks/useRovingGrid'
import type { Cell } from '../hooks/rovingGrid'
import type { Position } from '../types'
import { MELODY_SOUNDS, playMelody, trackBus } from '../audio'
import type { MelodyTrack } from '../hooks/usePlayback'
import type { Chord } from '../theory/chords'
import { rollRange, STEPS_PER_BEAT, toggleNote } from '../theory/melody'
import { mod, type SpelledNote } from '../theory/notes'
import { startsOf } from '../theory/timeline'
import { pitchName, rollNotes, type RollNote } from './rollTones'
import { MoreMenu } from './MoreMenu'
import { ModuleShell } from './ModuleShell'
import { TrackSummary } from './compact/TrackSummary'
import { trackLabel } from '../song/names'
import { barsLabel } from './song/format'
import { trackKey } from './moduleLayout'
import { OptionSelect } from './OptionSelect'
import { namedOptions } from './selectData'
import { useScene } from './sceneContext'
import { clsx } from '../util/clsx'

const BLACK = new Set([1, 3, 6, 8, 10])
const LIMIT = 24
const TOP = 127
const PAGE_ROWS = 12
const NOTE_LENGTHS: [number, string][] = [
  [1, '1/16'],
  [2, '1/8'],
  [3, '3/16'],
  [4, '1/4'],
  [8, '1/2'],
  [16, '1 bar'],
]

const shift = (semitones: number) => {
  if (semitones === 0) return '0'
  const octaves = Math.trunc(semitones / 12)
  const rest = semitones % 12
  const sign = semitones > 0 ? '+' : '−'
  const parts = [octaves && `${Math.abs(octaves)} oct`, rest && `${Math.abs(rest)} st`].filter(Boolean)
  return `${sign}${parts.join(' ')}`
}

interface Sounding {
  step: number
  length: number
  midi: number
}

// The grid itself never changes while a note plays, so it is memoised apart from the notes.
const RollCells = memo(function RollCells({
  hi,
  lo,
  steps,
  scale,
  notes,
  activeRow,
  activeCol,
  onCell,
}: {
  hi: number
  lo: number
  steps: number
  scale: SpelledNote[]
  notes: Sounding[]
  activeRow: number
  activeCol: number
  onCell: (step: number, midi: number) => void
}) {
  const rows = Array.from({ length: hi - lo + 1 }, (_, k) => hi - k)
  const pcs = new Set(scale.map((t) => t.pc))
  const tonic = scale[0]?.pc
  const covered = new Set<string>()
  for (const { step, length, midi } of notes) for (let k = step; k < step + length; k++) covered.add(`${midi}:${k}`)
  return (
    <>
      {rows.map((midi, r) => (
        <div key={midi} role="row" style={{ display: 'contents' }}>
          <div
            role="rowheader"
            className={clsx(
              'roll-key',
              BLACK.has(mod(midi, 12)) && 'black',
              mod(midi, 12) === 0 && 'c',
              mod(midi, 12) === tonic && 'tonic',
            )}
            style={{ gridRow: r + 2, gridColumn: 1 }}
          >
            {mod(midi, 12) === 0 || pcs.has(mod(midi, 12)) ? pitchName(midi, scale) : ''}
          </div>
          {Array.from({ length: steps }, (_, step) => (
            <div
              key={step}
              role="gridcell"
              aria-label={`${pitchName(midi, scale)}, step ${step + 1}`}
              aria-selected={covered.has(`${midi}:${step}`)}
              data-row={TOP - midi}
              data-col={step}
              tabIndex={TOP - midi === activeRow && step === activeCol ? 0 : -1}
              className={clsx('roll-cell', pcs.has(mod(midi, 12)) && 'in-scale', mod(midi, 12) === tonic && 'tonic')}
              style={{ gridRow: r + 2, gridColumn: step + 2 }}
              onClick={() => onCell(step, midi)}
            />
          ))}
        </div>
      ))}
    </>
  )
})

// Every line of the grid, in one layer under the cells' notes: a row line per pitch, a line per step, a stronger one per
// beat and per bar, and a heavier one where a chord starts. The notes sit above it, so none of them covers a line.
const RollLines = memo(function RollLines({
  steps,
  rows,
  starts,
  bar,
}: {
  steps: number
  rows: number
  starts: number[]
  bar: number
}) {
  return (
    <div
      className="roll-lines"
      aria-hidden
      style={
        {
          gridRow: `2 / span ${rows}`,
          gridColumn: `2 / span ${steps}`,
          '--roll-steps': steps,
          '--roll-beat': STEPS_PER_BEAT,
          '--roll-bar': STEPS_PER_BEAT * bar,
        } as CSSProperties
      }
    >
      {starts.map((start) => (
        <i key={start} className="roll-chord-line" style={{ gridColumn: start + 1 }} />
      ))}
    </div>
  )
})

interface RollProps {
  position?: Position
  noteLength: number
  track: MelodyTrack
  chords: Chord[]
  lengths: number[]
  // The length of a bar in beats.
  bar: number
  total: number
  scale: SpelledNote[]
  playing: number | null
  heard: RollNote[]
  onChange: (track: MelodyTrack) => void
}

function PianoRoll({
  position,
  noteLength,
  track,
  chords,
  lengths,
  bar,
  total,
  scale,
  playing,
  heard,
  onChange,
}: RollProps) {
  const live = useRef<HTMLDivElement | null>(null)
  useLiveHighlight(live, position, 'playing')
  const steps = total * STEPS_PER_BEAT
  const sounding = useMemo(
    () => track.notes.map((n) => ({ ...n, midi: n.midi + track.transpose })),
    [track.notes, track.transpose],
  )
  const [lo, hi] = rollRange(sounding)
  const rows = Array.from({ length: hi - lo + 1 }, (_, k) => hi - k)
  const starts = useMemo(() => startsOf(lengths).map((beats) => beats * STEPS_PER_BEAT), [lengths])
  const toggle = useCallback(
    (step: number, midi: number) => {
      const notes = toggleNote(track.notes, step, midi - track.transpose, noteLength)
      if (notes.length > track.notes.length) playMelody(midi, 0.4, 0, track.sound, 1, trackBus(track.id))
      onChange({ ...track, notes })
    },
    [track, noteLength, onChange],
  )
  const remove = ({ row, col }: Cell) => {
    const midi = TOP - row - track.transpose
    const notes = track.notes.filter((n) => !(n.midi === midi && col >= n.step && col < n.step + n.length))
    if (notes.length !== track.notes.length) onChange({ ...track, notes })
  }
  const roving = useRovingGrid({
    bounds: { rowMin: TOP - hi, rowMax: TOP - lo, colMin: 0, colMax: steps - 1 },
    initial: { row: TOP - 60, col: 0 },
    pageRows: PAGE_ROWS,
    onActivate: ({ row, col }) => toggle(col, TOP - row),
    onRemove: remove,
  })
  return (
    <div className="neck-scroll roll-scroll">
      <div
        ref={live}
        className="roll"
        role="grid"
        aria-label={`${track.name || 'Melody'} piano roll`}
        style={{
          gridTemplateColumns: `44px repeat(${steps}, minmax(var(--roll-col), 1fr))`,
          gridTemplateRows: `20px repeat(${rows.length}, var(--roll-row))`,
        }}
        {...roving.gridProps}
      >
        <div role="row" style={{ display: 'contents' }}>
          {chords.map((c, i) => (
            <div
              key={`h${i}`}
              role="columnheader"
              data-tone={toneOfDegree(c.degree)}
              className={clsx('roll-chord', playing === i && 'playing')}
              style={{ gridRow: 1, gridColumn: `${starts[i] + 2} / span ${lengths[i] * STEPS_PER_BEAT}` }}
            >
              {c.symbol}
            </div>
          ))}
        </div>
        <RollLines steps={steps} rows={rows.length} starts={starts} bar={bar} />
        <RollCells
          hi={hi}
          lo={lo}
          steps={steps}
          scale={scale}
          notes={sounding}
          activeRow={roving.active.row}
          activeCol={roving.active.col}
          onCell={toggle}
        />
        {sounding.map((n, k) =>
          n.midi < lo || n.midi > hi ? null : (
            <button
              key={k}
              type="button"
              className="roll-note"
              data-tone={heard[k]?.tone}
              data-start={n.step / STEPS_PER_BEAT}
              data-end={(n.step + n.length) / STEPS_PER_BEAT}
              title={heard[k]?.title ?? pitchName(n.midi, scale)}
              tabIndex={-1}
              aria-hidden="true"
              onMouseDown={(e) => e.preventDefault()}
              style={{ gridRow: hi - n.midi + 2, gridColumn: `${n.step + 2} / span ${n.length}` }}
              onClick={() => toggle(n.step, n.midi)}
            />
          ),
        )}
      </div>
    </div>
  )
}

interface Props {
  track: MelodyTrack
  onChange: (track: MelodyTrack) => void
}

// One melody track is one module: it is added, collapsed, opened and removed like the others.
export function TrackModule({ track, onChange }: Props) {
  const { chords, scale, chordLengths: lengths, derived, bar, mainPlaying: playing, position } = useScene()
  const total = derived.timeline.total
  const [noteLength, setNoteLength] = useState(2)
  const { noteColors } = usePrefs()
  const heard = useMemo(
    () =>
      rollNotes(
        track.notes.map((n) => ({ step: n.step, midi: n.midi + track.transpose })),
        chords,
        lengths,
        scale,
        noteColors,
      ),
    [track.notes, track.transpose, chords, lengths, scale, noteColors],
  )
  const title = trackLabel(track.name)
  return (
    <ModuleShell
      id={trackKey(track.id)}
      title={title}
      channel={{ bus: trackBus(track.id), label: title }}
      summary={
        <TrackSummary
          track={track}
          heard={heard}
          lengths={lengths}
          bar={bar}
          position={position}
          live={playing !== null}
          options={[
            { label: 'Sound', value: MELODY_SOUNDS[track.sound]?.name ?? track.sound },
            { label: 'Notes', value: track.notes.length },
            { label: 'Length', value: barsLabel(Math.ceil(total / bar)) },
          ]}
        />
      }
      aside={
        <div className="track-toolbar">
          <div className="track-control">
            <span className="track-control-label">Transpose</span>
            <Button.Group>
              {[
                [-12, '−oct', '−oct: down an octave'],
                [-1, '−', 'Down a semitone'],
              ].map(([d, label, hint]) => (
                <Button
                  key={label}
                  size="compact-xs"
                  variant="default"
                  aria-label={hint as string}
                  title={hint as string}
                  disabled={track.transpose + (d as number) < -LIMIT}
                  onClick={() => onChange({ ...track, transpose: track.transpose + (d as number) })}
                >
                  {label}
                </Button>
              ))}
              <Button
                size="compact-xs"
                variant="default"
                className="track-transpose-value"
                c="var(--text-body)"
                title="Back to the original pitch"
                onClick={() => onChange({ ...track, transpose: 0 })}
              >
                {shift(track.transpose)}
              </Button>
              {[
                [1, '+', 'Up a semitone'],
                [12, '+oct', '+oct: up an octave'],
              ].map(([d, label, hint]) => (
                <Button
                  key={label}
                  size="compact-xs"
                  variant="default"
                  aria-label={hint as string}
                  title={hint as string}
                  disabled={track.transpose + (d as number) > LIMIT}
                  onClick={() => onChange({ ...track, transpose: track.transpose + (d as number) })}
                >
                  {label}
                </Button>
              ))}
            </Button.Group>
          </div>
          <div className="track-control">
            <span className="track-control-label">New notes</span>
            <SegmentedControl
              size="xs"
              radius="sm"
              value={String(noteLength)}
              onChange={(v) => setNoteLength(Number(v))}
              data={NOTE_LENGTHS.map(([value, label]) => ({ value: String(value), label }))}
            />
            <Tooltip
              multiline
              w={240}
              withArrow
              label="Click an empty cell to add a note of this length. Click a note to give it this length, click it again to remove it. With the keyboard, Tab to the grid, move with the arrow keys, press Enter to add or change a note and Delete to remove it."
            >
              <span className="info-icon">
                <IconInfoCircle size={14} />
              </span>
            </Tooltip>
          </div>
          <MoreMenu width={260}>
            <TextInput
              label="Track name"
              size="xs"
              value={track.name}
              onChange={(e) => onChange({ ...track, name: e.currentTarget.value })}
            />
            <OptionSelect
              label="Track sound"
              size="xs"
              inMenu
              data={namedOptions(MELODY_SOUNDS)}
              value={track.sound}
              onChange={(v) => onChange({ ...track, sound: v })}
            />
          </MoreMenu>
        </div>
      }
    >
      <Stack gap="sm">
        <PianoRoll
          position={position}
          noteLength={noteLength}
          track={track}
          chords={chords}
          lengths={lengths}
          bar={bar}
          total={total}
          scale={scale}
          playing={playing}
          heard={heard}
          onChange={onChange}
        />
      </Stack>
    </ModuleShell>
  )
}
