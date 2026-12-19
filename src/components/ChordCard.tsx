import {
  ActionIcon,
  Badge,
  Button,
  Card,
  Group,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Tooltip,
  UnstyledButton,
} from '@mantine/core'
import {
  IconSettings,
  IconX,
  IconMetronome,
  IconChevronLeft,
  IconChevronRight,
  IconArrowsShuffle,
  IconLock,
  IconLockOpen,
} from '@tabler/icons-react'
import { useState, type DragEventHandler, type ReactNode } from 'react'
import { buildChord, validTypes, type Chord, type ChordType } from '../theory/chords'
import { CHORD_RHYTHMS } from '../theory/comping'
import { genreOptions } from './selectData'
import { chordMarks } from '../theory/marks'
import { noteName, type SpelledNote } from '../theory/notes'
import type { Slot } from '../theory/presets'
import type { GuitarShape } from '../voicing/guitar'
import { GuitarDiagram } from './GuitarDiagram'
import { Piano } from './Piano'

export type View = 'piano' | 'guitar' | 'both'

const PIANO_HEIGHT = 76

interface Props {
  index: number
  lifted?: boolean
  chord: Chord
  slot: Slot
  scale: SpelledNote[]
  view: View
  pianoNotes: number[]
  range: [number, number]
  shape: GuitarShape | null
  shapeCount: number
  pianoLabel: string
  onPiano: (dir: 1 | -1) => void
  onShape: (dir: 1 | -1) => void
  playing: boolean
  dragOver: boolean
  rerollHint: string
  onPlay: () => void
  onToggleLock: () => void
  onReroll: () => void
  onSetType: (type: ChordType) => void
  onSetDegree: (degree: number) => void
  rhythm: string | null
  onRhythm: (rhythm: string | null) => void
  drag: {
    onDragStart: DragEventHandler
    onDragOver: DragEventHandler
    onDragLeave: DragEventHandler
    onDrop: DragEventHandler
    onDragEnd: DragEventHandler
  }
}

const SAME = '__same'

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Stack gap={3}>
      <Text fz={9} fw={700} c="dimmed" tt="uppercase" lh={1}>
        {label}
      </Text>
      {children}
    </Stack>
  )
}

function Step({ dir, label, onClick }: { dir: 1 | -1; label: string; onClick: (dir: 1 | -1) => void }) {
  return (
    <Tooltip label={label} openDelay={300}>
      <ActionIcon variant="subtle" color="gray" aria-label={label} onClick={() => onClick(dir)}>
        {dir === 1 ? <IconChevronRight size={18} /> : <IconChevronLeft size={18} />}
      </ActionIcon>
    </Tooltip>
  )
}

