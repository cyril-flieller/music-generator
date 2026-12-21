import { Fragment } from 'react'
import type { Slot } from '../display/tones'
import { markTitle, type Mark } from '../theory/marks'
import { CORE_SHARE, lineSegments, sectorPath } from './neckGeometry'
import { clsx } from '../util/clsx'

export interface NeckMark extends Mark {
  string: number
  fret: number
  // The triads a shared note belongs to, one slice of their color each around the name.
  rings?: Slot[]
  // Drawn as it is: no root halo behind its own colors.
  flat?: boolean
}

export interface NeckLine {
  points: { string: number; fret: number }[]
  strong?: boolean
  // A line of one triad in all-chords view: solid, in the color of its chord.
  tone?: Slot
}

interface Props {
  strings: number
  frets: [number, number]
  marks: NeckMark[]
  lines?: NeckLine[]
  label: string
  compact?: boolean
  height?: number
}

const INLAYS = [3, 5, 7, 9, 15, 17, 19, 21]

export function Fretboard({ strings, frets: [from, to], marks, lines = [], label, compact, height: frame }: Props) {
  const W = compact ? 34 : 44
  const GAP = compact ? 20 : 24
  const PAD = 22
  const OPEN = from === 0 || compact ? 30 : 8
  const first = from === 0 ? 1 : from
  const columns = to - first + 1
  const width = OPEN + columns * W + 8
  const height = PAD * 2 + GAP * (strings - 1) + 18
  const y = (s: number) => PAD + (strings - 1 - s) * GAP
  const x = (f: number) => (f === 0 ? OPEN / 2 : OPEN + (f - first + 0.5) * W)
  const r = compact ? 8 : 9.5
  const mid = PAD + ((strings - 1) * GAP) / 2
  const toned = lines.filter((l) => l.tone)
  const segments = lineSegments(
    toned.map((l) => l.points),
    (p) => ({ x: x(p.fret), y: y(p.string) }),
  )

  const svg = (
    <svg
      className="neck"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={label}
      style={frame ? { width: '100%', height: '100%' } : undefined}
    >
      <rect x={OPEN} y={PAD - 6} width={columns * W} height={(strings - 1) * GAP + 12} rx={4} className="neck-wood" />
      {Array.from({ length: columns }, (_, k) => first + k).map((f) => (
        <Fragment key={f}>
          {INLAYS.includes(f) && <circle cx={x(f)} cy={mid} r={4} className="inlay" />}
          {f === 12 && (
            <>
              <circle cx={x(f)} cy={mid - GAP} r={4} className="inlay" />
              <circle cx={x(f)} cy={mid + GAP} r={4} className="inlay" />
            </>
          )}
          <text x={x(f)} y={height - 4} className="neck-fret-number">
            {f}
          </text>
        </Fragment>
      ))}
      {Array.from({ length: columns + 1 }, (_, k) => (
        <line
          key={k}
          x1={OPEN + k * W}
          x2={OPEN + k * W}
          y1={PAD - 6}
          y2={PAD + (strings - 1) * GAP + 6}
          className={k === 0 && from === 0 ? 'neck-nut' : 'neck-fret'}
        />
      ))}
      {Array.from({ length: strings }, (_, s) => (
        <line
          key={s}
          x1={from === 0 ? 4 : OPEN}
          x2={OPEN + columns * W}
          y1={y(s)}
          y2={y(s)}
          className="neck-string"
          strokeWidth={0.9 + (strings - 1 - s) * 0.3}
        />
      ))}
      {lines.map((l, i) =>
        l.tone ? null : (
          <polyline
            key={i}
            points={l.points.map((p) => `${x(p.fret)},${y(p.string)}`).join(' ')}
            className={clsx('neck-shape', l.strong && 'strong')}
          />
        ),
      )}
      {segments.map((s, i) => (
        <line
          key={i}
          x1={s.x1}
          y1={s.y1}
          x2={s.x2}
          y2={s.y2}
          data-tone={toned[s.line].tone}
          className="neck-shape solid"
        />
      ))}
      {marks.map((m) => (
        <g
          key={`${m.string}:${m.fret}`}
          data-tone={m.tone}
          data-role={m.art}
          className={clsx(m.fade && `fade-${m.fade}`, m.sounding && 'sounding')}
        >
          <title>{markTitle(m)}</title>
          {m.tone === 's1' && !m.flat && <circle cx={x(m.fret)} cy={y(m.string)} r={r + 3.5} className="neck-root" />}
          {m.sounding && <circle cx={x(m.fret)} cy={y(m.string)} r={r + 5} className="neck-playing" />}
          {m.rings
            ? m.rings.map((ring, k) => (
                <path
                  key={k}
                  data-tone={ring}
                  d={sectorPath(x(m.fret), y(m.string), r, k, m.rings!.length)}
                  className="neck-ring"
                />
              ))
            : null}
          <circle
            cx={x(m.fret)}
            cy={y(m.string)}
            r={m.rings ? r * CORE_SHARE : m.target ? r + 1.5 : m.art === 'approach' ? r - 1.5 : r}
            className="neck-dot"
          />
          {m.label && (
            <text
              x={x(m.fret)}
              y={y(m.string)}
              dominantBaseline="central"
              className={clsx('neck-label', m.label.length > 2 && 'small')}
            >
              {m.label}
            </text>
          )}
        </g>
      ))}
    </svg>
  )
  return frame ? (
    <div className="neck-frame" style={{ height: frame }}>
      {svg}
    </div>
  ) : (
    svg
  )
}
