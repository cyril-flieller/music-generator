import type { CSSProperties, ReactNode } from 'react'
import { toneOfDegree } from '../display/tones'
import { clsx } from '../util/clsx'

interface ChipChord {
  symbol: string
  roman: string
  // The scale degree, which gives the chip its tint.
  degree: number
}

interface ChipProps {
  chord: ChipChord
  // Shows the roman degree beside the symbol. Off, the chip is the symbol alone.
  degree?: boolean
  // The chord that plays, or the one that is selected.
  active?: boolean
  locked?: boolean
  clickable?: boolean
  as?: 'span' | 'li'
  hidden?: boolean
  // Where the chord starts, in beats, for what lights chips as the playhead reaches them.
  start?: number
  className?: string
  style?: CSSProperties
  // Puts the label inside something, such as the button of a chord that locks on click.
  wrap?: (label: ReactNode) => ReactNode
  // Whatever sits after the label, such as the playhead of the chord that plays.
  children?: ReactNode
}

// A chord shown as a chip, the same wherever a progression is listed: the song view, the top bar and the collapsed
// Chords strip. The look is in .chord-chip. Places only set its size and where it sits.
export function ChordChip({
  chord,
  degree,
  active,
  locked,
  clickable,
  as: Tag = 'span',
  hidden,
  start,
  className,
  style,
  wrap,
  children,
}: ChipProps) {
  const label = (
    <>
      <span className="chord-chip-symbol">{chord.symbol}</span>
      {degree && <span className="chord-chip-degree roman">{chord.roman}</span>}
    </>
  )
  return (
    <Tag
      data-tone={toneOfDegree(chord.degree)}
      className={clsx('chord-chip', active && 'active', locked && 'locked', clickable && 'clickable', className)}
      style={style}
      data-start={start}
      aria-hidden={hidden || undefined}
    >
      {wrap ? wrap(label) : label}
      {children}
    </Tag>
  )
}
