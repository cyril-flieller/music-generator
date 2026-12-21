import { useMatches } from '@mantine/core'
import { useElementSize } from '@mantine/hooks'
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react'
import { useRef } from 'react'
import { useLiveHighlight } from '../hooks/useLiveHighlight'
import type { Tone } from '../display/tones'
import type { Position } from '../types'
import { notate } from '../theory/rhythm'
import { EPS, barBeats } from '../theory/time'
import { isOnBeat, startsOf } from '../theory/timeline'
import { Rhythm } from './RhythmGlyph'
import { GRID_COLS, TAB_PAD, layoutGridRows } from './tabLayout'
import { clsx } from '../util/clsx'

const TOP = 12
const GAP = 16
const PAD = TAB_PAD
const CARD_PADDING = 16

export interface TabNote {
  beat: number
  beats: number
  string: number
  text: string
  midi: number
  tone: Tone
  art?: 'ghost' | 'approach'
  // How hard the note is played, 0 to 1: it sets the thickness of the duration bar.
  velocity?: number
}

export interface TabBar {
  notes: TabNote[]
  marks?: { beat: number; text: string }[]
  state?: 'locked'
  beats?: number
}

interface Props {
  strings: string[]
  bars: TabBar[]
  // The bar that wears the state of the playing one: the sounding chord, or the selected one while nothing plays.
  active: number | null
  label: string
  header: (bar: number) => ReactNode
  headerClass?: (bar: number) => string
  onHover?: (bar: number | null) => void
  // Picks the chord of a bar. The bar, its notes and its header then take a click, and the bar takes the keyboard too.
  onSelect?: (bar: number) => void
  selected?: number | null
  selectLabel?: (bar: number) => string
  rhythm?: boolean
  // The length of a bar in beats, which the chords' own lengths may be a part of or several of.
  bar?: number
  // The length of a felt beat in beats: 1 except in 6/8, where it is a dotted quarter.
  pulse?: number
  position?: Position
}

