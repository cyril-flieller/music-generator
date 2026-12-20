import { Text } from '@mantine/core'
import { useToneContext } from '../hooks/usePrefs'
import type { Chord } from '../theory/chords'
import type { ChordRhythm, ChordSpan } from '../theory/comping'
import type { SpelledNote } from '../theory/notes'
import { stringNames, type GuitarShape } from '../voicing/guitar'
import type { Position } from '../types'
import { Tab } from './Tab'
import { chordTabBars, nominalSpans } from './tabModel'

interface Props {
  tuning: number[]
  scale: SpelledNote[]
  chords: Chord[]
  shapes: (GuitarShape | null)[]
  comps: ChordRhythm[]
  active: number | null
  lengths: number[]
  spans?: ChordSpan[]
  bar?: number
  pulse?: number
  rhythm?: boolean
  position?: Position
  onSelect: (bar: number) => void
  selected: number | null
}

export function ChordTab({
  tuning,
  scale,
  chords,
  shapes,
  comps,
  active,
  lengths,
  spans,
  bar,
  pulse,
  rhythm,
  position,
  onSelect,
  selected,
}: Props) {
  const tones = useToneContext(scale)
  const guitarBars = chordTabBars(chords, shapes, comps, lengths, spans ?? nominalSpans(lengths), tones, bar)

  return (
    <Tab
      rhythm={rhythm}
      bar={bar}
      pulse={pulse}
      position={position}
      strings={stringNames(tuning)}
      bars={guitarBars}
      active={active}
      onSelect={onSelect}
      selected={selected}
      selectLabel={(b) => `Select ${chords[b].symbol}`}
      label="Guitar tab"
      header={(b) => (
        <Text fw={700} fz="sm" truncate>
          {chords[b].symbol}
        </Text>
      )}
    />
  )
}
