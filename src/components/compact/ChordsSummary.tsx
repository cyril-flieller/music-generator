import { Tooltip, VisuallyHidden } from '@mantine/core'
import { IconLock } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import { toneOfDegree } from '../../display/tones'
import type { Chord } from '../../theory/chords'
import { chordColumns } from './columns'
import { OptionsLine, type SummaryItem } from './OptionsLine'
import { clsx } from '../../util/clsx'

interface Props {
  chords: Chord[]
  lengths: number[]
  locked: boolean[]
  playing: number | null
  options: SummaryItem[]
  onToggleLock: (index: number) => void
}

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
        aria-label={locked ? `${chord.symbol}, locked` : `Lock ${chord.symbol}`}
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

// Stopped: the options, then the chords as small chips, a padlock and a dark edge on the locked ones, so Vary unlocked shows.
// Playing: the chord strip with the playing chord lit. Both lock a chord on click.
export function ChordsSummary({ chords, lengths, locked, playing, options, onToggleLock }: Props) {
  if (playing === null)
    return (
      <OptionsLine items={options}>
        <ol className="cs-mini-chords" aria-label="Chords">
          {chords.map((c, i) => (
            <li
              key={i}
              data-tone={toneOfDegree(c.degree)}
              className={clsx('cs-mini-chord tone-box flush accent clickable', locked[i] && 'locked')}
            >
              <ChordButton chord={c} locked={locked[i]} onToggle={() => onToggleLock(i)}>
                {c.symbol}
              </ChordButton>
            </li>
          ))}
        </ol>
      </OptionsLine>
    )
  return (
    <>
      <VisuallyHidden role="status" aria-live="polite">
        {chords[playing] ? `Playing ${chords[playing].symbol}` : ''}
      </VisuallyHidden>
      <ol className="cs-chords" style={{ gridTemplateColumns: chordColumns(lengths, chords.length) }}>
        {chords.map((c, i) => (
          <li
            key={i}
            data-tone={toneOfDegree(c.degree)}
            className={clsx(
              'cs-chord tone-box flush accent clickable',
              playing === i && 'playing',
              locked[i] && 'locked',
            )}
          >
            <ChordButton chord={c} locked={locked[i]} onToggle={() => onToggleLock(i)}>
              <span className="cs-roman roman">{c.roman}</span>
              <span className="cs-symbol box-title">{c.symbol}</span>
            </ChordButton>
          </li>
        ))}
      </ol>
    </>
  )
}