export function Tab({
  strings,
  bars,
  active,
  label,
  header,
  headerClass,
  onHover,
  onSelect,
  selected,
  selectLabel,
  rhythm,
  bar = barBeats(),
  pulse = 1,
  position,
}: Props) {
  const { ref, width: available } = useElementSize()
  const live = useRef<HTMLDivElement | null>(null)
  useLiveHighlight(live, position, 'tab-note-on')
  const cols = useMatches(GRID_COLS)
  const rows = layoutGridRows(bars.length, cols, available)
  const top = strings.length - 1
  const hasMarks = bars.some((b) => b.marks?.length)
  const bottom = TOP + GAP * top
  const offsets = startsOf(bars.map((b) => b.beats ?? bar))
  const onBarline = (beat: number) => isOnBeat(beat / bar)
  const rhythmY = bottom + 24
  const marksY = rhythm ? bottom + 42 : bottom + 18
  const height = bottom + (rhythm ? 34 : 0) + (hasMarks ? 24 : 12)
  const y = (s: number) => TOP + (top - s) * GAP

  return (
    <div
      className="tab-rows"
      ref={(el) => {
        ref(el)
        live.current = el
      }}
    >
      {rows.map((row) => {
        const { width } = row
        const barX = (b: number) => row.start.get(b)!
        const beatsOf = (b: number) => bars[b].beats ?? bar
        const beatW = (b: number) => row.inner.get(b)! / beatsOf(b)
        const barW = (b: number) => beatW(b) * beatsOf(b) + PAD
        const noteX = (b: number, beat: number) => barX(b) + PAD / 2 + 9 + beat * beatW(b)
        const pct = (v: number) => `${(v / width) * 100}%`
        const hover = (b: number | null) => () => onHover?.(b)
        const pick = (b: number) => (e: MouseEvent) => {
          if (!(e.target as Element).closest('button')) onSelect?.(b)
        }
        return (
          <div key={row.bars[0]} className="tab-row">
            <div className="tab-header">
              {row.bars.map((b) => (
                <div
                  key={b}
                  className={clsx('tab-bar-head', onSelect && 'pick', headerClass?.(b))}
                  onMouseEnter={hover(b)}
                  onMouseLeave={hover(null)}
                  onClick={onSelect && pick(b)}
                  style={{ left: pct(barX(b) + CARD_PADDING - 10), width: pct(barW(b) - CARD_PADDING + 10) }}
                >
                  {header(b)}
                </div>
              ))}
            </div>
            <svg
              viewBox={`0 0 ${width} ${height}`}
              width="100%"
              role={onSelect ? 'group' : 'img'}
              aria-label={label}
              style={{ overflow: 'visible' }}
            >
              {row.bars.map((b) => (
                <rect
                  key={b}
                  x={barX(b)}
                  y={TOP - 8}
                  width={barW(b)}
                  height={bottom - TOP + 16}
                  rx={6}
                  className={clsx(
                    active === b ? 'tab-playing' : bars[b].state === 'locked' ? 'tab-locked' : 'tab-idle',
                    onSelect && 'pick',
                  )}
                  onMouseEnter={hover(b)}
                  onMouseLeave={hover(null)}
                  {...(onSelect && {
                    role: 'button',
                    tabIndex: 0,
                    'aria-label': selectLabel?.(b),
                    'aria-pressed': selected === b,
                    onClick: () => onSelect(b),
                    onKeyDown: (e: KeyboardEvent) => {
                      if (e.key !== 'Enter' && e.key !== ' ') return
                      e.preventDefault()
                      onSelect(b)
                    },
                  })}
                />
              ))}
              {strings.map((name, s) => (
                <g key={s}>
                  <text x={barX(row.bars[0]) - 6} y={y(s) + 4} className="tab-string-name outside">
                    {name}
                  </text>
                  {row.bars.map((b) => (
                    <line key={b} x1={barX(b)} x2={barX(b) + barW(b)} y1={y(s)} y2={y(s)} className="tab-line" />
                  ))}
                </g>
              ))}
              {row.bars.map((b) => (
                <g key={b} onClick={onSelect && (() => onSelect(b))} className={onSelect ? 'tab-pick pick' : undefined}>
                  {[0, barW(b)].map((dx) => (
                    <line
                      key={dx}
                      x1={barX(b) + dx}
                      x2={barX(b) + dx}
                      y1={TOP}
                      y2={bottom}
                      className={clsx('tab-bar', !onBarline(offsets[b] + (dx === 0 ? 0 : beatsOf(b))) && 'open')}
                    />
                  ))}
                  {Array.from({ length: Math.floor(beatsOf(b) / pulse + EPS) - 1 }, (_, k) => (k + 1) * pulse).map(
                    (beat) => (
                      <line
                        key={beat}
                        x1={noteX(b, beat) - 9}
                        x2={noteX(b, beat) - 9}
                        y1={TOP}
                        y2={bottom}
                        className={onBarline(offsets[b] + beat) ? 'tab-bar' : 'tab-beat'}
                      />
                    ),
                  )}
                  {bars[b].notes.map((n, k) => {
                    const x = noteX(b, n.beat)
                    return (
                      <g
                        key={k}
                        data-tone={n.tone}
                        data-role={n.art}
                        data-start={offsets[b] + n.beat}
                        data-end={offsets[b] + n.beat + Math.max(n.beats, 0.25)}
                      >
                        <rect
                          x={x}
                          y={y(n.string) - 1 - (n.velocity ?? 1)}
                          width={Math.max(n.beats * beatW(b) - 12, 2)}
                          height={2 + 2 * (n.velocity ?? 1)}
                          rx={2}
                          className="tab-duration"
                        />
                        <rect x={x - 8} y={y(n.string) - 7} width={16} height={14} rx={4} className="tab-note-bg" />
                        <text x={x} y={y(n.string) + 4} className="tab-note">
                          {n.text}
                        </text>
                      </g>
                    )
                  })}
                  {rhythm && (
                    <Rhythm
                      symbols={notate(bars[b].notes, beatsOf(b), offsets[b], bar, pulse)}
                      pulse={pulse}
                      x={(beat) => noteX(b, beat)}
                      y={rhythmY}
                    />
                  )}
                  {bars[b].marks?.map((m, k) => (
                    <text key={k} x={noteX(b, m.beat)} y={marksY} className="comp-arrow">
                      {m.text}
                    </text>
                  ))}
                </g>
              ))}
            </svg>
          </div>
        )
      })}
    </div>
  )
}
