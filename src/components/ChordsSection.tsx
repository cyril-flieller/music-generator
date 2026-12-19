import { Badge, Box, Group, Select, SimpleGrid, Text } from '@mantine/core'
import { IconGuitarPick } from '@tabler/icons-react'
import { useRef, useState } from 'react'
import { CHORD_RHYTHMS } from '../theory/comping'
import type { Chord, ChordType, Role } from '../theory/chords'
import { displayKey, noteName, type SpelledNote } from '../theory/notes'
import { RANDOM, type Progression } from '../theory/progression'
import { getMode } from '../theory/scales'
import { TUNINGS, type GuitarShape } from '../voicing/guitar'
import { ChordCard, type View } from './ChordCard'
import type { Position } from '../hooks/usePlayhead'
import { useTouchReorder } from '../hooks/useTouchReorder'
import { ChordTab } from './ChordTab'
import { namedOptions } from './selectData'
import { Section } from './Section'
import { GRID_COLS, GRID_GAP } from './tabLayout'

const ROLE_ORDER: Role[] = ['R', '2', '3', '4', '5', '6', '7', '9']
const ROLE_LABELS: Record<Role, string> = {
  R: 'Root',
  '2': '2nd',
  '3': '3rd',
  '4': '4th',
  '5': '5th',
  '6': '6th',
  '7': '7th',
  '9': '9th',
}

interface Props {
  position?: Position
  showTab: boolean
  showRhythm: boolean
  chordLengths: number[]
  root: string
  mode: string
  scale: SpelledNote[]
  progression: Progression
  chords: Chord[]
  view: View
  playing: number | null
  chordRhythm: string
  chordRhythms: string[]
  rhythmOverrides: (string | null)[]
  onChordRhythm: (i: number, rhythm: string | null) => void
  tuningId: string
  onTuning: (id: string) => void
  tuning: number[]
  guitarShapes: (GuitarShape | null)[]
  shapeCounts: number[]
  onShape: (i: number, dir: 1 | -1) => void
  pianoVoicings: number[][]
  pianoLabels: string[]
  ranges: [number, number][]
  onPiano: (i: number, dir: 1 | -1) => void
  onPlayChord: (i: number) => void
  onToggleLock: (i: number) => void
  onReroll: (i: number) => void
  onSetType: (i: number, type: ChordType) => void
  onSetDegree: (i: number, degree: number) => void
  onSwap: (from: number, to: number) => void
}

export function ChordsSection(p: Props) {
  const { progression, chords } = p
  const isRandom = progression.source === RANDOM
  const dragFrom = useRef<number | null>(null)
  const [dragOver, setDragOver] = useState<number | null>(null)
  const grid = useRef<HTMLDivElement>(null)
  const touch = useTouchReorder(grid, p.onSwap)

  return (
    <Section
      title="Chords"
      meta={
        <Group gap="md" align="center" wrap="wrap">
          <Group gap="xs" align="baseline">
            <Text fw={600}>{isRandom ? 'Random progression' : progression.source}</Text>
            {progression.modified && (
              <Badge variant="light" color="gray" size="sm">
                modified
              </Badge>
            )}
            <Text c="dimmed" fz="sm">
              in {displayKey(p.root)} {getMode(p.mode).name}
            </Text>
          </Group>
          <Group gap={4} className="scale-notes">
            {p.scale.map((n, i) => (
              <span key={i} className={`scale-note degree-${i + 1}`} title={`Degree ${i + 1}`}>
                {noteName(n)}
              </span>
            ))}
          </Group>
        </Group>
      }
      aside={
        <Select
          w={190}
          size="xs"
          allowDeselect={false}
          aria-label="Guitar tuning"
          leftSection={<IconGuitarPick size={14} />}
          data={namedOptions(TUNINGS)}
          value={p.tuningId}
          onChange={(v) => v && p.onTuning(v)}
        />
      }
    >
      <Group gap="md" className="legend" mb="md">
        {ROLE_ORDER.filter((r) => chords.some((c) => c.roles.includes(r))).map((r) => (
          <span key={r} className={`role-${r}`}>
            {ROLE_LABELS[r]}
          </span>
        ))}
      </Group>

      {p.showTab && (
        <Box mb="md">
          <ChordTab
            tuning={p.tuning}
            chords={chords}
            shapes={p.guitarShapes}
            comps={p.chordRhythms.map((id) => CHORD_RHYTHMS[id] ?? CHORD_RHYTHMS.sustain)}
            playing={p.playing}
            lengths={p.chordLengths}
            rhythm={p.showRhythm}
            position={p.position}
          />
        </Box>
      )}

      <SimpleGrid cols={GRID_COLS} spacing={GRID_GAP} ref={grid}>
        {chords.map((chord, i) => (
          <ChordCard
            key={i}
            index={i}
            chord={chord}
            slot={progression.slots[i]}
            scale={p.scale}
            view={p.view}
            pianoNotes={p.pianoVoicings[i]}
            pianoLabel={p.pianoLabels[i]}
            onPiano={(dir) => p.onPiano(i, dir)}
            range={p.ranges[i]}
            shape={p.guitarShapes[i]}
            shapeCount={p.shapeCounts[i]}
            onShape={(dir) => p.onShape(i, dir)}
            playing={p.playing === i}
            dragOver={dragOver === i || (touch.dragging !== null && touch.over === i && touch.over !== touch.dragging)}
            lifted={touch.dragging === i}
            rerollHint={isRandom ? 'Reroll with any chord of the scale' : 'Reroll with a chord of the same function'}
            onPlay={() => p.onPlayChord(i)}
            onToggleLock={() => p.onToggleLock(i)}
            onReroll={() => p.onReroll(i)}
            onSetType={(t) => p.onSetType(i, t)}
            onSetDegree={(d) => p.onSetDegree(i, d)}
            rhythm={p.rhythmOverrides[i] ?? null}
            onRhythm={(r) => p.onChordRhythm(i, r)}
            drag={{
              onDragStart: (e) => {
                dragFrom.current = i
                e.dataTransfer.effectAllowed = 'move'
              },
              onDragOver: (e) => {
                if (dragFrom.current === null) return
                e.preventDefault()
                setDragOver(i)
              },
              onDragLeave: () => setDragOver((d) => (d === i ? null : d)),
              onDrop: (e) => {
                e.preventDefault()
                if (dragFrom.current !== null) p.onSwap(dragFrom.current, i)
                dragFrom.current = null
                setDragOver(null)
              },
              onDragEnd: () => {
                dragFrom.current = null
                setDragOver(null)
              },
            }}
          />
        ))}
      </SimpleGrid>
    </Section>
  )
}
