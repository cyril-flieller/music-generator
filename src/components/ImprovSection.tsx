import { Button, Group, SegmentedControl, Select, Stack, Text } from '@mantine/core'
import { useEffect, useState, type RefObject } from 'react'
import { IconPlayerPlayFilled, IconPlayerStopFilled } from '@tabler/icons-react'
import { MELODY_SOUNDS } from '../audio'
import type { ImprovLayer, ImprovNote } from '../hooks/usePlayback'
import { buildChord, roleOfPc, toneOfPc, type Chord } from '../theory/chords'
import { pcMarks } from '../theory/marks'
import {
  NECK_FRETS,
  STRING_SETS,
  inPosition,
  pentatonic,
  positionAnchors,
  positions,
  triadShapes,
} from '../theory/neck'
import { mod, noteName, type SpelledNote } from '../theory/notes'
import type { View } from './ChordCard'
import { Fretboard, type NeckMark } from './Fretboard'
import { Piano } from './Piano'
import { Section } from './Section'

type NeckMode = 'scale' | 'positions' | 'triads'

const STRING_SET_LABELS = ['E A D', 'A D G', 'D G B', 'G B E']
const KEYBOARD_RANGE: [number, number] = [48, 71]

interface Props {
  chords: Chord[]
  scale: SpelledNote[]
  view: View
  playing: number | null
  tuning: number[]
  active: boolean
  sounding: ImprovNote | null
  layerRef: RefObject<ImprovLayer | null>
  onToggle: (on: boolean) => void
}

