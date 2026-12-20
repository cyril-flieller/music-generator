import { Tooltip, VisuallyHidden } from '@mantine/core'
import { IconLock } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import { ChordChip } from '../ChordChip'
import type { Chord } from '../../theory/chords'
import { ChordRows } from './ChordRows'
import { CompactFrame } from './CompactFrame'
import { OptionsLine, type SummaryItem } from './OptionsLine'
import { StackedRow } from './StackedRow'

interface Props {
  chords: Chord[]
  lengths: number[]
  // The length of a bar in beats.
  bar?: number
  locked: boolean[]
  playing: number | null
  options: SummaryItem[]
  onToggleLock: (index: number) => void
}

// The narrowest a chord reads at: its symbol and its degree side by side, with a thin gap and thin sides.
const narrowestChord = (cell: HTMLElement) =>
  [...cell.querySelectorAll('.chord-chip-symbol, .chord-chip-degree')].reduce(
    (sum, el) => sum + el.getBoundingClientRect().width,
    7,
  )

const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()

interface ChipProps {
  chord: Chord
  locked: boolean
  onToggle: () => void
  children: ReactNode
}

// A chord is a button: a click locks or unlocks it and leaves the strip alone, so the module does not expand.
function ChordButton({ chord, locked, onToggle, children }: ChipProps) {
  return (
    <Tooltip label={locked ? 'Click to unlock' : 'Click to lock'} openDelay={400}>
      <button
        type="button"
        className="cs-chord-btn"
        aria-pressed={locked}
        aria-label={locked ? `${chord.symbol}, ${chord.roman}, locked` : `Lock ${chord.symbol}, ${chord.roman}`}
        onClick={(e) => {
          stop(e)
          onToggle()
        }}
      >
        {children}
        {locked && <IconLock size={9} className="cs-lock" aria-hidden />}
      </button>
    </Tooltip>
  )
}

// Stopped: the options, then every chord as a chip on one line, stacked when the line is too short for them. Playing: the chord rows alone, one row up to 8 chords and two
// above, on the columns the other strips share. The chord that plays is lit. A padlock and a dark edge mark the locked
// ones, so Vary unlocked shows. A click locks a chord.
export function ChordsSummary({ chords, lengths, bar, locked, playing, options, onToggleLock }: Props) {
  const chip = (c: Chord, i: number, as: 'li' | 'span') => (
    <ChordChip
      key={i}
      as={as}
      chord={c}
      degree
      active={playing === i}
      locked={locked[i]}
      clickable
      className="cs-chord"
      wrap={(label) => (
        <ChordButton chord={c} locked={locked[i]} onToggle={() => onToggleLock(i)}>
          {label}
        </ChordButton>
      )}
    />
  )
  return (
    <CompactFrame
      playing={playing !== null}
      options={<OptionsLine items={options} />}
      line={
        <StackedRow
          label="Chords"
          className="cs-chord-stack"
          itemWidth={76}
          minWidth={44}
          minOf={narrowestChord}
          items={chords.map((c, i) => chip(c, i, 'span'))}
        />
      }
    >
      <VisuallyHidden role="status" aria-live="polite">
        {playing !== null && chords[playing] ? `Playing ${chords[playing].symbol}` : ''}
      </VisuallyHidden>
      <ChordRows lengths={lengths} count={chords.length} bar={bar} label="Chords">
        {(row) => chords.slice(row.from, row.to).map((c, k) => chip(c, row.from + k, 'li'))}
      </ChordRows>
    </CompactFrame>
  )
}
