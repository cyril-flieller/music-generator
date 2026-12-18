import { roleOfPc, toneOfPc, type Chord } from '../theory/chords'
import { noteName } from '../theory/notes'
import type { GuitarShape } from '../voicing/guitar'

const FRETS = 5
const STRING_GAP = 18
const FRET_GAP = 22
const LEFT = 26
const TOP = 26

interface Props {
  chord: Chord
  shape: GuitarShape | null
}

export function GuitarDiagram({ chord, shape }: Props) {
  if (!shape) return <p className="no-shape">No playable shape found</p>
  const fretted = shape.frets.filter((f): f is number => f !== null && f > 0)
  const maxFret = fretted.length ? Math.max(...fretted) : 0
  const base = maxFret <= FRETS ? 1 : Math.min(...fretted)
  const width = LEFT * 2 + STRING_GAP * 5
  const height = TOP + FRET_GAP * FRETS + 10
  const sx = (s: number) => LEFT + s * STRING_GAP
  const minFret = fretted.length ? Math.min(...fretted) : 0
  const barreStrings = shape.frets.flatMap((f, s) => (f === minFret ? [s] : []))
  const barre = !shape.frets.includes(0) && barreStrings.length >= 2 ? barreStrings : null

  return (
    <svg className="guitar" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${chord.symbol} on guitar`}>
      {base === 1 ? (
        <rect x={sx(0)} y={TOP - 3} width={STRING_GAP * 5} height={4} className="nut" />
      ) : (
        <text x={LEFT - 8} y={TOP + FRET_GAP / 2 + 4} className="fret-number">
          {base}
        </text>
      )}
      {Array.from({ length: FRETS + 1 }, (_, i) => (
        <line key={`f${i}`} x1={sx(0)} x2={sx(5)} y1={TOP + i * FRET_GAP} y2={TOP + i * FRET_GAP} className="fret" />
      ))}
      {shape.tuning.map((_, s) => (
        <line key={`s${s}`} x1={sx(s)} x2={sx(s)} y1={TOP} y2={TOP + FRETS * FRET_GAP} className="string" />
      ))}
      {barre && (
        <rect
          x={sx(barre[0]) - 8}
          y={TOP + (minFret - base + 0.5) * FRET_GAP - 8}
          width={sx(5) - sx(barre[0]) + 16}
          height={16}
          rx={8}
          className="barre"
        />
      )}
      {shape.frets.map((f, s) => {
        if (f === null)
          return (
            <text key={s} x={sx(s)} y={TOP - 9} className="marker">
              ×
            </text>
          )
        const midi = shape.tuning[s] + f
        const role = roleOfPc(chord, midi)
        const tone = toneOfPc(chord, midi)
        if (f === 0)
          return (
            <circle key={s} cx={sx(s)} cy={TOP - 13} r={5} className={`open role-${role}`}>
              <title>{tone && noteName(tone)}</title>
            </circle>
          )
        const cy = TOP + (f - base + 0.5) * FRET_GAP
        return (
          <g key={s}>
            <circle cx={sx(s)} cy={cy} r={8} className={`dot role-${role}`} />
            <text x={sx(s)} y={cy + 3.5} className="dot-label">
              {tone && noteName(tone)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
