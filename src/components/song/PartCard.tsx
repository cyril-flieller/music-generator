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
import type { ReorderDrag } from '../../hooks/useReorder'
import type { PartInfo } from '../../song/partInfo'
import { clsx } from '../../util/clsx'
import { MODULE_NAMES } from '../../song/names'
import { MAX_NAME, MAX_REPEAT, MIN_REPEAT } from '../../song/types'
import { DraftNumberInput, DraftTextInput } from '../DraftInputs'
import { ToolButton } from '../ToolButton'
import { barsLabel, formatDuration } from './format'

interface PartCardProps {
  part: PartInfo
  index: number
  count: number
  bpm: number
  // Set while this part is the one playing: the repetition shown to the user, from 1.
  rep: number | null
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

function NameInput({ name, onRename }: { name: string; onRename: (name: string) => void }) {
  return (
    <DraftTextInput
      size="xs"
      variant="filled"
      aria-label="Part name"
      maxLength={MAX_NAME}
      className="part-name"
      value={name}
      onCommit={onRename}
    />
  )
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
          <NameInput name={part.name} onRename={props.onRename} />
          {playing && (
            <Badge color="violet" variant="filled" size="sm" className="part-rep">
              <VisuallyHidden>Repeat </VisuallyHidden>
              {rep}/{part.repeat}
            </Badge>
          )}
        </div>

        <ol className="part-roman" aria-label="Chords">
          {part.roman.map((r, i) => (
            <li key={i} className="roman">
              {r}
            </li>
          ))}
        </ol>

        <div className="part-meta">
          <span className="part-badges">
            <Badge size="xs" variant="light" color="violet">
              Chords
            </Badge>
            {part.modules.map((m) => (
              <Badge key={m} size="xs" variant="light" color="gray">
                {MODULE_NAMES[m]}
              </Badge>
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
          <Button
            size="xs"
            variant="light"
            color="violet"
            leftSection={<IconPencil size={14} />}
            onClick={props.onEdit}
          >
            Edit
          </Button>
          <ToolButton label={`Duplicate ${part.name}`} icon={IconCopy} onClick={props.onDuplicate} />
          <DeletePart name={part.name} onDelete={props.onDelete} />
        </Group>
      </div>
    </li>
  )
}
