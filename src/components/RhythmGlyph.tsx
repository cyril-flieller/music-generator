import { beamGroups, isTripletStart, type RhythmSymbol } from '../theory/rhythm'
import { clsx } from '../util/clsx'

const STEM = 12
const HEAD_RX = 3.4

function Note({ x, y, symbol, flags }: { x: number; y: number; symbol: RhythmSymbol; flags: boolean }) {
  const { value } = symbol
  const sx = x + 3.1
  return (
    <g>
      <ellipse
        cx={x}
        cy={y}
        rx={value.hollow ? 4 : HEAD_RX}
        ry={value.hollow ? 2.8 : 2.4}
        transform={`rotate(-20 ${x} ${y})`}
        className={clsx('rhythm-head', value.hollow && 'hollow')}
      />
      {value.stem && <line x1={sx} x2={sx} y1={y - 0.5} y2={y - STEM} className="rhythm-stem" />}
      {flags &&
        Array.from({ length: value.flags }, (_, k) => (
          <path key={k} d={`M${sx} ${y - STEM + k * 3.5} q 1 3 4.5 5.5`} className="rhythm-flag" />
        ))}
      {value.dotted && <circle cx={x + 6.5} cy={y} r={1} className="rhythm-dot" />}
    </g>
  )
}

function Rest({ x, y, symbol }: { x: number; y: number; symbol: RhythmSymbol }) {
  const b = symbol.value.beats
  const dot = symbol.value.dotted && <circle cx={x + 7} cy={y - 3} r={1} className="rhythm-dot" />
  if (b >= 2) {
    const whole = b >= 4
    return (
      <g>
        <line x1={x - 5} x2={x + 5} y1={y - 3} y2={y - 3} className="rhythm-stem" />
        <rect x={x - 3.5} y={whole ? y - 3 : y - 5.5} width={7} height={2.5} className="rhythm-dot" />
        {dot}
      </g>
    )
  }
  if (b >= 1) {
    return (
      <g>
        <path d={`M${x - 1} ${y - 9} l3 3.5 l-2.5 3 l3 3.5 q-3.5 -1.2 -1.5 3`} className="rhythm-rest" />
        {dot}
      </g>
    )
  }
  const hooks = b >= 0.5 || symbol.value.triplet ? 1 : 2
  return (
    <g>
      {Array.from({ length: hooks }, (_, k) => (
        <g key={k}>
          <circle cx={x - 1.5 - k * 0.8} cy={y - 5 + k * 3.5} r={1.2} className="rhythm-dot" />
          <path d={`M${x - 1.5 - k * 0.8} ${y - 4.2 + k * 3.5} q 2 0.6 3.5 -1.2`} className="rhythm-flag" />
        </g>
      ))}
      <line
        x1={x + 2}
        x2={x - 0.5 - (hooks - 1) * 0.8}
        y1={y - 6.2}
        y2={y + 3 + (hooks - 1) * 3}
        className="rhythm-stem"
      />
    </g>
  )
}

interface RhythmProps {
  symbols: RhythmSymbol[]
  x: (beat: number) => number
  y: number
  // The length of a felt beat in quarter notes: the flags of a pulse are beamed together.
  pulse?: number
}

export function Rhythm({ symbols, x, y, pulse }: RhythmProps) {
  const groups = beamGroups(symbols, pulse)
  const beamed = new Set(groups.flat())
  const top = y - STEM
  const stemX = (i: number) => x(symbols[i].beat) + 3.1
  return (
    <g className="rhythm">
      {symbols.map((s, i) =>
        s.rest ? (
          <Rest key={i} x={x(s.beat)} y={y} symbol={s} />
        ) : (
          <Note key={i} x={x(s.beat)} y={y} symbol={s} flags={!beamed.has(i)} />
        ),
      )}
      {groups.map((g) => {
        const first = g[0]
        const last = g[g.length - 1]
        return (
          <g key={first}>
            <line x1={stemX(first)} x2={stemX(last)} y1={top} y2={top} className="rhythm-beam" />
            {g.map((i, k) => {
              if (symbols[i].value.flags < 2) return null
              const nextIndex = g[k + 1]
              const pairs = nextIndex !== undefined && symbols[nextIndex].value.flags >= 2
              const prevIndex = g[k - 1]
              const fromPrev = prevIndex !== undefined && symbols[prevIndex].value.flags >= 2
              if (pairs)
                return (
                  <line key={i} x1={stemX(i)} x2={stemX(nextIndex)} y1={top + 3} y2={top + 3} className="rhythm-beam" />
                )
              if (fromPrev) return null
              const dir = nextIndex !== undefined ? 1 : -1
              return (
                <line key={i} x1={stemX(i)} x2={stemX(i) + dir * 4} y1={top + 3} y2={top + 3} className="rhythm-beam" />
              )
            })}
          </g>
        )
      })}
      {symbols.map((s, i) =>
        s.tie && symbols[i + 1] ? (
          <path
            key={`t${i}`}
            d={`M${x(s.beat) + 3} ${y + 3.5} Q ${(x(s.beat) + x(symbols[i + 1].beat)) / 2} ${y + 7.5} ${x(symbols[i + 1].beat) - 5.5} ${y + 3.5}`}
            className="rhythm-tie"
          />
        ) : null,
      )}
      {symbols.map((s, i) =>
        isTripletStart(s) ? (
          <text key={`3${i}`} x={(x(s.beat) + x(s.beat + 2 / 3)) / 2 + 3} y={top - 3} className="rhythm-triplet">
            3
          </text>
        ) : null,
      )}
    </g>
  )
}
