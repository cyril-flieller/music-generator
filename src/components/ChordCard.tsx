import { ActionIcon, Badge, Button, Card, Group, SimpleGrid, Stack, Text, Tooltip, UnstyledButton } from '@mantine/core'
import {
  IconSettings,
  IconX,
  IconMetronome,
  IconChevronLeft,
  IconChevronRight,
  IconArrowsShuffle,
  IconArrowLeft,
  IconArrowRight,
  IconLock,
  IconLockOpen,
} from '@tabler/icons-react'
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { toneOfDegree } from '../display/tones'
import type { ReorderDrag } from '../hooks/useReorder'
import { clsx } from '../util/clsx'
import type { View } from './sceneContext'
import { useToneContext } from '../hooks/usePrefs'
import { buildChord, validTypes, type Chord, type ChordType } from '../theory/chords'
import { CHORD_RHYTHMS } from '../theory/comping'
import { genreOptions } from './selectData'
import { chordMarks } from '../theory/marks'
import { noteName, type SpelledNote } from '../theory/notes'
import type { Slot } from '../theory/presets'
import type { GuitarShape } from '../voicing/guitar'
import { GuitarDiagram } from './GuitarDiagram'
import { Piano } from './Piano'
import { OptionSelect } from './OptionSelect'

const PIANO_HEIGHT = 76

interface Props {
  index: number
  count: number
  onMove: (dir: -1 | 1) => void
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
  drag: ReorderDrag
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
  const tones = useToneContext(scale)
  const [open, setOpen] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const first = props.index === 0
  const last = props.index === props.count - 1

  const move = (dir: -1 | 1) => {
    if (dir === -1 ? first : last) return
    const focused = document.activeElement
    props.onMove(dir)
    requestAnimationFrame(() => {
      if (!(focused instanceof HTMLElement) || !focused.isConnected) return
      if (focused.matches(':disabled'))
        card.current?.querySelector<HTMLElement>(`[data-move="${dir === -1 ? 'later' : 'earlier'}"]`)?.focus()
      else focused.focus()
    })
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    if ((e.target as HTMLElement).closest('input, textarea')) return
    e.preventDefault()
    move(e.key === 'ArrowLeft' ? -1 : 1)
  }

  return (
    <Card
      radius="lg"
      data-tone={toneOfDegree(chord.degree)}
      className={clsx(
        'chord-card tone-box accent',
        props.playing && 'playing',
        slot.locked && 'locked',
        props.dragOver && 'drag-over',
        props.lifted && 'lifted',
      )}
      ref={card}
      data-reorder-index={props.index}
      draggable
      onKeyDown={onKeyDown}
      {...props.drag}
    >
      <Stack gap="sm">
        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
          <UnstyledButton onClick={props.onPlay} title="Play this chord" className="chord-name">
            <Group gap="xs" align="baseline" wrap="nowrap">
              <Text fw={700} lh={1.1} className="box-title">
                {chord.symbol}
              </Text>
              <Text c="dimmed" className="roman" fz="sm">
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
        <div className={clsx('card-body', open && 'open')}>
          {view !== 'guitar' && (
            <div className="voicing-block">
              <div className="shape-picker">
                <Step dir={-1} label="Previous piano voicing" onClick={props.onPiano} />
                <Piano
                  marks={chordMarks(chord, props.pianoNotes, tones)}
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
              <GuitarDiagram chord={chord} shape={props.shape} tones={tones} />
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
                <Group gap="xs" grow>
                  <Button
                    size="compact-xs"
                    variant="light"
                    color="gray"
                    leftSection={<IconArrowLeft size={14} />}
                    disabled={first}
                    title="Alt + Left Arrow"
                    data-move="earlier"
                    onClick={() => move(-1)}
                  >
                    Move earlier
                  </Button>
                  <Button
                    size="compact-xs"
                    variant="light"
                    color="gray"
                    rightSection={<IconArrowRight size={14} />}
                    disabled={last}
                    title="Alt + Right Arrow"
                    data-move="later"
                    onClick={() => move(1)}
                  >
                    Move later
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
                  <OptionSelect
                    size="xs"
                    aria-label="Rhythm for this chord"
                    leftSection={<IconMetronome size={14} />}
                    data={[
                      { group: 'Progression', items: [{ value: SAME, label: 'Same as progression' }] },
                      ...genreOptions(CHORD_RHYTHMS),
                    ]}
                    value={props.rhythm ?? SAME}
                    onChange={(v) => props.onRhythm(v === SAME ? null : v)}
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
