import { describe, expect, it } from 'vitest'
import { lineSegments, ringRadii } from './neckGeometry'

describe('ringRadii', () => {
  it('draws one ring on the edge of the dot for one triad', () => {
    expect(ringRadii(1, 9.5)).toEqual([9.5])
  })

  it('steps the rings inwards for two and three triads, all within the dot', () => {
    const two = ringRadii(2, 9.5)
    const three = ringRadii(3, 9.5)
    expect(two).toEqual([9.5, 7.1])
    expect(three[0]).toBe(9.5)
    expect(three[1]).toBeCloseTo(7.1)
    expect(three[2]).toBeCloseTo(4.7)
    expect(three.every((r) => r <= 9.5 && r > 3)).toBe(true)
  })

  it('stays distinct whatever the count', () => {
    for (const n of [1, 2, 3]) expect(new Set(ringRadii(n, 9.5)).size).toBe(n)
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
