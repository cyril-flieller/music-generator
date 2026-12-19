import { ActionIcon, Text, Tooltip } from '@mantine/core'
import { IconArrowsShuffle, IconLock, IconLockOpen } from '@tabler/icons-react'
import { useState } from 'react'
import { useToneContext } from '../hooks/usePrefs'
import type { BassNote } from '../theory/bass'
import type { Chord } from '../theory/chords'
import type { ChordSpan } from '../theory/comping'
import type { SpelledNote } from '../theory/notes'
import type { Position } from '../types'
import { Tab } from './Tab'
import { bassTabBars, nominalSpans } from './tabModel'

interface Props {
  strings: string[]
  labels: string[]
  scale: SpelledNote[]
  chords: Chord[]
  line: BassNote[][]
  playing: number | null
  locks: boolean[]
  onToggleLock: (bar: number) => void
  onRegenerateBar: (bar: number) => void
  lengths: number[]
  spans?: ChordSpan[]
  rhythm?: boolean
  position?: Position
}

export function BassTab({
  strings,
  labels,
  scale,
  chords,
  line,
  playing,
  locks,
  onToggleLock,
  onRegenerateBar,
  lengths,
  spans,
  rhythm,
  position,
}: Props) {
  const [hovered, setHovered] = useState<number | null>(null)
  const tones = useToneContext(scale)
  const bars = bassTabBars(line, lengths, spans ?? nominalSpans(lengths), locks, chords, tones)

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
