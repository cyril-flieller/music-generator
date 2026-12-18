import { describe, expect, it } from 'vitest'
import { nextLineNote, type Direction, type LineNote, type LineStep } from './improvLine'

const C_MAJOR = [0, 2, 4, 5, 7, 9, 11]
const pool: LineNote[] = Array.from({ length: 25 }, (_, k) => ({ midi: 48 + k })).filter((n) =>
  C_MAJOR.includes(n.midi % 12),
)

function walk(chordPcs: number[], rootPc: number, steps: number, start: LineNote | null = null) {
  let prev = start
  let dir: Direction = 1
  const out: number[] = []
  for (let step = 0; step < steps; step++) {
    const r: LineStep = nextLineNote(pool, new Set(chordPcs), rootPc, step, prev, dir)!
    prev = r.note
    dir = r.dir
    out.push(r.note.midi)
  }
  return out
}

describe('nextLineNote', () => {
  it('starts on the chord root', () => {
    expect(walk([0, 4, 7], 0, 1)).toEqual([48])
  })

  it('lands on a chord tone on beats 1 and 3 and moves by scale steps in between', () => {
    const line = walk([7, 11, 2], 7, 8, { midi: 52 })
    expect([7, 11, 2]).toContain(line[0] % 12)
    expect([7, 11, 2]).toContain(line[4] % 12)
    for (const k of [1, 2, 3, 5, 6, 7]) {
      const a = pool.findIndex((n) => n.midi === line[k - 1])
      const b = pool.findIndex((n) => n.midi === line[k])
      expect(Math.abs(a - b)).toBe(1)
    }
  })

  it('turns around at the edge of the range', () => {
    const top = pool[pool.length - 1]
    const r = nextLineNote(pool, new Set([5]), 5, 1, top, 1)!
    expect(r.dir).toBe(-1)
    expect(r.note.midi).toBeLessThan(top.midi)
  })
})
