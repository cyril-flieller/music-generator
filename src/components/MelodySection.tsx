import {
  ActionIcon,
  Button,
  Group,
  Paper,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core'
import { IconInfoCircle, IconTrash } from '@tabler/icons-react'
import { Fragment, memo, useCallback, useEffect, useRef, useState } from 'react'
import { useLiveHighlight } from '../hooks/useLiveHighlight'
import type { Position } from '../hooks/usePlayhead'
import { MELODY_SOUNDS, playMelody, trackBus } from '../audio'
import type { MelodyTrack } from '../hooks/usePlayback'
import type { Chord } from '../theory/chords'
import { rollRange, STEPS_PER_BEAT, toggleNote } from '../theory/melody'
import { mod, noteName, type SpelledNote } from '../theory/notes'
import { Section } from './Section'

const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']
const BLACK = new Set([1, 3, 6, 8, 10])
const LIMIT = 24
const NOTE_LENGTHS: [number, string][] = [
  [1, '1/16'],
  [2, '1/8'],
  [3, '3/16'],
  [4, '1/4'],
  [8, '1/2'],
  [16, '1 bar'],
]

const pitchName = (midi: number, scale: SpelledNote[]) => {
  const tone = scale.find((t) => t.pc === mod(midi, 12))
  return `${tone ? noteName(tone) : NAMES[mod(midi, 12)]}${Math.floor(midi / 12) - 1}`
}

const shift = (semitones: number) => {
  if (semitones === 0) return '0'
  const octaves = Math.trunc(semitones / 12)
  const rest = semitones % 12
  const sign = semitones > 0 ? '+' : '−'
  const parts = [octaves && `${Math.abs(octaves)} oct`, rest && `${Math.abs(rest)} st`].filter(Boolean)
  return `${sign}${parts.join(' ')}`
}

// The grid itself never changes while a note plays, so it is memoised apart from the notes.
const RollCells = memo(function RollCells({
  rows: key,
  steps,
  scale,
  starts: startsKey,
  onCell,
}: {
  rows: string
  steps: number
  scale: string
  starts: string
  onCell: (step: number, midi: number) => void
}) {
  const [hi, lo] = key.split(':').map(Number)
  const rows = Array.from({ length: hi - lo + 1 }, (_, k) => hi - k)
  const names = new Map(
    scale
      .split(',')
      .filter(Boolean)
      .map((e) => e.split('=') as [string, string])
      .map(([pc, name]) => [Number(pc), name]),
  )
  const pcs = new Set(names.keys())
  const starts = startsKey.split(',').map(Number)
  return (
    <>
      {rows.map((midi, r) => (
        <Fragment key={midi}>
          <div
            className={`roll-key ${BLACK.has(mod(midi, 12)) ? 'black' : ''} ${mod(midi, 12) === 0 ? 'c' : ''}`}
            style={{ gridRow: r + 2, gridColumn: 1 }}
          >
            {mod(midi, 12) === 0 || pcs.has(mod(midi, 12))
              ? (names.get(mod(midi, 12)) ?? NAMES[mod(midi, 12)]) + (Math.floor(midi / 12) - 1)
              : ''}
          </div>
          {Array.from({ length: steps }, (_, step) => (
            <div
              key={step}
              className={[
                'roll-cell',
                pcs.has(mod(midi, 12)) ? 'in-scale' : '',
                step % STEPS_PER_BEAT === 0 ? 'beat' : '',
                step % (STEPS_PER_BEAT * 4) === 0 ? 'bar' : '',
                starts.includes(step) ? 'chord-start' : '',
              ].join(' ')}
              style={{ gridRow: r + 2, gridColumn: step + 2 }}
              onClick={() => onCell(step, midi)}
            />
          ))}
        </Fragment>
      ))}
    </>
  )
})

interface RollProps {
  position?: Position
  noteLength: number
  track: MelodyTrack
  chords: Chord[]
  lengths: number[]
  scale: SpelledNote[]
  playing: number | null
  onChange: (track: MelodyTrack) => void
}

function PianoRoll({ position, noteLength, track, chords, lengths, scale, playing, onChange }: RollProps) {
  const live = useRef<HTMLDivElement | null>(null)
  useLiveHighlight(live, position, 'on')
  const steps = lengths.reduce((a, b) => a + b, 0) * STEPS_PER_BEAT
  const sounding = track.notes.map((n) => ({ ...n, midi: n.midi + track.transpose }))
  const [lo, hi] = rollRange(sounding)
  const rows = Array.from({ length: hi - lo + 1 }, (_, k) => hi - k)
  const starts = lengths.map((_, i) => lengths.slice(0, i).reduce((a, b) => a + b, 0) * STEPS_PER_BEAT)
  const toggleRef = useRef<(step: number, midi: number) => void>(() => {})
  const onCell = useCallback((step: number, midi: number) => toggleRef.current(step, midi), [])
  const rowsKey = `${hi}:${lo}`
  const scaleKey = scale.map((t) => `${t.pc}=${noteName(t)}`).join(',')
  const startsKey = starts.join(',')
  const toggle = (step: number, midi: number) => {
    const notes = toggleNote(track.notes, step, midi - track.transpose, noteLength)
    if (notes.length > track.notes.length) playMelody(midi, 0.4, 0, track.sound, 1, trackBus(track.id))
    onChange({ ...track, notes })
  }
  useEffect(() => {
    toggleRef.current = toggle
  })
  return (
    <div className="neck-scroll">
      <div
        ref={live}
        className="roll"
        style={{
          gridTemplateColumns: `44px repeat(${steps}, minmax(12px, 1fr))`,
          gridTemplateRows: `20px repeat(${rows.length}, 13px)`,
        }}
      >
        {chords.map((c, i) => (
          <div
            key={`h${i}`}
            className={`roll-chord ${playing === i ? 'playing' : ''}`}
            style={{ gridRow: 1, gridColumn: `${starts[i] + 2} / span ${lengths[i] * STEPS_PER_BEAT}` }}
          >
            {c.symbol}
          </div>
        ))}
        <RollCells rows={rowsKey} steps={steps} scale={scaleKey} starts={startsKey} onCell={onCell} />
        {sounding
          .filter((n) => n.midi >= lo && n.midi <= hi)
          .map((n, k) => (
            <button
              key={k}
              type="button"
              className="roll-note"
              data-start={n.step / STEPS_PER_BEAT}
              data-end={(n.step + n.length) / STEPS_PER_BEAT}
              title={pitchName(n.midi, scale)}
              style={{ gridRow: hi - n.midi + 2, gridColumn: `${n.step + 2} / span ${n.length}` }}
              onClick={() => toggle(n.step, n.midi)}
            />
          ))}
      </div>
    </div>
  )
}

interface Props {
  position?: Position
  tracks: MelodyTrack[]
  chords: Chord[]
  lengths: number[]
  scale: SpelledNote[]
  playing: number | null
  onChange: (track: MelodyTrack) => void
  onRemove: (id: number) => void
}

export function MelodySection({ position, tracks, chords, lengths, scale, playing, onChange, onRemove }: Props) {
  const [noteLengths, setNoteLengths] = useState<Record<number, number>>({})
  return (
    <Section title="Tracks">
      {tracks.length === 0 ? (
        <Text fz="sm" c="dimmed">
          Generate melody in Improvise adds a piano roll track here. Click the grid to add or remove notes.
        </Text>
      ) : (
        <Stack gap="md">
          {tracks.map((track) => (
            <Paper key={track.id} withBorder radius="md" p="sm">
              <Stack gap="sm">
                <Group justify="space-between" wrap="wrap" gap="sm">
                  <Group gap="sm" wrap="wrap">
                    <TextInput
                      size="xs"
                      w={140}
                      aria-label="Track name"
                      value={track.name}
                      onChange={(e) => onChange({ ...track, name: e.currentTarget.value })}
                    />
                    <Select
                      w={150}
                      size="xs"
                      allowDeselect={false}
                      aria-label="Track sound"
                      data={Object.entries(MELODY_SOUNDS).map(([value, i]) => ({ value, label: i.name }))}
                      value={track.sound}
                      onChange={(v) => v && onChange({ ...track, sound: v })}
                    />
                  </Group>
                  <Group gap="md" wrap="nowrap">
                    <Switch
                      size="sm"
                      color="violet"
                      label="Play with chords"
                      checked={track.on}
                      onChange={(e) => onChange({ ...track, on: e.currentTarget.checked })}
                    />
                    <Tooltip label="Delete track" openDelay={300}>
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        aria-label="Delete track"
                        onClick={() => onRemove(track.id)}
                      >
                        <IconTrash size={16} />
                      </ActionIcon>
                    </Tooltip>
                  </Group>
                </Group>
                <div className="track-toolbar">
                  <div className="track-control">
                    <span className="track-control-label">Transpose</span>
                    <Button.Group>
                      {[
                        [-12, '−oct', 'Down an octave'],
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
                        title="Back to the original pitch"
                        onClick={() => onChange({ ...track, transpose: 0 })}
                      >
                        {shift(track.transpose)}
                      </Button>
                      {[
                        [1, '+', 'Up a semitone'],
                        [12, '+oct', 'Up an octave'],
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
                      value={String(noteLengths[track.id] ?? 2)}
                      onChange={(v) => setNoteLengths((l) => ({ ...l, [track.id]: Number(v) }))}
                      data={NOTE_LENGTHS.map(([value, label]) => ({ value: String(value), label }))}
                    />
                    <Tooltip
                      multiline
                      w={240}
                      withArrow
                      label="Click an empty cell to add a note of this length. Click a note to give it this length, click it again to remove it."
                    >
                      <span className="info-icon">
                        <IconInfoCircle size={14} />
                      </span>
                    </Tooltip>
                  </div>
                </div>
                <PianoRoll
                  position={position}
                  noteLength={noteLengths[track.id] ?? 2}
                  track={track}
                  chords={chords}
                  lengths={lengths}
                  scale={scale}
                  playing={playing}
                  onChange={onChange}
                />
              </Stack>
            </Paper>
          ))}
        </Stack>
      )}
    </Section>
  )
}
