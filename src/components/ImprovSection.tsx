import { Button, Chip, Group, SegmentedControl, Select, Stack, Text, Tooltip } from '@mantine/core'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import {
  IconArrowsExchange,
  IconTimeline,
  IconMetronome,
  IconPalette,
  IconPlayerPlayFilled,
  IconPlayerStopFilled,
  IconRoute,
  IconTarget,
  IconTriangle,
  IconWaveSine,
} from '@tabler/icons-react'
import { MELODY_SOUNDS } from '../audio'
import { ARP_PATTERNS, arpInBox, arpMidi, patternRoots, randomPattern, type ArpPattern } from '../theory/arpeggio'
import { IMPROV_RHYTHMS, nextLineNote } from '../theory/improvLine'
import { generateMelody, type MelodyNote } from '../theory/melody'
import type { ImprovLayer, ImprovNote } from '../hooks/usePlayback'
import { useSignal, type Signal } from '../hooks/useSignal'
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
import { Fretboard, type NeckLine, type NeckMark } from './Fretboard'
import { Piano } from './Piano'
import { Section } from './Section'

type NeckMode = 'scale' | 'positions' | 'triads'

const STRING_SET_LABELS = ['E A D', 'A D G', 'D G B', 'G B E']
const KEYBOARD_RANGE: [number, number] = [48, 71]
const NECK_TOP = 79
const CHORD_COLORS = [
  'var(--mantine-color-violet-6)',
  'var(--mantine-color-orange-6)',
  'var(--mantine-color-teal-6)',
  'var(--mantine-color-pink-6)',
  'var(--mantine-color-blue-6)',
  'var(--mantine-color-lime-7)',
  'var(--mantine-color-cyan-7)',
  'var(--mantine-color-grape-6)',
]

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

const neckMode_ = (chosen: NeckMode, view: View): NeckMode =>
  view === 'piano' && chosen === 'positions' ? 'scale' : chosen

interface Props {
  lengths: number[]
  onMelody: (notes: MelodyNote[], sound: string) => void
  mode: string
  chords: Chord[]
  scale: SpelledNote[]
  view: View
  playing: number | null
  tuning: number[]
  active: boolean
  sounding: Signal<ImprovNote | null>
  layerRef: RefObject<ImprovLayer | null>
  onToggle: (on: boolean) => void
}

