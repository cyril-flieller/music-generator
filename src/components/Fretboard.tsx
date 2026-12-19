import { Fragment } from 'react'

export interface NeckMark {
  string: number
  fret: number
  role: string
  label?: string
  faded?: boolean
  sounding?: boolean
  target?: boolean
  color?: string
  rings?: string[]
}

export interface NeckLine {
  points: { string: number; fret: number }[]
  color?: string
  strong?: boolean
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
  const PAD = 14
  const OPEN = from === 0 || compact ? 30 : 8
  const first = from === 0 ? 1 : from
  const columns = to - first + 1
  const width = OPEN + columns * W + 8
  const height = PAD * 2 + GAP * (strings - 1) + 18
  const y = (s: number) => PAD + (strings - 1 - s) * GAP
  const x = (f: number) => (f === 0 ? OPEN / 2 : OPEN + (f - first + 0.5) * W)
  const r = compact ? 8 : 9.5
  const mid = PAD + ((strings - 1) * GAP) / 2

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
      {lines.map((l, i) => (
        <polyline
          key={i}
          points={l.points.map((p) => `${x(p.fret)},${y(p.string)}`).join(' ')}
          className={`neck-shape ${l.strong ? 'strong' : ''}`}
          style={l.color ? { stroke: l.color, strokeOpacity: l.strong ? 0.85 : 0.4 } : undefined}
        />
      ))}
      {marks.map((m) => (
        <g key={`${m.string}:${m.fret}`} className={`${m.faded ? 'faded' : ''} ${m.sounding ? 'sounding' : ''}`}>
          {m.rings?.map((c, k) => (
            <circle
              key={c}
              cx={x(m.fret)}
              cy={y(m.string)}
              r={r + 2 + k * 2.5}
              className="neck-ring"
              style={{ stroke: c }}
            />
          ))}
          {m.target && <circle cx={x(m.fret)} cy={y(m.string)} r={r + 2.5} className="neck-target" />}
          <circle
            cx={x(m.fret)}
            cy={y(m.string)}
            r={r}
            className={`neck-dot role-${m.role}`}
            style={m.color ? { fill: m.color } : undefined}
          />
          {m.label && (
            <text
              x={x(m.fret)}
              y={y(m.string)}
              dominantBaseline="central"
              className={`neck-label ${m.role === 'scale' ? 'on-scale' : ''} ${m.label.length > 2 ? 'small' : ''}`}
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