export function ImprovSection({
  chords,
  scale,
  view,
  playing,
  tuning,
  active,
  sounding: note,
  layerRef,
  onToggle,
}: Props) {
  const [sound, setSound] = useState('lead')
  const sounding = active ? note : null

  const [selected, setSelected] = useState(0)
  const [penta, setPenta] = useState(false)
  const [chosenMode, setNeckMode] = useState<NeckMode>('scale')
  const [position, setPosition] = useState(0)
  const [stringSet, setStringSet] = useState(2)

  const neckMode: NeckMode = view === 'piano' && chosenMode === 'positions' ? 'scale' : chosenMode
  const index = Math.min(playing ?? selected, chords.length - 1)
  const chord = chords[index]
  const pentaTones = pentatonic(scale, buildChord(scale, 0))
  const tones = penta && pentaTones ? pentaTones : scale
  const pcs = new Set(tones.map((t) => t.pc))
  const allPositions = positions(pcs, positionAnchors(scale, buildChord(scale, 0)), tuning)
  const pos = allPositions[Math.min(position, allPositions.length - 1)]
  const triadOf = (i: number) => {
    const t = buildChord(scale, chords[Math.min(i, chords.length - 1)].degree, 'triad')
    const found = triadShapes(
      t.tones.map((x) => x.pc),
      STRING_SETS[stringSet],
      tuning,
    ).sort((a, b) => a.frets[0] - b.frets[0])
    return { triad: t, shapes: found }
  }
  const { triad, shapes } = triadOf(index)

  const noteMark = (string: number, fret: number, c: Chord | null): NeckMark | null => {
    const midi = tuning[string] + fret
    const role = c ? roleOfPc(c, midi) : undefined
    const tone = (c && toneOfPc(c, midi)) ?? tones.find((t) => t.pc === mod(midi, 12))
    if (role) return { string, fret, role, label: tone && noteName(tone) }
    if (tone) return { string, fret, role: 'scale', label: noteName(tone) }
    return null
  }

  const cells = tuning.flatMap((_, s) => Array.from({ length: NECK_FRETS + 1 }, (_, f) => [s, f]))
  let marks: NeckMark[] = []
  let lines: { points: { string: number; fret: number }[] }[] = []

  if (neckMode === 'scale') {
    marks = cells.flatMap(([s, f]) => noteMark(s, f, chord) ?? [])
  } else if (neckMode === 'positions') {
    marks = cells.flatMap(([s, f]) => {
      const m = noteMark(s, f, chord)
      return m ? [{ ...m, faded: !inPosition(pos, s, f) }] : []
    })
  } else {
    const byCell = new Map<string, NeckMark>()
    for (const [s, f] of cells) {
      const m = noteMark(s, f, null)
      if (m) byCell.set(`${s}:${f}`, { ...m, faded: true })
    }
    for (const shape of shapes) {
      shape.strings.forEach((s, k) => {
        const m = noteMark(s, shape.frets[k], triad)
        if (m) byCell.set(`${s}:${shape.frets[k]}`, m)
      })
    }
    marks = [...byCell.values()]
    lines = shapes.map((shape) => ({ points: shape.strings.map((s, k) => ({ string: s, fret: shape.frets[k] })) }))
  }

  const cellMidi = (cell: string) => {
    const [st, f] = cell.split(':').map(Number)
    return tuning[st] + f
  }

  const sequence = (i: number): ImprovNote[] => {
    const upDown = (events: ImprovNote[]) => [...events, ...events.slice(0, -1).reverse()]
    if (neckMode === 'positions') {
      return upDown([...pos.notes].map((cell) => ({ midi: cellMidi(cell), cell })).sort((a, b) => a.midi - b.midi))
    }
    if (neckMode === 'triads') {
      const { triad, shapes } = triadOf(i)
      if (view === 'piano') {
        let bass = KEYBOARD_RANGE[0]
        while (mod(bass, 12) !== triad.root.pc) bass++
        const [, third, fifth] = triad.intervals
        return [
          [0, third, fifth],
          [third, fifth, 12],
          [fifth, 12, 12 + third],
        ].flatMap((inv) => inv.map((iv) => ({ midi: bass + iv })))
      }
      return shapes.flatMap((shape) =>
        shape.strings.map((st, k) => ({ midi: tuning[st] + shape.frets[k], cell: `${st}:${shape.frets[k]}` })),
      )
    }
    let start = KEYBOARD_RANGE[0]
    while (mod(start, 12) !== tones[0].pc) start++
    const ascending = [...tones.map((t) => start + mod(t.pc - tones[0].pc, 12)), start + 12]
    return upDown(ascending.map((midi) => ({ midi })))
  }

  useEffect(() => {
    layerRef.current = { sound, sequence }
  })

  const isSounding = (string: number, fret: number) =>
    sounding !== null &&
    (sounding.cell ? sounding.cell === `${string}:${fret}` : sounding.midi === tuning[string] + fret)
  const neckMarks = marks.map((m) => (isSounding(m.string, m.fret) ? { ...m, faded: false, sounding: true } : m))
  const keyMarks = pcMarks(KEYBOARD_RANGE, tones, neckMode === 'triads' ? triad : chord)
  if (sounding) {
    const k = keyMarks.get(sounding.midi)
    if (k) keyMarks.set(sounding.midi, { ...k, sounding: true })
  }
  const playback =
    neckMode === 'triads'
      ? 'Play follows the chords: each chord plays its own triad.'
      : neckMode === 'positions'
        ? 'Play runs up and down the position, same notes over every chord.'
        : 'Play runs up and down the scale, same notes over every chord.'
  const playLabel = neckMode === 'positions' ? 'Play position' : neckMode === 'triads' ? 'Play triads' : 'Play scale'

  return (
    <Section
      title="Improvise"
      aside={
        <Stack gap="xs" align="flex-end">
          <Group gap="md" wrap="wrap" justify="flex-end">
            <SegmentedControl
              size="sm"
              radius="md"
              value={String(index)}
              onChange={(v) => setSelected(Number(v))}
              data={chords.map((c, i) => ({ value: String(i), label: c.symbol }))}
            />
            {!active ? (
              <Button
                size="xs"
                variant="gradient"
                gradient={{ from: 'teal.6', to: 'green.5', deg: 120 }}
                leftSection={<IconPlayerPlayFilled size={14} />}
                onClick={() => onToggle(true)}
              >
                {playLabel}
              </Button>
            ) : (
              <Button
                size="xs"
                color="red"
                leftSection={<IconPlayerStopFilled size={14} />}
                onClick={() => onToggle(false)}
              >
                Stop
              </Button>
            )}
            <Select
              w={140}
              size="xs"
              allowDeselect={false}
              aria-label="Melody sound"
              data={Object.entries(MELODY_SOUNDS).map(([value, i]) => ({ value, label: i.name }))}
              value={sound}
              onChange={(v) => v && setSound(v)}
            />
          </Group>
          <Group gap="md" wrap="wrap" justify="flex-end">
            <SegmentedControl
              size="xs"
              radius="md"
              value={penta && pentaTones ? 'penta' : 'full'}
              onChange={(v) => setPenta(v === 'penta')}
              data={[
                { value: 'full', label: 'Full scale' },
                { value: 'penta', label: 'Pentatonic', disabled: !pentaTones },
              ]}
            />
            <SegmentedControl
              size="xs"
              radius="md"
              value={neckMode}
              onChange={(v) => setNeckMode(v as NeckMode)}
              data={[
                { value: 'scale', label: 'Scale + chord' },
                { value: 'positions', label: 'Positions', disabled: view === 'piano' },
                { value: 'triads', label: 'Triads' },
              ]}
            />
            {view !== 'piano' && neckMode === 'positions' && (
              <SegmentedControl
                size="xs"
                radius="md"
                value={String(Math.min(position, allPositions.length - 1))}
                onChange={(v) => setPosition(Number(v))}
                data={allPositions.map((p, i) => ({ value: String(i), label: `${i + 1} (fret ${p.start})` }))}
              />
            )}
            {view !== 'piano' && neckMode === 'triads' && (
              <SegmentedControl
                size="xs"
                radius="md"
                value={String(stringSet)}
                onChange={(v) => setStringSet(Number(v))}
                data={STRING_SET_LABELS.map((label, i) => ({ value: String(i), label }))}
              />
            )}
          </Group>
        </Stack>
      }
    >
      <Stack gap="md">
        <Text fz="xs" c="dimmed">
          {neckMode === 'triads'
            ? view === 'piano'
              ? `${triad.symbol} triad: ${triad.tones.map(noteName).join(' ')}. Tinted keys: rest of the scale.`
              : `${triad.symbol} triad in every inversion on the ${STRING_SET_LABELS[stringSet]} strings. Faded dots: rest of the scale.`
            : `${tones.map(noteName).join(' ')}: outlined dots are scale notes, colored ones are ${chord.symbol} chord tones.`}
          <br />
          {playback}
        </Text>
        {view !== 'piano' && (
          <div className="neck-scroll">
            <Fretboard
              strings={6}
              frets={[0, NECK_FRETS]}
              marks={neckMarks}
              lines={lines}
              label={`${chord.symbol} on the neck`}
            />
          </div>
        )}
        {view !== 'guitar' && (
          <div className="improv-keyboard">
            <Piano marks={keyMarks} range={KEYBOARD_RANGE} label={`${chord.symbol} on piano`} />
          </div>
        )}
      </Stack>
    </Section>
  )
}
