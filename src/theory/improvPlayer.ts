import { arpInBox, arpMidi, patternRoots, type ArpPattern } from './arpeggio'
import { mod } from './notes'
import { nextLineNote, type Direction, type LineNote, type LineStep } from './improvLine'
import {
  KEYBOARD_RANGE,
  NECK_TOP,
  chordCells,
  neckCells,
  nearestCell,
  parseCell,
  triadStrings,
  type ImprovModel,
  type NeckCell,
} from './improvNeck'
import { NECK_FRETS } from './neck'
import type { Chord } from './chords'

function memo<T>(fn: (k: number) => T): (k: number) => T {
  const cache = new Map<number, T>()
  return (k) => {
    if (!cache.has(k)) cache.set(k, fn(k))
    return cache.get(k) as T
  }
}

function lazy<T>(fn: () => T): () => T {
  let value: { v: T } | null = null
  return () => (value ??= { v: fn() }).v
}

const asNote = (c: NeckCell): LineNote => ({ midi: c.midi, cell: c.cell })

// Chord-dependent material (pools, triad shapes, pattern roots) is worked out once per model and
// reused for every scheduled note.
export function createImprovPlayer(model: ImprovModel) {
  const { chords, tuning, neckMode, piano, stringSets } = model.settings

  const chordPcs = memo((k) => new Set(chords[k].tones.map((t) => t.pc)))

  const pool = memo((k): LineNote[] => {
    if (neckMode === 'positions') {
      return [...model.positionFor(k).cells]
        .map((cell) => {
          const [string, fret] = parseCell(cell)
          return { midi: tuning[string] + fret, cell }
        })
        .sort((a, b) => a.midi - b.midi)
    }
    const own = new Set(model.scaleFor(k).tones.map((t) => t.pc))
    return Array.from({ length: KEYBOARD_RANGE[1] - KEYBOARD_RANGE[0] + 2 }, (_, i) => ({
      midi: KEYBOARD_RANGE[0] + i,
    })).filter((n) => own.has(mod(n.midi, 12)))
  })

  const triadLine = memo((k): LineNote[] => {
    const { triad, shapes } = model.triadOf(k)
    if (piano) {
      let bass = KEYBOARD_RANGE[0]
      while (mod(bass, 12) !== triad.root.pc) bass++
      const [, third, fifth] = triad.intervals
      return [
        [0, third, fifth],
        [third, fifth, 12],
        [fifth, 12, 12 + third],
      ].flatMap((inv) => inv.map((iv) => ({ midi: bass + iv })))
    }
    return shapes.flatMap((shape) =>
      shape.strings.map((st, i) => ({ midi: tuning[st] + shape.frets[i], cell: `${st}:${shape.frets[i]}` })),
    )
  })

  const targets = lazy((): Chord[] => (neckMode === 'triads' ? chords.map((_, j) => model.triadOf(j).triad) : chords))

  const positionBox = memo((k) => {
    const pcs = new Set(targets()[k].tones.map((t) => t.pc))
    return pool(k).filter((n) => pcs.has(mod(n.midi, 12)))
  })

  // Triad arpeggios stay on the selected strings: each chord takes the root nearest to the previous
  // one, then the pattern runs on that chord's tones within a few frets of it.
  const triadBoxes = lazy(() => {
    const stringCells = neckCells(tuning, triadStrings(stringSets))
    let center = 5
    let rootFret = 5
    return targets().map((triad) => {
      const cells = chordCells(stringCells, triad)
      const best = cells
        .filter((c) => mod(c.midi, 12) === triad.root.pc && c.fret <= NECK_FRETS - 4)
        .reduce<NeckCell | null>(
          (a, c) =>
            !a ||
            Math.abs(c.fret - center) < Math.abs(a.fret - center) ||
            (Math.abs(c.fret - center) === Math.abs(a.fret - center) && c.string < a.string)
              ? c
              : a,
          null,
        )
      if (best) {
        rootFret = best.fret
        center = best.fret
      }
      const byMidi = new Map<number, NeckCell>()
      for (const c of cells.filter((c) => c.fret >= rootFret - 2 && c.fret <= rootFret + 4)) {
        const seen = byMidi.get(c.midi)
        if (!seen || Math.abs(c.fret - rootFret) < Math.abs(seen.fret - rootFret)) byMidi.set(c.midi, c)
      }
      return [...byMidi.values()].sort((a, b) => a.midi - b.midi).map(asNote)
    })
  })

  const rootCache = new Map<ArpPattern, { roots: number[]; anchors: (NeckCell | null)[] }>()
  const rootsFor = (pattern: ArpPattern) => {
    let found = rootCache.get(pattern)
    if (!found) {
      const roots = patternRoots(
        targets(),
        pattern,
        piano ? KEYBOARD_RANGE[0] : tuning[0],
        piano ? KEYBOARD_RANGE[1] + 7 : NECK_TOP,
      )
      found = { roots, anchors: roots.map((r) => (piano ? null : nearestCell(tuning, r, 5))) }
      rootCache.set(pattern, found)
    }
    return found
  }

  return {
    pool: (i: number) => pool(Math.min(i, chords.length - 1)),
    next(i: number, pattern: ArpPattern, step: number, prev: LineNote | null, dir: Direction, strong: boolean) {
      const k = Math.min(i, chords.length - 1)
      if (pattern.kind === 'inversions') {
        const line = triadLine(k)
        return line.length > 0 ? ({ note: line[step % line.length], dir } satisfies LineStep) : null
      }
      if (pattern.kind === 'line') {
        return nextLineNote(pool(k), chordPcs(k), chords[k].root.pc, step, prev, dir, strong)
      }
      const target = targets()[k]
      if (neckMode === 'positions') {
        const n = arpInBox(positionBox(k), target, pattern, step)
        return n ? { note: n, dir } : null
      }
      if (neckMode === 'triads' && !piano) {
        const n = arpInBox(triadBoxes()[k], target, pattern, step)
        return n ? { note: n, dir } : null
      }
      const { roots, anchors } = rootsFor(pattern)
      const midi = arpMidi(target, roots[k], pattern, step)
      if (midi === null) return null
      if (piano) return { note: { midi }, dir }
      const anchor = anchors[k]
      const cell = nearestCell(tuning, midi, anchor ? anchor.fret + 1 : 5)
      return { note: cell ? asNote(cell) : { midi }, dir }
    },
  }
}

export type ImprovPlayer = ReturnType<typeof createImprovPlayer>
