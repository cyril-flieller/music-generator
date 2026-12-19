import { mod, type SpelledNote } from './notes'

export const GUITAR_TUNING = [40, 45, 50, 55, 59, 64]
export const BASS_TUNING = [28, 33, 38, 43]
export const NECK_FRETS = 15

const MAJOR_PENTA = [0, 2, 4, 7, 9]
const MINOR_PENTA = [0, 3, 5, 7, 10]

// The pentatonic hidden in a mode: its tonic, 5th and the three tones a major or minor pentatonic
// needs. Modes missing one of them (Locrian, harmonic and melodic minor...) have none.
export function pentaOf(scale: SpelledNote[]): SpelledNote[] | null {
  const tonic = scale[0].pc
  const has = (iv: number) => scale.find((t) => mod(t.pc - tonic, 12) === iv)
  for (const shape of [MAJOR_PENTA, MINOR_PENTA]) {
    const tones = shape.map(has)
    if (tones.every((t) => t !== undefined)) return tones
  }
  return null
}

export const pentaQuality = (tones: SpelledNote[]): 'major' | 'minor' =>
  mod(tones[1].pc - tones[0].pc, 12) === 2 ? 'major' : 'minor'

export type PositionSystem = 'pentatonic' | '3nps'

export interface PositionShape {
  number: number
  degree: number
  frets: number[][]
  cells: Set<string>
  minFret: number
  maxFret: number
  wide: boolean
  available: boolean
}

const NOTES_PER_STRING: Record<PositionSystem, number> = { pentatonic: 2, '3nps': 3 }
const MAX_SPAN: Record<PositionSystem, number> = { pentatonic: 4, '3nps': 5 }

export const cellKey = (string: number, fret: number) => `${string}:${fret}`

// One shape per pitch class, numbered from the one with the tonic as the lowest note on the low
// string. Every string takes the next 2 (pentatonic) or 3 (3nps) scale tones up the ladder, so a
// shape is always complete. A shape is only ever moved whole by an octave, never cut to fit.
export function buildPositions(
  orderedPcs: number[],
  tonicPc: number,
  tuning: number[],
  system: PositionSystem,
  limit = NECK_FRETS,
): PositionShape[] {
  const n = NOTES_PER_STRING[system]
  const offsets = orderedPcs.map((pc) => mod(pc - tonicPc, 12)).sort((a, b) => a - b)
  const first = mod(tonicPc - tuning[0], 12)
  const base = tuning[0] + first
  const rungs = tuning.length * n + offsets.length
  const ladder = Array.from(
    { length: rungs },
    (_, i) => base + 12 * Math.floor(i / offsets.length) + offsets[i % offsets.length],
  )
  const fitsNeck = (frets: number[][]) => frets.every((row) => row.every((f) => f >= 0 && f <= limit))

  return offsets.map((_, j0) => {
    const at = (shift: number) =>
      tuning.map((open, s) => ladder.slice(j0 + n * s, j0 + n * s + n).map((midi) => midi - open + shift))
    const shift = [0, -12, 12].find((d) => fitsNeck(at(d)))
    const frets = at(shift ?? 0)
    const flat = frets.flat()
    const minFret = Math.min(...flat)
    const highest = Math.max(...flat)
    const span = highest - minFret
    const available = shift !== undefined && span <= MAX_SPAN[system] + 1
    return {
      number: j0 + 1,
      degree: j0,
      frets,
      cells: new Set(available ? frets.flatMap((row, s) => row.map((f) => cellKey(s, f))) : []),
      minFret,
      maxFret: highest,
      wide: available && span === MAX_SPAN[system] + 1,
      available,
    }
  })
}

const centre = (p: { minFret: number; maxFret: number }) => (p.minFret + p.maxFret) / 2

// The available shape whose fret range sits closest to the target, the lower one on a tie.
export function nearestShape(shapes: PositionShape[], target: { minFret: number; maxFret: number }) {
  return shapes
    .filter((p) => p.available)
    .reduce<PositionShape | null>((best, p) => {
      if (!best) return p
      const d = Math.abs(centre(p) - centre(target))
      const bd = Math.abs(centre(best) - centre(target))
      return d < bd || (d === bd && p.minFret < best.minFret) ? p : best
    }, null)
}

export function positionLabel(p: PositionShape, system: PositionSystem) {
  const name = `${system === 'pentatonic' ? 'Box' : '3NPS'} ${p.number}`
  if (!p.available) return `${name} · unavailable`
  return `${name} · frets ${p.minFret}-${p.maxFret}${p.wide ? ' · wide' : ''}`
}

export interface TriadShape {
  strings: number[]
  frets: number[]
  inversion: number
}

export const STRING_SETS = [
  [0, 1, 2],
  [1, 2, 3],
  [2, 3, 4],
  [3, 4, 5],
]

export function triadShapes(triad: number[], strings: number[], tuning = GUITAR_TUNING, maxFret = NECK_FRETS) {
  const shapes: TriadShape[] = []
  for (let f0 = 0; f0 <= maxFret; f0++) {
    const first = tuning[strings[0]] + f0
    const inversion = triad.indexOf(mod(first, 12))
    if (inversion < 0) continue
    const frets = [f0]
    let prev = first
    for (let k = 1; k < strings.length; k++) {
      const pc = triad[(inversion + k) % triad.length]
      let next = prev + 1
      while (mod(next, 12) !== pc) next++
      frets.push(next - tuning[strings[k]])
      prev = next
    }
    if (frets.some((f) => f < 0 || f > maxFret)) continue
    if (Math.max(...frets) - Math.min(...frets) > 4) continue
    shapes.push({ strings, frets, inversion })
  }
  return shapes
}
