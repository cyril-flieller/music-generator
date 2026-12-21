import { Button, Text, VisuallyHidden } from '@mantine/core'
import { IconPencil, IconPlus } from '@tabler/icons-react'
import { useRef, useState } from 'react'
import type { SongPosition } from '../../audio/transport'
import { useReorder } from '../../hooks/useReorder'
import type { PartInfo } from '../../song/partInfo'
import { MAX_PARTS, type PartId } from '../../song/types'
import { barsLabel, formatSeconds } from './format'
import { PartCard } from './PartCard'

interface Props {
  parts: PartInfo[]
  bpm: number
  songOn: boolean
  paused: boolean
  loop: boolean
  playingId: PartId | null
  // The repetition being played, from 0.
  playingRep: number
  songPosition: () => SongPosition | null
  // True while the editor holds a scene that is not a part yet.
  scratch: boolean
  onOpenScene: () => void
  onStop: () => void
  onPlayPart: (id: PartId) => void
  onPlayFrom: (id: PartId) => void
  onEdit: (id: PartId) => void
  onDuplicate: (id: PartId) => void
  onDelete: (id: PartId) => void
  onNew: () => void
  onRename: (id: PartId, name: string) => void
  onRepeat: (id: PartId, repeat: number) => void
  onBpm: (id: PartId, bpm: number | null) => void
  onMove: (id: PartId, to: number) => void
}

// Touches on the tools or the name of a part keep their own meaning instead of lifting the card.
const PART_TOUCH = '.card-tools, input'

export function SongView(props: Props) {
  const { parts, bpm, songOn } = props
  const list = useRef<HTMLOListElement>(null)
  const [moved, setMoved] = useState('')
  const total = parts.reduce((sum, p) => sum + (p.totalBeats * 60) / (p.bpm ?? bpm), 0)
  const move = (id: PartId, to: number, focus?: 'up' | 'down') => {
    const part = parts.find((p) => p.id === id)
    props.onMove(id, to)
    if (part) setMoved(`${part.name} moved to position ${to + 1} of ${parts.length}`)
    if (focus)
      requestAnimationFrame(() => {
        const card = document.querySelector(`[data-part="${id}"]`)
        const target = card?.querySelector<HTMLElement>(`[data-move="${focus}"]:not(:disabled)`)
        ;(target ?? card?.querySelector<HTMLElement>('[data-move]:not(:disabled)'))?.focus()
      })
  }
  const reorder = useReorder({
    container: list,
    onMove: (from, to) => {
      const part = parts[from]
      if (part) move(part.id, to)
    },
    ignoreTouch: PART_TOUCH,
  })

  return (
    <section className="song-view" aria-label="Song">
      <div className="song-head">
        <div className="song-title">
          <Text fw={700} fz="lg" component="h2" m={0}>
            Parts
          </Text>
          {parts.length > 0 && (
            <Text fz="xs" c="dimmed">
              {parts.length} {parts.length === 1 ? 'part' : 'parts'} · {formatSeconds(total)}
              {props.loop ? ' · loops' : ''}
            </Text>
          )}
        </div>
        <Button
          size="xs"
          variant="light"
          leftSection={<IconPlus size={14} />}
          disabled={parts.length >= MAX_PARTS}
          onClick={props.onNew}
        >
          New part
        </Button>
      </div>

      {props.scratch && (
        <div className="scratch-card">
          <div>
            <Text fz="sm" fw={600}>
              Scene not in the song yet
            </Text>
            <Text fz="xs" c="dimmed">
              Save it as a part from the scene page to add it here.
            </Text>
          </div>
          <Button size="xs" variant="light" leftSection={<IconPencil size={14} />} onClick={props.onOpenScene}>
            Open scene
          </Button>
        </div>
      )}

      <VisuallyHidden role="status">
        {songOn && props.playingId
          ? `${props.paused ? 'Paused on' : 'Playing'} ${parts.find((p) => p.id === props.playingId)?.name ?? ''}, repeat ${props.playingRep + 1}`
          : moved}
      </VisuallyHidden>

      {parts.length === 0 ? (
        <Text c="dimmed" fz="sm" className="song-empty">
          Save your scene as a part to start building the song.
        </Text>
      ) : (
        <ol className="part-list" ref={list} aria-label={`Parts, ${barsLabel(parts.reduce((s, p) => s + p.bars, 0))}`}>
          {parts.map((part, i) => (
            <PartCard
              key={part.id}
              part={part}
              index={i}
              count={parts.length}
              bpm={bpm}
              songPosition={props.songPosition}
              rep={songOn && props.playingId === part.id ? props.playingRep + 1 : null}
              {...reorder.item(i)}
              onPlay={() => props.onPlayPart(part.id)}
              onPlayFrom={() => props.onPlayFrom(part.id)}
              onStop={props.onStop}
              onEdit={() => props.onEdit(part.id)}
              onDuplicate={() => props.onDuplicate(part.id)}
              onDelete={() => props.onDelete(part.id)}
              onMove={(to) => move(part.id, to, to < i ? 'up' : 'down')}
              onRename={(name) => props.onRename(part.id, name)}
              onRepeat={(n) => props.onRepeat(part.id, n)}
              onBpm={(next) => props.onBpm(part.id, next)}
            />
          ))}
        </ol>
      )}
    </section>
  )
}
