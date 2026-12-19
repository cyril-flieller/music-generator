import { useMatches } from '@mantine/core'
import { useElementSize } from '@mantine/hooks'
import type { CSSProperties, ReactNode } from 'react'
import { useRef } from 'react'
import { useLiveHighlight } from '../hooks/useLiveHighlight'
import type { Position } from '../hooks/usePlayhead'
import { notate } from '../theory/rhythm'
import { Rhythm } from './RhythmGlyph'
import { GRID_COLS, TAB_PAD, layoutGridRows } from './tabLayout'

const roleColor = (role: string) =>
  role === 'R' ? 'var(--R)' : /^\d$/.test(role) ? `var(--T${role})` : 'var(--mantine-color-gray-6)'

const TOP = 12
const GAP = 16
const PAD = TAB_PAD
const CARD_PADDING = 16

export interface TabNote {
  beat: number
  beats: number
  string: number
  text: string
  role: string
  opacity?: number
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
  playing: number | null
  label: string
  header: (bar: number) => ReactNode
  headerClass?: (bar: number) => string
  onHover?: (bar: number | null) => void
  rhythm?: boolean
  position?: Position
}

export function Tab({ strings, bars, playing, label, header, headerClass, onHover, rhythm, position }: Props) {
  const { ref, width: available } = useElementSize()
  const live = useRef<HTMLDivElement | null>(null)
  useLiveHighlight(live, position, 'tab-note-on')
  const cols = useMatches(GRID_COLS)
  const rows = layoutGridRows(bars.length, cols, available)
  const top = strings.length - 1
  const hasMarks = bars.some((b) => b.marks?.length)
  const bottom = TOP + GAP * top
  const offsets = bars.map((_, b) => bars.slice(0, b).reduce((sum, bar) => sum + (bar.beats ?? 4), 0))
  const onBarline = (beat: number) => Math.abs(beat / 4 - Math.round(beat / 4)) < 1e-6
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
        const beatsOf = (b: number) => bars[b].beats ?? 4
        const beatW = (b: number) => (row.beat.get(b)! * 4) / beatsOf(b)
        const barW = (b: number) => beatW(b) * beatsOf(b) + PAD
        const noteX = (b: number, beat: number) => barX(b) + PAD / 2 + 9 + beat * beatW(b)
        const pct = (v: number) => `${(v / width) * 100}%`
        const hover = (b: number | null) => () => onHover?.(b)
        return (
          <div key={row.bars[0]} className="tab-row">
            <div className="tab-header">
              {row.bars.map((b) => (
                <div
                  key={b}
                  className={`tab-bar-head ${headerClass?.(b) ?? ''}`}
                  onMouseEnter={hover(b)}
                  onMouseLeave={hover(null)}
                  style={{ left: pct(barX(b) + CARD_PADDING - 10), width: pct(barW(b) - CARD_PADDING + 10) }}
                >
                  {header(b)}
                </div>
              ))}
            </div>
            <svg
              viewBox={`0 0 ${width} ${height}`}
              width="100%"
              role="img"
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
                  className={playing === b ? 'tab-playing' : bars[b].state === 'locked' ? 'tab-locked' : 'tab-idle'}
                  onMouseEnter={hover(b)}
                  onMouseLeave={hover(null)}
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
                <g key={b}>
                  {[0, barW(b)].map((dx) => (
                    <line
                      key={dx}
                      x1={barX(b) + dx}
                      x2={barX(b) + dx}
                      y1={TOP}
                      y2={bottom}
                      className={onBarline(offsets[b] + (dx === 0 ? 0 : beatsOf(b))) ? 'tab-bar' : 'tab-bar open'}
                    />
                  ))}
                  {Array.from({ length: beatsOf(b) - 1 }, (_, k) => k + 1).map((beat) => (
                    <line
                      key={beat}
                      x1={noteX(b, beat) - 9}
                      x2={noteX(b, beat) - 9}
                      y1={TOP}
                      y2={bottom}
                      className={onBarline(offsets[b] + beat) ? 'tab-bar' : 'tab-beat'}
                    />
                  ))}
                  {bars[b].notes.map((n, k) => {
                    const x = noteX(b, n.beat)
                    return (
                      <g
                        key={k}
                        opacity={n.opacity ?? 1}
                        data-start={offsets[b] + n.beat}
                        data-end={offsets[b] + n.beat + Math.max(n.beats, 0.25)}
                        style={{ '--on-color': roleColor(n.role) } as CSSProperties}
                      >
                        <rect
                          x={x}
                          y={y(n.string) - 2}
                          width={Math.max(n.beats * beatW(b) - 12, 2)}
                          height={4}
                          rx={2}
                          className={`tab-duration role-${n.role}`}
                        />
                        <rect x={x - 8} y={y(n.string) - 7} width={16} height={14} rx={4} className="tab-note-bg" />
                        <text x={x} y={y(n.string) + 4} className={`tab-note role-${n.role}`}>
                          {n.text}
                        </text>
                      </g>
                    )
                  })}
                  {rhythm && (
                    <Rhythm
                      symbols={notate(bars[b].notes, beatsOf(b), offsets[b])}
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
