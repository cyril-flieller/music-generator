import { ActionIcon, Badge, Card, Group, Stack, Text, Tooltip, UnstyledButton } from '@mantine/core'
import { IconSettings, IconX, IconChevronLeft, IconChevronRight, IconLock, IconLockOpen } from '@tabler/icons-react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react'
import { toneOfDegree } from '../display/tones'
import type { ReorderDrag } from '../hooks/useReorder'
import { clsx } from '../util/clsx'
import type { View } from './sceneContext'
import { useToneContext } from '../hooks/usePrefs'
import type { Alter, Chord, ChordType, Quality, Seventh } from '../theory/chords'
import { CHORD_RHYTHMS } from '../theory/comping'
import { markingOf } from '../theory/expression'
import { chordMarks } from '../theory/marks'
import { noteName, type SpelledNote } from '../theory/notes'
import type { Slot } from '../theory/presets'
import type { GuitarShape } from '../voicing/guitar'
import { GuitarDiagram } from './GuitarDiagram'
import { Piano } from './Piano'
import { useOverlay } from '../hooks/useOverlay'
import type { Meter } from '../theory/time'
import { ChordOptions } from './ChordOptions'

const PIANO_HEIGHT = 76
const PICK_IGNORED = 'button, input, [role="option"], [role="combobox"], .card-tools'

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
  // The chord that sounds or, while nothing plays, the selected one: both wear the same state of the tone box.
  active: boolean
  selected: boolean
  onSelect: () => void
  dragOver: boolean
  rerollHint: string
  onPlay: () => void
  onToggleLock: () => void
  onReroll: () => void
  onSetType: (type: ChordType) => void
  onSetQuality: (quality: Quality | null) => void
  onSetAlter: (alter: Alter | null) => void
  onSetSeventh: (seventh: Seventh) => void
  onSetDegree: (degree: number) => void
  rhythm: string | null
  meter?: Meter
  onRhythm: (rhythm: string | null) => void
  onDynamic: (level: number | null) => void
  drag: ReorderDrag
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
  const marking = slot.dynamic === undefined ? null : markingOf(slot.dynamic)
  const name = [chord.symbol, marking && `dynamic ${marking}`].filter(Boolean).join(', ')
  const tones = useToneContext(scale)
  const [open, setOpen] = useState(false)
  const lockLabel = !open ? 'Unlock' : slot.locked ? 'Unlock chord' : 'Lock chord'
  const [selectOpen, setSelectOpen] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  useOverlay(open)
  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus()
  }, [open])
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && open && !selectOpen) {
      setOpen(false)
      trigger.current?.focus()
      return
    }
    props.drag.onKeyDown(e)
  }
  // A click on the name or on the card itself picks the chord. Its buttons, fields and the options keep their own meaning.
  const pick = (e: MouseEvent) => {
    const target = e.target as Element
    if (!target.closest('.chord-name') && (open || target.closest(PICK_IGNORED))) return
    props.onSelect()
  }

  return (
    <Card
      radius="lg"
      data-tone={toneOfDegree(chord.degree)}
      className={clsx(
        'chord-card tone-box pick',
        props.active && 'active',
        slot.locked && 'locked',
        open && 'options',
        props.dragOver && 'drag-over',
        props.lifted && 'lifted',
      )}
      ref={card}
      role="group"
      aria-label={name}
      data-reorder-index={props.index}
      draggable
      {...props.drag}
      onKeyDown={onKeyDown}
      onClick={pick}
    >
      <Stack gap="sm">
        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
          <UnstyledButton
            onClick={props.onPlay}
            title="Play and select this chord"
            aria-pressed={props.selected}
            className="chord-name"
          >
            <Group gap="xs" align="baseline" wrap="nowrap">
              <Text lh={1.1} className="box-title">
                {chord.symbol}
              </Text>
              <Text c="dimmed" className="roman" fz="sm">
                {chord.roman}
              </Text>
            </Group>
          </UnstyledButton>
          <Group gap={2} wrap="nowrap" className="card-tools">
            {(slot.locked || open) && (
              <Tooltip label={lockLabel} openDelay={300}>
                <ActionIcon
                  variant={slot.locked ? 'light' : 'subtle'}
                  color={slot.locked ? undefined : 'gray'}
                  aria-label={lockLabel}
                  onClick={props.onToggleLock}
                >
                  {slot.locked ? <IconLock size={16} /> : <IconLockOpen size={16} />}
                </ActionIcon>
              </Tooltip>
            )}
            <Tooltip label={open ? 'Close options' : 'Chord options'} openDelay={300}>
              <ActionIcon
                variant={open ? 'filled' : 'subtle'}
                color={open ? 'action' : 'gray'}
                aria-label={open ? 'Close options' : 'Chord options'}
                aria-expanded={open}
                ref={trigger}
                onClick={() => setOpen((o) => !o)}
              >
                {open ? <IconX size={18} /> : <IconSettings size={18} />}
              </ActionIcon>
            </Tooltip>
          </Group>
        </Group>
        <div className="card-main">
          <div className="card-view" inert={open} aria-hidden={open || undefined}>
            <Group justify="space-between" wrap="nowrap" gap="xs">
              <Text fz="sm" c="dimmed" className="tones">
                {chord.tones.map(noteName).join(' · ')}
              </Text>
              {props.rhythm && (
                <Badge size="sm" variant="light" color="gray" className="rhythm-badge" title="Rhythm for this chord">
                  {CHORD_RHYTHMS[props.rhythm]?.name}
                </Badge>
              )}
            </Group>
            <div className="card-body">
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
            </div>
          </div>
          {open && (
            <ChordOptions
              chord={chord}
              slot={slot}
              scale={scale}
              rerollHint={props.rerollHint}
              rhythm={props.rhythm}
              meter={props.meter}
              panel={panel}
              onReroll={props.onReroll}
              onSetType={props.onSetType}
              onSetQuality={props.onSetQuality}
              onSetAlter={props.onSetAlter}
              onSetSeventh={props.onSetSeventh}
              onSetDegree={props.onSetDegree}
              onRhythm={props.onRhythm}
              onDynamic={props.onDynamic}
              onSelectOpen={setSelectOpen}
            />
          )}
        </div>
      </Stack>
      {slot.dynamic !== undefined && (
        <span
          className="card-level"
          style={{ '--level': slot.dynamic } as CSSProperties}
          title={`Dynamic ${marking}`}
          aria-hidden="true"
        />
      )}
    </Card>
  )
}
