import { useId } from 'react'
import { markTitle, type Mark } from '../theory/marks'
import { mod } from '../theory/notes'
import { clsx } from '../util/clsx'

const WHITE_W = 16
const WHITE_H = 70
const BLACK_W = 10
const BLACK_H = 44
const BLACK = new Set([1, 3, 6, 8, 10])

export type KeyMark = Mark

interface Props {
  marks: Map<number, KeyMark>
  range: [number, number]
  label: string
  height?: number
}

// The letter of a note and, smaller, its accidental, so a flat or a sharp does not widen the name past its key.
function KeyName({ label }: { label: string }) {
  const [, letter, accidental] = label.match(/^([A-G])(.+)$/) ?? []
  if (!letter) return label
  return (
    <>
      {letter}
      <tspan className="key-acc">{accidental}</tspan>
    </>
  )
}

export function Piano({ marks, range, label, height }: Props) {
  const [lo, hi] = range
  const keys: { midi: number; x: number; black: boolean }[] = []
  let x = 0
  for (let m = lo; m <= hi; m++) {
    if (BLACK.has(mod(m, 12))) keys.push({ midi: m, x: x - BLACK_W / 2, black: true })
    else {
      keys.push({ midi: m, x, black: false })
      x += WHITE_W
    }
  }
  const width = x
  const hatch = `${useId()}-out`
  const render = (black: boolean) =>
    keys
      .filter((k) => k.black === black)
      .map((k) => {
        const mark = marks.get(k.midi)
        const w = black ? BLACK_W : WHITE_W
        const h = black ? BLACK_H : WHITE_H
        return (
          <g
            key={k.midi}
            data-tone={mark?.tone}
            data-role={mark?.art}
            className={clsx(
              'piano-key',
              black ? 'black' : 'white',
              mark?.fade && `fade-${mark.fade}`,
              mark?.sounding && 'lit',
            )}
          >
            {mark && <title>{markTitle(mark)}</title>}
            <rect
              x={k.x}
              y={0}
              width={w}
              height={h}
              rx={2}
              className={clsx('key', black ? 'black' : 'white')}
              style={
                !mark?.sounding && (mark?.tone === 'out' || mark?.art === 'approach')
                  ? { fill: `url(#${hatch})` }
                  : undefined
              }
            />
            {mark?.target && !mark.sounding && <circle cx={k.x + w / 2} cy={h - 20} r={2.5} className="key-target" />}
            {mark?.label && (
              <text x={k.x + w / 2} y={h - 6} className="key-label">
                <KeyName label={mark.label} />
              </text>
            )}
          </g>
        )
      })

  const svg = (
    <svg
      className="piano"
      viewBox={`-1 -1 ${width + 2} ${WHITE_H + 2}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={label}
      style={height ? { width: '100%', height: '100%' } : undefined}
    >
      <defs>
        <pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="4" height="4" className="hatch-bg" />
          <line x1="0" y1="0" x2="0" y2="4" className="hatch-line" />
        </pattern>
      </defs>
      {render(false)}
      {render(true)}
    </svg>
  )
  return height ? (
    <div className="piano-frame" style={{ height }}>
      {svg}
    </div>
  ) : (
    svg
  )
}
