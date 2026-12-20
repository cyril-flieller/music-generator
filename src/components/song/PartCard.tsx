import { Badge, Button, Group, Text, VisuallyHidden } from '@mantine/core'
import {
  IconChevronDown,
  IconChevronUp,
  IconCopy,
  IconGripVertical,
  IconPencil,
  IconPlayerPlayFilled,
  IconPlayerSkipForwardFilled,
  IconPlayerStopFilled,
  IconTrash,
} from '@tabler/icons-react'
import { useRef } from 'react'
import type { SongPosition } from '../../audio/transport'
import { useFrame } from '../../hooks/useFrame'
import type { ReorderDrag } from '../../hooks/useReorder'
import type { PartInfo } from '../../song/partInfo'
import { clsx } from '../../util/clsx'
import { MODULE_NAMES, trackLabel } from '../../song/names'
import { ChordChip } from '../ChordChip'
import { ModuleMark } from '../moduleIcons'
import { MAX_NAME, MAX_REPEAT, MIN_REPEAT } from '../../song/types'
import { DraftNumberInput } from '../DraftInputs'
import { InlineName } from '../InlineName'
import { ToolButton } from '../ToolButton'
import { barsLabel, formatDuration } from './format'

interface PartCardProps {
  part: PartInfo
  index: number
  count: number
  bpm: number
  // Set while this part is the one playing: the repetition shown to the user, from 1.
  rep: number | null
  songPosition: () => SongPosition | null
  dragOver: boolean
  lifted: boolean
  drag: ReorderDrag
  onPlay: () => void
  onPlayFrom: () => void
  onStop: () => void
  onEdit: () => void
  onDuplicate: () => void
  onDelete: () => void
  onMove: (to: number) => void
  onRename: (name: string) => void
  onRepeat: (repeat: number) => void
}

function RepeatInput({ repeat, onRepeat }: { repeat: number; onRepeat: (repeat: number) => void }) {
  return (
    <DraftNumberInput
      w={84}
      size="xs"
      aria-label="Repeats"
      min={MIN_REPEAT}
      max={MAX_REPEAT}
      allowDecimal={false}
      allowNegative={false}
      inputMode="numeric"
      suffix="×"
      value={repeat}
      onCommit={onRepeat}
    />
  )
}

function DeletePart({ name, onDelete }: { name: string; onDelete: () => void }) {
  return <ToolButton label={`Delete ${name}`} icon={IconTrash} tone="danger" onClick={onDelete} />
}

// How far the part is through all its repeats, as a flat bar along the bottom edge. It follows the playhead straight in the
// DOM, once per frame, without React renders.
function PartProgress({ part, songPosition }: { part: PartInfo; songPosition: () => SongPosition | null }) {
  const fill = useRef<HTMLSpanElement>(null)
  useFrame(() => {
    const at = songPosition()
    if (!at || at.partId !== part.id || !fill.current || part.totalBeats <= 0) return
    const ratio = (at.rep * part.beats + at.localBeat) / part.totalBeats
    fill.current.style.transform = `scaleX(${Math.min(1, Math.max(0, ratio))})`
  })
  return (
    <span className="part-progress" aria-hidden>
      <span ref={fill} className="part-progress-fill" />
    </span>
  )
}

export function PartCard(props: PartCardProps) {
  const { part, index, count, rep } = props
  const playing = rep !== null
  return (
    <li
      className={clsx('part-card', playing && 'playing', props.dragOver && 'drag-over', props.lifted && 'lifted')}
      data-part={part.id}
      data-reorder-index={index}
      aria-current={playing ? 'true' : undefined}
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest('button, input, a, .card-tools')) props.onEdit()
      }}
      onDragOver={props.drag.onDragOver}
      onDragLeave={props.drag.onDragLeave}
      onDrop={props.drag.onDrop}
    >
      {playing && <PartProgress part={part} songPosition={props.songPosition} />}
      <div className="part-order card-tools">
        <ToolButton
          label={`Move ${part.name} up`}
          icon={IconChevronUp}
          tone="layout"
          data-move="up"
          disabled={index === 0}
          onClick={() => props.onMove(index - 1)}
        />
        <span
          className="part-grip"
          draggable
          aria-hidden
          onDragStart={props.drag.onDragStart}
          onDragEnd={props.drag.onDragEnd}
        >
          <IconGripVertical size={16} />
        </span>
        <ToolButton
          label={`Move ${part.name} down`}
          icon={IconChevronDown}
          tone="layout"
          data-move="down"
          disabled={index === count - 1}
          onClick={() => props.onMove(index + 1)}
        />
      </div>

      <div className="part-main">
        <div className="part-head">
          <span className="part-index" aria-hidden>
            {index + 1}
          </span>
          <InlineName
            label="Part name"
            maxLength={MAX_NAME}
            className="part-name"
            value={part.name}
            onCommit={props.onRename}
          />
          {playing && (
            <Badge color="violet" variant="filled" size="sm" className="part-rep">
              <VisuallyHidden>Repeat </VisuallyHidden>
              {rep}/{part.repeat}
            </Badge>
          )}
        </div>

        <ol className="part-roman" aria-label="Chords">
          {part.chords.map((c, i) => (
            <ChordChip key={i} as="li" chord={c} degree />
          ))}
        </ol>

        <div className="part-meta">
          <span className="part-badges">
            <ModuleMark kind="chords" name={MODULE_NAMES.chords} />
            {part.modules.map((m) => (
              <ModuleMark key={m} kind={m} name={MODULE_NAMES[m]} />
            ))}
            {part.tracks.map((t) => (
              <ModuleMark key={t.id} kind="track" name={trackLabel(t.name)} />
            ))}
          </span>
          <Text fz="xs" c="dimmed" className="part-length">
            {barsLabel(part.bars)} × {part.repeat} · {formatDuration(part.totalBeats, props.bpm)}
          </Text>
        </div>

        <Group gap="xs" wrap="wrap" className="part-actions card-tools">
          <RepeatInput repeat={part.repeat} onRepeat={props.onRepeat} />
          {playing ? (
            <ToolButton label="Stop" icon={IconPlayerStopFilled} tone="transport" active onClick={props.onStop} />
          ) : (
            <ToolButton
              label={`Play ${part.name}`}
              icon={IconPlayerPlayFilled}
              tone="transport"
              onClick={props.onPlay}
            />
          )}
          <ToolButton
            label={`Play from ${part.name}`}
            tip="Play from here to the end"
            icon={IconPlayerSkipForwardFilled}
            tone="transport"
            onClick={props.onPlayFrom}
          />
          <Button size="xs" variant="light" leftSection={<IconPencil size={14} />} onClick={props.onEdit}>
            Edit
          </Button>
          <ToolButton label={`Duplicate ${part.name}`} icon={IconCopy} onClick={props.onDuplicate} />
          <DeletePart name={part.name} onDelete={props.onDelete} />
        </Group>
      </div>
    </li>
  )
}
