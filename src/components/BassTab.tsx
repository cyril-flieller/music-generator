import { ActionIcon, Text, Tooltip } from '@mantine/core'
import { IconArrowsShuffle, IconLock, IconLockOpen } from '@tabler/icons-react'
import { useState } from 'react'
import type { BassNote } from '../theory/bass'
import type { Chord } from '../theory/chords'
import { fitToLength } from '../theory/comping'
import type { Position } from '../hooks/usePlayhead'
import { Tab } from './Tab'

interface Props {
  strings: string[]
  labels: string[]
  chords: Chord[]
  line: BassNote[][]
  playing: number | null
  locks: boolean[]
  onToggleLock: (bar: number) => void
  onRegenerateBar: (bar: number) => void
  lengths: number[]
  rhythm?: boolean
  position?: Position
}

export function BassTab({
  strings,
  labels,
  chords,
  line,
  playing,
  locks,
  onToggleLock,
  onRegenerateBar,
  lengths,
  rhythm,
  position,
}: Props) {
  const [hovered, setHovered] = useState<number | null>(null)
  const bars = chords.map((_, b) => ({
    state: locks[b] ? ('locked' as const) : undefined,
    beats: lengths[b] ?? 4,
    notes: fitToLength(line[b] ?? [], lengths[b] ?? 4).map((n) => ({
      beat: n.beat,
      beats: n.beats,
      string: n.string,
      role: n.role,
      text: n.role === 'ghost' ? 'x' : n.tied ? `(${n.fret})` : String(n.fret),
    })),
  }))

  return (
    <Tab
      rhythm={rhythm}
      position={position}
      strings={strings}
      bars={bars}
      playing={playing}
      label="Bass tab"
      onHover={setHovered}
      headerClass={(b) => `${locks[b] ? 'locked' : ''} ${hovered === b ? 'hovered' : ''}`}
      header={(b) => (
        <>
          <Text fw={700} fz="sm" truncate>
            {labels[b] ?? chords[b].symbol}
          </Text>
          <div className="tab-bar-tools">
            <Tooltip label="Regenerate this bar" openDelay={300}>
              <ActionIcon
                size="sm"
                variant="subtle"
                color="gray"
                aria-label={`Regenerate bar ${b + 1}`}
                disabled={locks[b]}
                onClick={() => onRegenerateBar(b)}
              >
                <IconArrowsShuffle size={15} />
              </ActionIcon>
            </Tooltip>
            <Tooltip label={locks[b] ? 'Unlock' : 'Lock'} openDelay={300}>
              <ActionIcon
                size="sm"
                variant={locks[b] ? 'filled' : 'subtle'}
                color={locks[b] ? 'violet' : 'gray'}
                aria-label={`${locks[b] ? 'Unlock' : 'Lock'} bar ${b + 1}`}
                aria-pressed={locks[b]}
                onClick={() => onToggleLock(b)}
              >
                {locks[b] ? <IconLock size={15} /> : <IconLockOpen size={15} />}
              </ActionIcon>
            </Tooltip>
          </div>
        </>
      )}
    />
  )
}
