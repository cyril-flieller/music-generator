import type { Chord } from '../theory/chords'
import { mod } from '../theory/notes'

const LOW = 53
const HIGH = 66

function closeVoicing(pcs: number[], bassMidi: number): number[] {
  const out = [bassMidi]
  for (const pc of pcs.slice(1)) {
    let n = out[out.length - 1] + 1
    while (mod(n, 12) !== pc) n++
    out.push(n)
  }
  return out
}

export interface PianoVoicing {
  notes: number[]
  label: string
}

const INVERSION_NAMES = ['Root position', '1st inversion', '2nd inversion', '3rd inversion', '4th inversion']

export function pianoVoicings(chord: Chord): PianoVoicing[] {
  const pcs = chord.tones.map((t) => t.pc)
  const out: PianoVoicing[] = []
  for (let inv = 0; inv < pcs.length; inv++) {
    const rotated = [...pcs.slice(inv), ...pcs.slice(0, inv)]
    const basses = Array.from({ length: HIGH - LOW + 1 }, (_, k) => LOW + k).filter((m) => mod(m, 12) === rotated[0])
    basses.forEach((bass, k) =>
      out.push({
        notes: closeVoicing(rotated, bass),
        label: `${INVERSION_NAMES[inv]}${basses.length > 1 ? (k === 0 ? ', low' : ', high') : ''}`,
      }),
    )
  }
  let low = 36
  while (mod(low, 12) !== pcs[0]) low++
  let upper = 55
  while (mod(upper, 12) !== pcs[1]) upper++
  out.push({ notes: [low, ...closeVoicing(pcs.slice(1), upper)], label: 'Spread (root in the left hand)' })
  if (pcs.length >= 4) {
    for (const v of out.filter((x) => !x.label.startsWith('Spread')).slice(0, pcs.length)) {
      const sorted = [...v.notes].sort((x, y) => x - y)
      const dropped = sorted[sorted.length - 2] - 12
      if (dropped < 40) continue
      const notes = [dropped, ...sorted.filter((_, i) => i !== sorted.length - 2)].sort((x, y) => x - y)
      if (!out.some((o) => o.notes.join() === notes.join()))
        out.push({ notes, label: `Drop 2 (${v.label.toLowerCase()})` })
    }
  }
  return out
}

const isClose = (v: PianoVoicing) => !v.label.startsWith('Spread') && !v.label.startsWith('Drop')

const nearest = (n: number, set: number[]) => Math.min(...set.map((m) => Math.abs(m - n)))

function movement(prev: number[], next: number[]): number {
  return next.reduce((s, n) => s + nearest(n, prev), 0) + prev.reduce((s, n) => s + nearest(n, next), 0)
}

export function voicePiano(chords: Chord[], forced: (number | undefined)[] = []): number[][] {
  const voicings: number[][] = []
  for (const [i, chord] of chords.entries()) {
    const prev = voicings[voicings.length - 1]
    const options = pianoVoicings(chord)
    const pick = forced[i]
    if (pick !== undefined && options.length > 0) {
      voicings.push(options[((pick % options.length) + options.length) % options.length].notes)
      continue
    }
    if (!prev) {
      const rootPos = chord.tones.map((t) => t.pc)
      let bass = 60
      while (mod(bass, 12) !== rootPos[0]) bass--
      voicings.push(closeVoicing(rootPos, bass < LOW ? bass + 12 : bass))
      continue
    }
    const scored = options
      .filter(isClose)
      .map(({ notes: v }) => ({ v, cost: movement(prev, v) + Math.abs(v[0] - 58) * 0.05 }))
    scored.sort((a, b) => a.cost - b.cost)
    voicings.push(scored[0].v)
  }
  return voicings
}

export function keyboardRange(voicings: number[][]): [number, number] {
  const all = voicings.flat()
  if (all.length === 0) return [48, 71]
  const lo = Math.floor(Math.min(...all) / 12) * 12
  const hi = Math.max(Math.ceil((Math.max(...all) + 1) / 12) * 12 - 1, lo + 23)
  return [lo, hi]
}
