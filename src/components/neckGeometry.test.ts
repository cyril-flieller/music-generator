import { describe, expect, it } from 'vitest'
import { lineSegments, sectorPath } from './neckGeometry'

describe('sectorPath', () => {
  it('starts every slice at the middle of the dot and closes it there', () => {
    for (const k of [0, 1, 2]) {
      const d = sectorPath(10, 10, 9, k, 3)
      expect(d.startsWith('M10 10L')).toBe(true)
      expect(d.endsWith('Z')).toBe(true)
    }
  })

  it('starts the first slice at the top of the dot', () => {
    expect(sectorPath(10, 10, 9, 0, 2)).toBe('M10 10L10.00 1.00A9 9 0 0 1 10.00 19.00Z')
  })

  it('cuts the dot in slices of the same size, none of them a large arc for two or more triads', () => {
    for (const n of [2, 3]) {
      for (let k = 0; k < n; k++) expect(sectorPath(0, 0, 9, k, n)).toMatch(/A9 9 0 0 1/)
    }
  })
})

describe('lineSegments', () => {
  const project = ({ string, fret }: { string: number; fret: number }) => ({ x: fret * 10, y: string * 10 })

  it('leaves a segment that only one line follows where it is', () => {
    const [s] = lineSegments(
      [
        [
          { string: 0, fret: 0 },
          { string: 0, fret: 1 },
        ],
      ],
      project,
    )
    expect(s).toEqual({ line: 0, x1: 0, y1: 0, x2: 10, y2: 0 })
  })

  it('pushes two lines that share a segment to either side of it, perpendicular to it', () => {
    const shared = [
      { string: 0, fret: 0 },
      { string: 0, fret: 1 },
    ]
    const [a, b] = lineSegments([shared, shared], project, 3)
    expect(a.x1).toBe(0)
    expect(a.x2).toBe(10)
    expect(a.y1).toBeCloseTo(-b.y1)
    expect(Math.abs(a.y1 - b.y1)).toBeCloseTo(3)
    expect(a.y1).toBeCloseTo(a.y2)
    expect(Math.abs(a.y1)).toBeCloseTo(1.5)
  })

  it('offsets two lines that walk the segment in opposite directions to opposite sides too', () => {
    const a = [
      { string: 0, fret: 0 },
      { string: 0, fret: 1 },
    ]
    const b = [
      { string: 0, fret: 1 },
      { string: 0, fret: 0 },
    ]
    const [first, second] = lineSegments([a, b], project, 3)
    expect(first.y1).toBeCloseTo(-1.5)
    expect(second.y1).toBeCloseTo(1.5)
  })

  it('spreads three lines evenly and offsets only the shared part of a line', () => {
    const shared = [
      { string: 0, fret: 0 },
      { string: 0, fret: 1 },
    ]
    const out = lineSegments([shared, shared, [...shared, { string: 1, fret: 1 }]], project, 3)
    expect(out.filter((s) => s.x1 === 0 && s.x2 === 10).map((s) => s.y1)).toEqual([-3, 0, 3])
    const tail = out.find((s) => s.line === 2 && s.y2 === 10)!
    expect(tail.y1).toBeCloseTo(0)
    expect(tail.x1).toBe(10)
    expect(tail.x2).toBe(10)
  })
})
