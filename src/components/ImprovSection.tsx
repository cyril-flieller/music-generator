import { Button, Group, SegmentedControl, Select, Stack, Text, Tooltip } from '@mantine/core'
import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import {
  IconArrowsExchange,
  IconPlayerPlayFilled,
  IconPlayerStopFilled,
  IconRoute,
  IconTarget,
  IconTriangle,
  IconWaveSine,
} from '@tabler/icons-react'
import { MELODY_SOUNDS } from '../audio'
import { nextLineNote } from '../theory/improvLine'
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
import { getMode } from '../theory/scales'
import type { View } from './ChordCard'
import { Fretboard, type NeckMark } from './Fretboard'
import { Piano } from './Piano'
import { Section } from './Section'

type NeckMode = 'scale' | 'positions' | 'triads'

const STRING_SET_LABELS = ['E A D', 'A D G', 'D G B', 'G B E']
const KEYBOARD_RANGE: [number, number] = [48, 71]

function Info({ icon, hint, children }: { icon: ReactNode; hint: string; children: ReactNode }) {
  return (
    <div className="info-item">
      <Tooltip label={hint} openDelay={200} withArrow>
        <span className="info-icon">{icon}</span>
      </Tooltip>
      <Text fz="xs" c="dimmed" span>
        {children}
      </Text>
    </div>
  )
}

function Notes({ notes, chord }: { notes: SpelledNote[]; chord: Chord }) {
  return (
    <span className="info-notes">
      {notes.map((n, i) => {
        const role = roleOfPc(chord, n.pc)
        return (
          <span key={i}>
            {i > 0 && ' · '}
            <span
              className={role ? 'info-note tone' : 'info-note'}
              style={role ? { color: `var(--${role === 'R' ? 'R' : `T${role}`})` } : undefined}
            >
              {noteName(n)}
            </span>
          </span>
        )
      })}
    </span>
  )
}

interface Props {
  mode: string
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
  mode,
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
  const [follow, setFollow] = useState<'key' | 'chord'>('key')
  const [chosenMode, setNeckMode] = useState<NeckMode>('scale')
  const [position, setPosition] = useState(0)
  const [stringSet, setStringSet] = useState(2)

  const neckMode: NeckMode = view === 'piano' && chosenMode === 'positions' ? 'scale' : chosenMode
  const index = Math.min(playing ?? selected, chords.length - 1)
  const chord = chords[index]
  const pentaTones = pentatonic(scale, buildChord(scale, 0))
  const anchors = positionAnchors(scale, buildChord(scale, 0))
  const keyPositions = positions(new Set((penta && pentaTones ? pentaTones : scale).map((t) => t.pc)), anchors, tuning)
  const positionIndex = Math.min(position, keyPositions.length - 1)

  const scaleFor = (i: number): { tones: SpelledNote[]; name: string } => {
    if (follow === 'key') {
      const usePenta = penta && pentaTones
      return {
        tones: usePenta ? pentaTones : scale,
        name: `${noteName(scale[0])} ${usePenta ? `${buildChord(scale, 0).intervals[1] === 4 ? 'major' : 'minor'} pentatonic` : getMode(mode).name}`,
      }
    }
    const c = chords[Math.min(i, chords.length - 1)]
    const rotated = [...scale.slice(c.degree), ...scale.slice(0, c.degree)]
    const own = penta ? pentatonic(rotated, buildChord(scale, c.degree, 'triad')) : null
    const root = noteName(c.root)
    if (own)
      return { tones: own, name: `${root} ${own[2].pc === mod(c.root.pc + 4, 12) ? 'major' : 'minor'} pentatonic` }
    return { tones: rotated, name: penta ? `${root} mode (no pentatonic over ${c.symbol})` : `${root} mode of the key` }
  }

  const { tones, name: scaleName } = scaleFor(playing ?? selected)
  const positionFor = (i: number) => {
    const all = positions(new Set(scaleFor(i).tones.map((t) => t.pc)), anchors, tuning)
    return all[Math.min(positionIndex, all.length - 1)]
  }
  const pos = positionFor(playing ?? selected)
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

  const staticScale = follow === 'key' && neckMode !== 'triads'
  const tonic = buildChord(scale, 0, 'triad')
  const colorChord = staticScale ? tonic : chord
  const isTarget = (midi: number) => staticScale && roleOfPc(chord, midi) !== undefined

  const noteMark = (string: number, fret: number, c: Chord | null): NeckMark | null => {
    const midi = tuning[string] + fret
    const role = c ? roleOfPc(c, midi) : undefined
    const tone = (c && toneOfPc(c, midi)) ?? tones.find((t) => t.pc === mod(midi, 12))
    const target = isTarget(midi)
    if (role) return { string, fret, role, label: tone && noteName(tone), target }
    if (tone) return { string, fret, role: 'scale', label: noteName(tone), target }
    return null
  }

