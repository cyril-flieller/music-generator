import {
  ActionIcon,
  Button,
  Card,
  Group,
  Popover,
  SimpleGrid,
  Stack,
  Text,
  Tooltip,
  UnstyledButton,
} from '@mantine/core'
import {
  IconAdjustmentsHorizontal,
  IconChevronLeft,
  IconChevronRight,
  IconArrowsShuffle,
  IconLock,
  IconLockOpen,
  IconMusic,
} from '@tabler/icons-react'
import { useState, type DragEventHandler, type ReactNode } from 'react'
import { buildChord, validTypes, type Chord, type ChordType } from '../theory/chords'
import { chordMarks } from '../theory/marks'
import { noteName, type SpelledNote } from '../theory/notes'
import type { Slot } from '../theory/presets'
import type { GuitarShape } from '../voicing/guitar'
import { GuitarDiagram } from './GuitarDiagram'
import { Piano } from './Piano'

export type View = 'piano' | 'guitar' | 'both'

const PIANO_HEIGHT = 76

interface Props {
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
  drag: {
    onDragStart: DragEventHandler
    onDragOver: DragEventHandler
    onDragLeave: DragEventHandler
    onDrop: DragEventHandler
    onDragEnd: DragEventHandler
  }
}

function Choice({
  label,
  icon,
  open,
  onOpen,
  children,
}: {
  label: string
  icon: ReactNode
  open: boolean
  onOpen: (open: boolean) => void
  children: ReactNode
}) {
  return (
    <Popover opened={open} onChange={onOpen} position="bottom-end" withArrow shadow="md" radius="md">
      <Popover.Target>
        <Tooltip label={label} disabled={open} openDelay={300}>
          <ActionIcon
            variant={open ? 'filled' : 'subtle'}
            color={open ? 'violet' : 'gray'}
            aria-label={label}
            aria-expanded={open}
            onClick={() => onOpen(!open)}
          >
            {icon}
          </ActionIcon>
        </Tooltip>
      </Popover.Target>
      <Popover.Dropdown p="xs">{children}</Popover.Dropdown>
    </Popover>
  )
}

export function ChordCard(props: Props) {
  const { chord, slot, scale, view } = props
  const [open, setOpen] = useState<'note' | 'type' | null>(null)
  const toggle = (kind: 'note' | 'type') => (o: boolean) => setOpen(o ? kind : null)

  return (
    <Card
      withBorder
      radius="lg"
      padding="md"
      shadow={props.playing ? 'md' : 'xs'}
      className={`chord-card ${props.playing ? 'playing' : ''} ${slot.locked ? 'locked' : ''} ${props.dragOver ? 'drag-over' : ''}`}
      draggable
      {...props.drag}
    >
      <Stack gap="sm">
        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
          <UnstyledButton onClick={props.onPlay} title="Play this chord" className="chord-name">
            <Text fw={700} fz={26} lh={1.1}>
              {chord.symbol}
            </Text>
            <Text c="dimmed" ff="Georgia, serif" fz="sm">
              {chord.roman}
            </Text>
          </UnstyledButton>
          <Group gap={2} wrap="nowrap" className="hover-tools">
            <Choice label="Change root" icon={<IconMusic size={18} />} open={open === 'note'} onOpen={toggle('note')}>
              <SimpleGrid cols={4} spacing={6}>
                {scale.map((_, d) => {
                  const option = buildChord(scale, d, slot.type)
                  const active = chord.degree === d
                  return (
                    <Button
                      key={d}
                      size="compact-md"
                      variant={active ? 'filled' : 'light'}
                      color={active ? 'violet' : 'gray'}
                      h="auto"
                      py={4}
                      onClick={() => {
                        props.onSetDegree(d)
                        setOpen(null)
                      }}
                    >
                      <Stack gap={0} align="center">
                        <span>{option.symbol}</span>
                        <Text span fz={11} ff="Georgia, serif" opacity={0.7}>
                          {option.roman}
                        </Text>
                      </Stack>
                    </Button>
                  )
                })}
              </SimpleGrid>
            </Choice>
            <Choice
              label="Change type"
              icon={<IconAdjustmentsHorizontal size={18} />}
              open={open === 'type'}
              onOpen={toggle('type')}
            >
              <Group gap={6} maw={240}>
                {validTypes(scale, chord.degree).map((t) => (
                  <Button
                    key={t}
                    size="compact-sm"
                    variant={chord.type === t ? 'filled' : 'light'}
                    color={chord.type === t ? 'violet' : 'gray'}
                    onClick={() => {
                      props.onSetType(t)
                      setOpen(null)
                    }}
                  >
                    {buildChord(scale, chord.degree, t).symbol}
                  </Button>
                ))}
              </Group>
            </Choice>
            <Tooltip label={props.rerollHint} openDelay={300}>
              <ActionIcon
                variant="subtle"
                color="gray"
                aria-label="Reroll"
                disabled={slot.locked}
                onClick={props.onReroll}
              >
                <IconArrowsShuffle size={18} />
              </ActionIcon>
            </Tooltip>
            <Tooltip label={slot.locked ? 'Unlock' : 'Lock'} openDelay={300}>
              <ActionIcon
                variant={slot.locked ? 'filled' : 'subtle'}
                color={slot.locked ? 'violet' : 'gray'}
                aria-label={slot.locked ? 'Unlock' : 'Lock'}
                aria-pressed={slot.locked}
                onClick={props.onToggleLock}
              >
                {slot.locked ? <IconLock size={18} /> : <IconLockOpen size={18} />}
              </ActionIcon>
            </Tooltip>
          </Group>
        </Group>
        <Text fz="sm" c="dimmed" className="tones">
          {chord.tones.map(noteName).join(' · ')}
        </Text>
        {view !== 'guitar' && (
          <div className="voicing-block">
            <div className="shape-picker">
              <Tooltip label="Previous piano voicing" openDelay={300}>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  aria-label="Previous piano voicing"
                  onClick={() => props.onPiano(-1)}
                >
                  <IconChevronLeft size={18} />
                </ActionIcon>
              </Tooltip>
              <Piano
                marks={chordMarks(chord, props.pianoNotes)}
                range={props.range}
                label={`${chord.symbol} on piano`}
                height={PIANO_HEIGHT}
              />
              <Tooltip label="Next piano voicing" openDelay={300}>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  aria-label="Next piano voicing"
                  onClick={() => props.onPiano(1)}
                >
                  <IconChevronRight size={18} />
                </ActionIcon>
              </Tooltip>
            </div>
            <Text fz={11} c="dimmed" ta="center" className="voicing-label">
              {props.pianoLabel || 'Auto'}
            </Text>
          </div>
        )}
        {view !== 'piano' && (
          <div className="shape-picker">
            {props.shapeCount > 1 && (
              <Tooltip label="Previous guitar shape" openDelay={300}>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  aria-label="Previous guitar shape"
                  onClick={() => props.onShape(-1)}
                >
                  <IconChevronLeft size={18} />
                </ActionIcon>
              </Tooltip>
            )}
            <GuitarDiagram chord={chord} shape={props.shape} />
            {props.shapeCount > 1 && (
              <Tooltip label="Next guitar shape" openDelay={300}>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  aria-label="Next guitar shape"
                  onClick={() => props.onShape(1)}
                >
                  <IconChevronRight size={18} />
                </ActionIcon>
              </Tooltip>
            )}
          </div>
        )}
      </Stack>
    </Card>
  )
}