export function ChordCard(props: Props) {
  const { chord, slot, scale, view } = props
  const [open, setOpen] = useState(false)

  return (
    <Card
      withBorder
      radius="lg"
      padding="md"
      shadow={props.playing ? 'md' : 'xs'}
      className={`chord-card ${props.playing ? 'playing' : ''} ${slot.locked ? 'locked' : ''} ${props.dragOver ? 'drag-over' : ''} ${props.lifted ? 'lifted' : ''}`}
      data-reorder-index={props.index}
      draggable
      {...props.drag}
    >
      <Stack gap="sm">
        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
          <UnstyledButton onClick={props.onPlay} title="Play this chord" className="chord-name">
            <Group gap="xs" align="baseline" wrap="nowrap">
              <Text fw={700} fz={26} lh={1.1}>
                {chord.symbol}
              </Text>
              <Text c="dimmed" ff="Georgia, serif" fz="sm">
                {chord.roman}
              </Text>
            </Group>
          </UnstyledButton>
          <Group gap={2} wrap="nowrap" className="card-tools">
            {slot.locked && (
              <Tooltip label="Unlock" openDelay={300}>
                <ActionIcon variant="light" color="violet" aria-label="Unlock" onClick={props.onToggleLock}>
                  <IconLock size={16} />
                </ActionIcon>
              </Tooltip>
            )}
            <Tooltip label={open ? 'Close options' : 'Chord options'} openDelay={300}>
              <ActionIcon
                variant={open ? 'filled' : 'subtle'}
                color={open ? 'violet' : 'gray'}
                aria-label={open ? 'Close options' : 'Chord options'}
                aria-expanded={open}
                onClick={() => setOpen((o) => !o)}
              >
                {open ? <IconX size={18} /> : <IconSettings size={18} />}
              </ActionIcon>
            </Tooltip>
          </Group>
        </Group>
        <Group justify="space-between" wrap="nowrap" gap="xs">
          <Text fz="sm" c="dimmed" className="tones">
            {chord.tones.map(noteName).join(' · ')}
          </Text>
          {props.rhythm && (
            <Badge size="sm" variant="light" color="violet" className="rhythm-badge" title="Rhythm for this chord">
              {CHORD_RHYTHMS[props.rhythm]?.name}
            </Badge>
          )}
        </Group>
        <div className={`card-body ${open ? 'open' : ''}`}>
          {view !== 'guitar' && (
            <div className="voicing-block">
              <div className="shape-picker">
                <Step dir={-1} label="Previous piano voicing" onClick={props.onPiano} />
                <Piano
                  marks={chordMarks(chord, props.pianoNotes)}
                  range={props.range}
                  label={`${chord.symbol} on piano`}
                  height={PIANO_HEIGHT}
                />
                <Step dir={1} label="Next piano voicing" onClick={props.onPiano} />
              </div>
              <Text fz={11} c="dimmed" ta="center" className="voicing-label">
                {props.pianoLabel || 'Auto'}
              </Text>
            </div>
          )}
          {view !== 'piano' && (
            <div className="shape-picker">
              {props.shapeCount > 1 && <Step dir={-1} label="Previous guitar shape" onClick={props.onShape} />}
              <GuitarDiagram chord={chord} shape={props.shape} />
              {props.shapeCount > 1 && <Step dir={1} label="Next guitar shape" onClick={props.onShape} />}
            </div>
          )}
          {open && (
            <div className="card-options">
              <Stack gap={8}>
                <Group gap="xs" grow>
                  <Button
                    size="compact-xs"
                    variant="light"
                    color="gray"
                    leftSection={<IconArrowsShuffle size={14} />}
                    disabled={slot.locked}
                    title={props.rerollHint}
                    onClick={props.onReroll}
                  >
                    Reroll
                  </Button>
                  <Button
                    size="compact-xs"
                    variant={slot.locked ? 'filled' : 'light'}
                    color={slot.locked ? 'violet' : 'gray'}
                    leftSection={slot.locked ? <IconLock size={14} /> : <IconLockOpen size={14} />}
                    aria-pressed={slot.locked}
                    onClick={props.onToggleLock}
                  >
                    {slot.locked ? 'Locked' : 'Lock'}
                  </Button>
                </Group>
                <Section label="Root">
                  <SimpleGrid cols={4} spacing={4} verticalSpacing={4}>
                    {scale.map((_, d) => {
                      const option = buildChord(scale, d, slot.type)
                      const active = chord.degree === d
                      return (
                        <Button
                          key={d}
                          size="compact-xs"
                          variant={active ? 'filled' : 'light'}
                          color={active ? 'violet' : 'gray'}
                          px={4}
                          title={option.roman}
                          onClick={() => props.onSetDegree(d)}
                        >
                          {option.symbol}
                        </Button>
                      )
                    })}
                  </SimpleGrid>
                </Section>
                <Section label="Type">
                  <Group gap={4}>
                    {validTypes(scale, chord.degree).map((t) => (
                      <Button
                        key={t}
                        size="compact-xs"
                        variant={chord.type === t ? 'filled' : 'light'}
                        color={chord.type === t ? 'violet' : 'gray'}
                        onClick={() => props.onSetType(t)}
                      >
                        {buildChord(scale, chord.degree, t).symbol}
                      </Button>
                    ))}
                  </Group>
                </Section>
                <Section label="Rhythm">
                  <Select
                    size="xs"

                    allowDeselect={false}
                    aria-label="Rhythm for this chord"
                    leftSection={<IconMetronome size={14} />}
                    data={[
                      { group: 'Progression', items: [{ value: SAME, label: 'Same as progression' }] },
                      ...genreOptions(CHORD_RHYTHMS),
                    ]}
                    value={props.rhythm ?? SAME}
                    onChange={(v) => v && props.onRhythm(v === SAME ? null : v)}
                  />
                </Section>
              </Stack>
            </div>
          )}
        </div>
      </Stack>
    </Card>
  )
}
