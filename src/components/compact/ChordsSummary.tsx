import { Tooltip, VisuallyHidden } from '@mantine/core'
import { IconLock } from '@tabler/icons-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ChordChip } from '../ChordChip'
import { useFrame } from '../../hooks/useFrame'
import { since } from '../../hooks/useLiveHighlight'
import type { Chord } from '../../theory/chords'
import type { ChordSpan } from '../../theory/comping'
import type { Position } from '../../types'
import { clsx } from '../../util/clsx'
import { ChordRows } from './ChordRows'
import { CompactFrame } from './CompactFrame'
import { OptionsLine, type SummaryItem } from './OptionsLine'
import { StackedRow } from './StackedRow'
import { spansOf } from './stripLayout'

interface Props {
  chords: Chord[]
  lengths: number[]
  // The length of a bar in beats.
  bar?: number
  locked: boolean[]
  playing: number | null
  paused?: boolean
  position?: Position
  // Where each chord is heard, when that differs from its column: a pushed change sounds before its bar.
  audible?: ChordSpan[]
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
  // A chord that is not shown yet cannot be reached, by pointer, keyboard or screen reader.
  shown: boolean
  onToggle: () => void
  children: ReactNode
}

// A chord is a button: a click locks or unlocks it and leaves the strip alone, so the module does not expand.
function ChordButton({ chord, locked, shown, onToggle, children }: ChipProps) {
  return (
    <Tooltip label={locked ? 'Click to unlock' : 'Click to lock'} openDelay={400} disabled={!shown}>
      <button
        type="button"
        disabled={!shown}
        tabIndex={shown ? undefined : -1}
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
// above, on the columns the other strips share. The chords appear as the playhead reaches them and stay until the progression
// wraps, a pushed change as soon as it is heard. The chord that plays is lit. A padlock and a dark edge mark the locked
// ones, so Vary unlocked shows. A click locks a chord.
export function ChordsSummary({
  chords,
  lengths,
  bar,
  locked,
  playing,
  paused,
  position,
  audible,
  options,
  onToggleLock,
}: Props) {
  const live = playing !== null
  const spans = useMemo(() => audible ?? spansOf(lengths, bar), [audible, lengths, bar])
  const [reached, setReached] = useState('')

  // The chords the playhead has reached, as a flag per chord. It only renders when a chord appears or the strip clears.
  useFrame(
    () => {
      const p = position?.() ?? null
      const next = spans.map((s) => (p !== null && since(p, s.start) ? '1' : '0')).join('')
      setReached(next)
    },
    live && position !== undefined,
  )

  useEffect(() => {
    if (live) return () => setReached('')
  }, [live])

  const chip = (c: Chord, i: number, as: 'li' | 'span') => {
    const shown = as === 'span' || reached[i] === '1'
    return (
      <ChordChip
        key={i}
        as={as}
        chord={c}
        degree
        active={playing === i}
        locked={locked[i]}
        clickable
        hidden={!shown}
        start={as === 'li' ? spans[i]?.start : undefined}
        className={clsx('cs-chord', as === 'li' && 'cs-reveal', as === 'li' && shown && 'on')}
        wrap={(label) => (
          <ChordButton chord={c} locked={locked[i]} shown={shown} onToggle={() => onToggleLock(i)}>
            {label}
          </ChordButton>
        )}
      />
    )
  }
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
        {playing !== null && chords[playing] ? `${paused ? 'Paused on' : 'Playing'} ${chords[playing].symbol}` : ''}
      </VisuallyHidden>
      <ChordRows lengths={lengths} count={chords.length} bar={bar} label="Chords">
        {(row) => chords.slice(row.from, row.to).map((c, k) => chip(c, row.from + k, 'li'))}
      </ChordRows>
    </CompactFrame>
  )
}
