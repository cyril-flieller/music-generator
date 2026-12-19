import { mod } from '../theory/notes'

const WHITE_W = 16
const WHITE_H = 70
const BLACK_W = 10
const BLACK_H = 44
const BLACK = new Set([1, 3, 6, 8, 10])

export interface KeyMark {
  role: string
  label?: string
  sounding?: boolean
  target?: boolean
}

interface Props {
  marks: Map<number, KeyMark>
  range: [number, number]
  label: string
  height?: number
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
  const render = (black: boolean) =>
    keys
      .filter((k) => k.black === black)
      .map((k) => {
        const mark = marks.get(k.midi)
        const w = black ? BLACK_W : WHITE_W
        const h = black ? BLACK_H : WHITE_H
        const dark = black || (mark !== undefined && mark.role !== 'scale')
        return (
          <g key={k.midi}>
            <rect
              x={k.x}
              y={0}
              width={w}
              height={h}
              rx={2}
              className={`key ${black ? 'black' : 'white'} ${mark ? `role-${mark.role}` : ''} ${mark?.sounding ? 'sounding' : ''}`}
            />
            {mark?.sounding && <rect x={k.x} y={0} width={w} height={h} rx={2} className="key-shade" />}
            {mark?.target && !mark.sounding && (
              <circle cx={k.x + w / 2} cy={h - 20} r={2.5} className={`key-target ${dark ? 'on-dark' : ''}`} />
            )}
            {mark?.sounding && (
              <circle cx={k.x + w / 2} cy={h - 20} r={3.2} className={`key-press ${dark ? 'on-dark' : ''}`} />
            )}
            {mark?.label && (
              <text x={k.x + w / 2} y={h - 6} className={`key-label ${mark.role === 'scale' ? 'on-scale' : ''}`}>
                {mark.label}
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