  const cells = tuning.flatMap((_, s) => Array.from({ length: NECK_FRETS + 1 }, (_, f) => [s, f]))
  let marks: NeckMark[] = []
  let lines: { points: { string: number; fret: number }[] }[] = []

  if (neckMode === 'scale') {
    marks = cells.flatMap(([s, f]) => noteMark(s, f, colorChord) ?? [])
  } else if (neckMode === 'positions') {
    marks = cells.flatMap(([s, f]) => {
      const m = noteMark(s, f, colorChord)
      if (!m) return []
      const inside = inPosition(pos, s, f)
      return [{ ...m, faded: !inside, target: m.target && inside }]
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

  const triadLine = (i: number): ImprovNote[] => {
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

  const poolFor = (i: number): ImprovNote[] => {
    if (neckMode === 'positions') {
      return [...positionFor(i).notes].map((cell) => ({ midi: cellMidi(cell), cell })).sort((a, b) => a.midi - b.midi)
    }
    const own = new Set(scaleFor(i).tones.map((t) => t.pc))
    return Array.from({ length: KEYBOARD_RANGE[1] - KEYBOARD_RANGE[0] + 2 }, (_, k) => ({
      midi: KEYBOARD_RANGE[0] + k,
    })).filter((n) => own.has(mod(n.midi, 12)))
  }

  const next: ImprovLayer['next'] = (i, step, prev, dir) => {
    if (neckMode === 'triads') {
      const line = triadLine(i)
      return line.length > 0 ? { note: line[step % line.length], dir } : null
    }
    const c = chords[Math.min(i, chords.length - 1)]
    return nextLineNote(poolFor(i), new Set(c.tones.map((t) => t.pc)), c.root.pc, step, prev, dir)
  }

  useEffect(() => {
    layerRef.current = { sound, next }
  })

  const isSounding = (string: number, fret: number) =>
    sounding !== null &&
    (sounding.cell ? sounding.cell === `${string}:${fret}` : sounding.midi === tuning[string] + fret)
  const neckMarks = marks.map((m) => (isSounding(m.string, m.fret) ? { ...m, faded: false, sounding: true } : m))
  const keyMarks = pcMarks(KEYBOARD_RANGE, tones, neckMode === 'triads' ? triad : colorChord)
  for (const [midi, m] of keyMarks) if (isTarget(midi)) keyMarks.set(midi, { ...m, target: true })
  if (sounding) {
    const k = keyMarks.get(sounding.midi)
    if (k) keyMarks.set(sounding.midi, { ...k, sounding: true })
  }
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
              value={penta && (pentaTones || follow === 'chord') ? 'penta' : 'full'}
              onChange={(v) => setPenta(v === 'penta')}
              data={[
                { value: 'full', label: 'Full scale' },
                { value: 'penta', label: 'Pentatonic', disabled: !pentaTones && follow === 'key' },
              ]}
            />
            <SegmentedControl
              size="xs"
              radius="md"
              value={follow}
              onChange={(v) => setFollow(v as 'key' | 'chord')}
              disabled={neckMode === 'triads'}
              data={[
                { value: 'key', label: 'Key scale' },
                { value: 'chord', label: 'Scale per chord' },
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
                value={String(positionIndex)}
                onChange={(v) => setPosition(Number(v))}
                data={keyPositions.map((p, i) => ({ value: String(i), label: `${i + 1} (fret ${p.start})` }))}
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
        <div className="improv-info">
          {neckMode === 'triads' ? (
            <>
              <Info icon={<IconTriangle size={14} />} hint="Triad of the current chord">
                <span className="info-name">{triad.symbol} triad</span> <Notes notes={triad.tones} chord={triad} />
              </Info>
              <Info icon={<IconTarget size={14} />} hint="Where the triad is shown">
                {view === 'piano'
                  ? 'Tinted keys: rest of the scale'
                  : `Every inversion on ${STRING_SET_LABELS[stringSet]}`}
              </Info>
              <Info icon={<IconRoute size={14} />} hint="How the line moves">
                Arpeggiates each chord from its root
              </Info>
              <span />
            </>
          ) : (
            <>
              <Info icon={<IconWaveSine size={14} />} hint="Scale shown and played">
                <span className="info-name">{scaleName}</span>{' '}
                <span className="info-notes">{tones.map(noteName).join(' · ')}</span>
              </Info>
              <Info icon={<IconTarget size={14} />} hint="Notes of the current chord">
                {staticScale ? `Ringed: ${chord.symbol} chord tones` : `Colored: ${chord.symbol} chord tones`}
              </Info>
              <Info icon={<IconRoute size={14} />} hint="How the line moves">
                Chord tones on beats 1 and 3
              </Info>
              {follow === 'chord' ? (
                <Info icon={<IconArrowsExchange size={14} />} hint="Scale follows the chord">
                  Scale changes with each chord
                </Info>
              ) : (
                <span />
              )}
            </>
          )}
        </div>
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
