import type { Chord } from '../theory/chords'
import { GUITAR_TUNING } from '../theory/neck'
import { midiName, mod } from '../theory/notes'

export const TUNINGS: Record<string, { name: string; notes: number[] }> = {
  standard: { name: 'Standard (EADGBE)', notes: GUITAR_TUNING },
  dropD: { name: 'Drop D (DADGBE)', notes: [38, 45, 50, 55, 59, 64] },
  halfDown: { name: 'Half step down (E♭)', notes: [39, 44, 49, 54, 58, 63] },
  dStandard: { name: 'D standard (DGCFAD)', notes: [38, 43, 48, 53, 57, 62] },
  dropC: { name: 'Drop C (CGCFAD)', notes: [36, 43, 48, 53, 57, 62] },
  dadgad: { name: 'DADGAD', notes: [38, 45, 50, 55, 57, 62] },
  openD: { name: 'Open D (DADF♯AD)', notes: [38, 45, 50, 54, 57, 62] },
  openG: { name: 'Open G (DGDGBD)', notes: [38, 43, 50, 55, 59, 62] },
  openE: { name: 'Open E (EBEG♯BE)', notes: [40, 47, 52, 56, 59, 64] },
  openC: { name: 'Open C (CGCGCE)', notes: [36, 43, 48, 55, 60, 64] },
}

export const stringNames = (tuning: number[]) => tuning.map((midi) => midiName(midi))

const MAX_POSITION = 12
const CANDIDATES_PER_CHORD = 12

export interface GuitarShape {
  frets: (number | null)[]
  score: number
  tuning: number[]
}

export interface ShapeNote {
  string: number
  fret: number
  midi: number
}

// The sounding notes of a shape, lowest string first. That is not always lowest pitch first.
export const shapeNotes = (shape: GuitarShape): ShapeNote[] =>
  shape.frets.flatMap((fret, string) => (fret === null ? [] : [{ string, fret, midi: shape.tuning[string] + fret }]))

export const shapeMidi = (shape: GuitarShape) => shapeNotes(shape).map((n) => n.midi)

export const frettedOf = (frets: (number | null)[]) => frets.filter((f): f is number => f !== null && f > 0)

function fingersNeeded(frets: (number | null)[]): number {
  const fretted = frettedOf(frets)
  if (fretted.length === 0) return 0
  const hasOpen = frets.some((f) => f === 0)
  const min = Math.min(...fretted)
  const atMin = fretted.filter((f) => f === min).length
  if (hasOpen || atMin < 2) return fretted.length
  return 1 + fretted.length - atMin
}

export function evaluate(chord: Chord, frets: (number | null)[], relaxed: boolean, tuning: number[]): number | null {
  const first = frets.findIndex((f) => f !== null)
  if (first < 0 || frets.slice(first).some((f) => f === null)) return null
  const sounding = frets.length - first
  if (sounding < (relaxed ? 3 : 4)) return null
  if (mod(tuning[first] + (frets[first] as number), 12) !== chord.root.pc) return null

  const present = new Set(frets.flatMap((f, s) => (f === null ? [] : [mod(tuning[s] + f, 12)])))
  const fifth = chord.tones[2]
  const fifthOptional = relaxed || (chord.tones.length > 3 && chord.intervals[2] === 7)
  const required = chord.tones.filter((t) => t !== fifth || !fifthOptional)
  if (!required.every((t) => present.has(t.pc))) return null

  const fingers = fingersNeeded(frets)
  if (fingers > 4) return null
  const maxFret = Math.max(0, ...frettedOf(frets))
  const missingFifth = present.has(fifth.pc) ? 0 : 1
  return maxFret + (frets.length - sounding) * 1.5 + fingers * 0.3 + missingFifth
}

const shapeCache = new Map<string, GuitarShape[]>()

export function findShapes(chord: Chord, tuning: number[] = GUITAR_TUNING): GuitarShape[] {
  const key = `${chord.type}:${chord.symbol}|${tuning.join(',')}`
  let shapes = shapeCache.get(key)
  if (!shapes) {
    const strict = searchShapes(chord, false, tuning)
    shapes = strict.length > 0 ? strict : searchShapes(chord, true, tuning)
    shapeCache.set(key, shapes)
  }
  return shapes
}

function searchShapes(chord: Chord, relaxed: boolean, tuning: number[]): GuitarShape[] {
  const pcs = new Set(chord.tones.map((t) => t.pc))
  const minSounding = relaxed ? 3 : 4
  const lastStart = tuning.length - minSounding
  const seen = new Map<string, GuitarShape>()

  for (let pos = 1; pos <= MAX_POSITION; pos++) {
    const allowed = pos <= 4 ? [0, pos, pos + 1, pos + 2, pos + 3] : [pos, pos + 1, pos + 2, pos + 3]
    const options = tuning.map((open) => allowed.filter((f) => pcs.has(mod(open + f, 12))))
    const acc: (number | null)[] = tuning.map(() => null)
    const walk = (s: number) => {
      if (s === tuning.length) {
        const score = evaluate(chord, acc, relaxed, tuning)
        const key = acc.join(',')
        if (score !== null && !seen.has(key)) seen.set(key, { frets: [...acc], score, tuning })
        return
      }
      for (const f of options[s]) {
        acc[s] = f
        walk(s + 1)
      }
    }
    // Highest first string first: the unpruned walk emitted those shapes first, and score ties keep that order.
    for (let first = lastStart; first >= 0; first--) {
      for (const f of options[first]) {
        if (mod(tuning[first] + f, 12) !== chord.root.pc) continue
        acc[first] = f
        walk(first + 1)
      }
      acc[first] = null
    }
  }
  return [...seen.values()].sort((a, b) => a.score - b.score).slice(0, CANDIDATES_PER_CHORD)
}

const centroid = (shape: GuitarShape) => {
  const fretted = frettedOf(shape.frets)
  return fretted.length ? fretted.reduce((a, b) => a + b, 0) / fretted.length : 0
}

export function voiceGuitar(
  chords: Chord[],
  forced: (number | undefined)[] = [],
  tuning: number[] = GUITAR_TUNING,
): (GuitarShape | null)[] {
  const options = chords.map((c, i) => {
    const all = findShapes(c, tuning)
    const pick = forced[i]
    return pick === undefined || all.length === 0 ? all : [all[mod(pick, all.length)]]
  })
  if (options.length === 0) return []
  if (options.some((o) => o.length === 0)) {
    return options.map((o) => o[0] ?? null)
  }
  const cost: number[][] = [options[0].map((s) => s.score)]
  const back: number[][] = [options[0].map(() => -1)]
  for (let i = 1; i < options.length; i++) {
    cost.push([])
    back.push([])
    options[i].forEach((shape, j) => {
      let best = Infinity
      let arg = 0
      options[i - 1].forEach((prev, k) => {
        const c = cost[i - 1][k] + Math.abs(centroid(prev) - centroid(shape)) * 0.5
        if (c < best) {
          best = c
          arg = k
        }
      })
      cost[i][j] = best + shape.score
      back[i][j] = arg
    })
  }
  const last = cost.length - 1
  let j = cost[last].indexOf(Math.min(...cost[last]))
  const result: GuitarShape[] = []
  for (let i = last; i >= 0; i--) {
    result.unshift(options[i][j])
    j = back[i][j]
  }
  return result
}