export function ImprovSection({
  lengths,
  onMelody,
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
  const [rate, setRate] = useState('eighths')
  const current = useSignal(note)
  const sounding = active ? current : null

  const [selected, setSelected] = useState(0)
  const [penta, setPenta] = useState(false)
  const [follow, setFollow] = useState<'key' | 'chord'>('key')
  const [chosenMode, setNeckMode] = useState<NeckMode>('scale')
  const [position, setPosition] = useState(0)
  const [stringSets, setStringSets] = useState<number[]>([2])
  const [triadView, setTriadView] = useState<'current' | 'all'>('current')
  const [arp, setArp] = useState('line')
  const arpId =
    neckMode_(chosenMode, view) === 'triads'
      ? arp === 'line'
        ? 'inversions'
        : arp
      : arp === 'inversions'
        ? 'line'
        : arp
  const chosen = ARP_PATTERNS[arpId] ?? ARP_PATTERNS.line
  const pattern = chosen
  const randomPick = useRef<string | null>(null)
  const [randomName, setRandomName] = useState<string | null>(null)

  const neckMode = neckMode_(chosenMode, view)
  const index = Math.min(playing ?? selected, chords.length - 1)
  const chord = chords[index]
  const pentaTones = pentatonic(scale, buildChord(scale, 0))
  const anchors = positionAnchors(scale, buildChord(scale, 0))
  const keyPositions = positions(
    new Set((penta && pentaTones ? pentaTones : scale).map((t) => t.pc)),
    anchors,
    tuning,
    scale[0].pc,
  )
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
    return { tones: rotated, name: penta ? `${root} mode*` : `${root} mode of the key` }
  }

  const { tones, name: scaleName } = scaleFor(playing ?? selected)
  const lacksPenta = (c: Chord) => !pentatonic(scale, buildChord(scale, c.degree, 'triad'))
  const footnote = penta && follow === 'chord' && neckMode !== 'triads' && chords.some(lacksPenta)
  const positionFor = (i: number) => {
    const all = positions(new Set(scaleFor(i).tones.map((t) => t.pc)), anchors, tuning, scale[0].pc)
    return all[Math.min(positionIndex, all.length - 1)]
  }
  const pos = positionFor(playing ?? selected)
  const triadOf = (i: number) => {
    const t = buildChord(scale, chords[Math.min(i, chords.length - 1)].degree, 'triad')
    const found = stringSets
      .flatMap((set) =>
        triadShapes(
          t.tones.map((x) => x.pc),
          STRING_SETS[set],
          tuning,
        ),
      )
      .sort((a, b) => Math.min(...a.frets) - Math.min(...b.frets) || a.strings[0] - b.strings[0])
    return { triad: t, shapes: found }
  }
  const { triad, shapes } = triadOf(index)

  const showAll = neckMode === 'triads' && triadView === 'all' && view !== 'piano'
  const colorIndex = chords.map((c) => chords.findIndex((d) => d.degree === c.degree))
  const triadGroups = [...new Set(colorIndex)].map((i, k) => ({
    index: i,
    color: CHORD_COLORS[k % CHORD_COLORS.length],
    ...triadOf(i),
  }))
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

  // Every tone of the triad on the selected strings, including the ones outside a complete shape
  // (next to the nut or past the last fret), so whatever the arpeggio plays is drawn.
  const triadStrings = new Set(stringSets.flatMap((set) => STRING_SETS[set]))
  const triadCells = (t: Chord) => {
    const pcs = new Set(t.tones.map((x) => x.pc))
    return [...triadStrings].flatMap((st) =>
      Array.from({ length: NECK_FRETS + 1 }, (_, f) => f)
        .filter((f) => pcs.has(mod(tuning[st] + f, 12)))
        .map((f) => [st, f] as const),
    )
  }
  const cells = tuning.flatMap((_, s) => Array.from({ length: NECK_FRETS + 1 }, (_, f) => [s, f]))
  let marks: NeckMark[] = []
  let lines: NeckLine[] = []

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
    if (!showAll) {
      for (const [s, f] of cells) {
        const m = noteMark(s, f, null)
        if (m) byCell.set(`${s}:${f}`, { ...m, faded: true })
      }
    }
    if (showAll) {
      const order = triadGroups
        .filter((g) => g.index !== colorIndex[index])
        .concat(triadGroups.filter((g) => g.index === colorIndex[index]))
      for (const g of order) {
        const current = g.index === colorIndex[index]
        for (const [s, f] of triadCells(g.triad)) {
          const m = noteMark(s, f, g.triad)
          if (!m) continue
          const key = `${s}:${f}`
          const before = byCell.get(key)
          const others = before?.color ? [...(before.rings ?? []), before.color].filter((c) => c !== g.color) : []
          byCell.set(key, { ...m, role: 'chord', color: g.color, rings: [...new Set(others)] })
        }
        for (const shape of g.shapes) {
          lines.push({
            points: shape.strings.map((s, k) => ({ string: s, fret: shape.frets[k] })),
            color: g.color,
            strong: current,
          })
        }
      }
    } else {
      for (const [s, f] of triadCells(triad)) {
        const m = noteMark(s, f, triad)
        if (m) byCell.set(`${s}:${f}`, m)
      }
      lines = shapes.map((shape) => ({
        points: shape.strings.map((s, k) => ({ string: s, fret: shape.frets[k] })),
        color: 'var(--mantine-color-violet-4)',
        strong: true,
      }))
    }
    marks = [...byCell.values()]
  }

  const cellMidi = (cell: string) => {
    const [st, f] = cell.split(':').map(Number)
    return tuning[st] + f
  }

  const cellFor = (midi: number, near: number, prefer?: Set<string>): (ImprovNote & { fret: number }) | null => {
    let best: (ImprovNote & { fret: number; score: number }) | null = null
    tuning.forEach((open, st) => {
      const fret = midi - open
      if (fret < 0 || fret > NECK_FRETS) return
      const cell = `${st}:${fret}`
      const score = Math.abs(fret - near) - (prefer?.has(cell) ? 100 : 0)
      if (!best || score < best.score) best = { midi, cell, fret, score }
    })
    return best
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

  // Triad arpeggios stay on the selected strings: each chord takes the root nearest to the previous
  // one, then the pattern runs on that chord's tones within a few frets of it.
  const triadArpNote = (triads: Chord[], k: number, step: number, pattern: ArpPattern): ImprovNote | null => {
    const strings = [...new Set(stringSets.flatMap((set) => STRING_SETS[set]))]
    const cellsOf = (c: Chord) => {
      const pcs = new Set(c.tones.map((t) => t.pc))
      return strings.flatMap((st) =>
        Array.from({ length: NECK_FRETS + 1 }, (_, f) => f)
          .filter((f) => pcs.has(mod(tuning[st] + f, 12)))
          .map((fret) => ({ midi: tuning[st] + fret, cell: `${st}:${fret}`, fret, string: st })),
      )
    }
    let center = 5
    let rootFret = 5
    for (let j = 0; j <= k; j++) {
      const rootCells = cellsOf(triads[j]).filter(
        (c) => mod(c.midi, 12) === triads[j].root.pc && c.fret <= NECK_FRETS - 4,
      )
      const best = rootCells.reduce<(typeof rootCells)[number] | null>(
        (a, c) =>
          !a ||
          Math.abs(c.fret - center) < Math.abs(a.fret - center) ||
          (Math.abs(c.fret - center) === Math.abs(a.fret - center) && c.string < a.string)
            ? c
            : a,
        null,
      )
      if (best) {
        rootFret = best.fret
        center = best.fret
      }
    }
    const byMidi = new Map<number, ImprovNote & { fret: number }>()
    for (const c of cellsOf(triads[k]).filter((c) => c.fret >= rootFret - 2 && c.fret <= rootFret + 4)) {
      const seen = byMidi.get(c.midi)
      if (!seen || Math.abs(c.fret - rootFret) < Math.abs(seen.fret - rootFret)) byMidi.set(c.midi, c)
    }
    const box = [...byMidi.values()].sort((a, b) => a.midi - b.midi)
    const n = arpInBox(box, triads[k], pattern, step)
    return n ? { midi: n.midi, cell: n.cell } : null
  }

  const next: ImprovLayer['next'] = (i, step, prev, dir, strong) => {
    const k = Math.min(i, chords.length - 1)
    const c = chords[k]
    let pattern = chosen
    if (chosen.kind === 'random') {
      if (step === 0 || !randomPick.current) {
        randomPick.current = randomPattern(randomPick.current)
        const name = ARP_PATTERNS[randomPick.current].name
        setRandomName(name)
      }
      pattern = ARP_PATTERNS[randomPick.current]
    }
    if (pattern.kind === 'inversions') {
      const line = triadLine(k)
      return line.length > 0 ? { note: line[step % line.length], dir } : null
    }
    if (pattern.kind === 'line') {
      return nextLineNote(poolFor(k), new Set(c.tones.map((t) => t.pc)), c.root.pc, step, prev, dir, strong)
    }
    const targets = neckMode === 'triads' ? chords.map((_, j) => triadOf(j).triad) : chords
    const target = targets[k]
    if (neckMode === 'positions') {
      const pcs = new Set(target.tones.map((t) => t.pc))
      const box = poolFor(k).filter((n) => pcs.has(mod(n.midi, 12)))
      const n = arpInBox(box, target, pattern, step)
      return n ? { note: n, dir } : null
    }
    if (neckMode === 'triads' && view !== 'piano') {
      const n = triadArpNote(targets, k, step, pattern)
      return n ? { note: n, dir } : null
    }
    const piano = view === 'piano'
    const roots = patternRoots(
      targets,
      pattern,
      piano ? KEYBOARD_RANGE[0] : tuning[0],
      piano ? KEYBOARD_RANGE[1] + 7 : NECK_TOP,
    )
    const midi = arpMidi(target, roots[k], pattern, step)
    if (midi === null) return null
    if (piano) return { note: { midi }, dir }
    const prefer =
      neckMode === 'triads'
        ? new Set(triadOf(k).shapes.flatMap((sh) => sh.strings.map((st, j) => `${st}:${sh.frets[j]}`)))
        : undefined
    const anchor = cellFor(roots[k], 5, prefer)
    return { note: cellFor(midi, anchor ? anchor.fret + 1 : 5, prefer) ?? { midi }, dir }
  }

  useEffect(() => {
    layerRef.current = { sound, next, rhythm: IMPROV_RHYTHMS[rate] ?? IMPROV_RHYTHMS.eighths }
  })

  const isSounding = (string: number, fret: number) =>
    sounding !== null &&
    (sounding.cell ? sounding.cell === `${string}:${fret}` : sounding.midi === tuning[string] + fret)
  const neckMarks = marks.map((m) => (isSounding(m.string, m.fret) ? { ...m, faded: false, sounding: true } : m))
  if (sounding && !neckMarks.some((m) => m.sounding)) {
    const at =
      sounding.cell?.split(':').map(Number) ??
      (() => {
        const c = cellFor(sounding.midi, 5)
        return c?.cell?.split(':').map(Number)
      })()
    const m = at && noteMark(at[0], at[1], neckMode === 'triads' ? triad : colorChord)
    if (m) neckMarks.push({ ...m, sounding: true })
  }
  const keyMarks = pcMarks(KEYBOARD_RANGE, tones, neckMode === 'triads' ? triad : colorChord)
  for (const [midi, m] of keyMarks) if (isTarget(midi)) keyMarks.set(midi, { ...m, target: true })
  if (sounding) {
    let key = sounding.midi
    while (key < KEYBOARD_RANGE[0]) key += 12
    while (key > KEYBOARD_RANGE[1]) key -= 12
    const k = keyMarks.get(key)
    const tone = toneOfPc(neckMode === 'triads' ? triad : colorChord, key) ?? tones.find((t) => t.pc === mod(key, 12))
    keyMarks.set(key, k ? { ...k, sounding: true } : { role: 'scale', label: tone && noteName(tone), sounding: true })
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
            <Tooltip label="Write what Play would play into a new melody track" openDelay={300}>
              <Button
                size="xs"
                variant="light"
                color="violet"
                leftSection={<IconTimeline size={14} />}
                onClick={() =>
                  onMelody(generateMelody(lengths, IMPROV_RHYTHMS[rate] ?? IMPROV_RHYTHMS.eighths, next), sound)
                }
              >
                Generate melody
              </Button>
            </Tooltip>
            <Select
              w={190}
              size="xs"
              allowDeselect={false}
              aria-label="Improv rhythm"
              leftSection={<IconMetronome size={14} />}
              data={Object.entries(IMPROV_RHYTHMS).map(([value, r]) => ({ value, label: r.name }))}
              value={rate}
              onChange={(v) => v && setRate(v)}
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
            <Select
              w={200}
              size="xs"
              allowDeselect={false}
              aria-label="Play pattern"
              data={[...new Set(Object.values(ARP_PATTERNS).map((a) => a.group))].map((group) => ({
                group,
                items: Object.entries(ARP_PATTERNS)
                  .filter(([, a]) => a.group === group)
                  .map(([value, a]) => ({
                    value,
                    label: a.name,
                    disabled: a.kind === (neckMode === 'triads' ? 'line' : 'inversions'),
                  })),
              }))}
              value={arpId}
              onChange={(v) => v && setArp(v)}
            />
          </Group>
          <Group gap="md" wrap="wrap" justify="flex-end" className="improv-extra">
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
              <>
                <Chip.Group
                  multiple
                  value={stringSets.map(String)}
                  onChange={(v) => v.length > 0 && setStringSets(v.map(Number).sort())}
                >
                  <Group gap={4} wrap="nowrap">
                    {STRING_SET_LABELS.map((label, i) => (
                      <Chip
                        key={i}
                        value={String(i)}
                        size="xs"
                        radius="sm"
                        color="violet"
                        variant="light"
                        className="string-chip"
                      >
                        {label}
                      </Chip>
                    ))}
                  </Group>
                </Chip.Group>
                <SegmentedControl
                  size="xs"
                  radius="md"
                  value={triadView}
                  onChange={(v) => setTriadView(v as 'current' | 'all')}
                  data={[
                    { value: 'current', label: 'Current chord' },
                    { value: 'all', label: 'All chords' },
                  ]}
                />
              </>
            )}
          </Group>
        </Stack>
      }
    >
      <Stack gap="md">
        <div className="info-box improv-info">
          {neckMode === 'triads' ? (
            <>
              <Info icon={<IconTriangle size={14} />} hint="Triad of the current chord">
                <span className="info-name">{triad.symbol} triad</span> <Notes notes={triad.tones} chord={triad} />
              </Info>
              <Info icon={<IconTarget size={14} />} hint="Where the triads are shown">
                {view === 'piano'
                  ? 'Tinted keys: rest of the scale'
                  : `Every inversion on ${stringSets.map((k) => STRING_SET_LABELS[k]).join(', ')}`}
              </Info>
              {showAll ? (
                <Info icon={<IconPalette size={14} />} hint="One color per chord">
                  {triadGroups.map((g, k) => (
                    <span key={g.index}>
                      {k > 0 && ' · '}
                      <span className="chord-swatch" style={{ color: g.color }}>
                        {g.triad.symbol}
                      </span>
                    </span>
                  ))}
                </Info>
              ) : (
                <Info icon={<IconPalette size={14} />} hint="Colors on the neck">
                  Root, 3rd and 5th colors, lines join each inversion
                </Info>
              )}
              <Info icon={<IconRoute size={14} />} hint="What Play does">
                {chosen.kind === 'random'
                  ? `Random, now: ${randomName ?? 'picked on the next chord'}`
                  : `${pattern.name} on each chord`}
              </Info>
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
              <Info icon={<IconRoute size={14} />} hint="What Play does">
                {chosen.kind === 'random'
                  ? `Random, now: ${randomName ?? 'picked on the next chord'}`
                  : pattern.kind === 'line'
                    ? 'Scale line, chord tones on beats 1 and 3'
                    : `${pattern.name} on ${neckMode === 'positions' ? 'each chord in the position' : 'each chord'}`}
              </Info>
              {footnote && lacksPenta(chord) ? (
                <Info icon={<IconArrowsExchange size={14} />} hint="Scale over the chords">
                  * No pentatonic on {chord.symbol}, full scale used
                </Info>
              ) : (
                <Info icon={<IconArrowsExchange size={14} />} hint="Scale over the chords">
                  {follow === 'chord' ? 'Scale changes with each chord' : 'Same scale over every chord'}
                </Info>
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
