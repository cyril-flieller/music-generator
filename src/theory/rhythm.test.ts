import { describe, expect, it } from 'vitest'
import { beamGroups, notate } from './rhythm'

const T = 1 / 3
const write = (events: [number, number][], length = 4, offset = 0) =>
  notate(
    events.map(([beat, beats]) => ({ beat, beats })),
    length,
    offset,
  ).map((s) => `${s.rest ? 'r' : ''}${+s.value.beats.toFixed(3)}${s.tie ? '~' : ''}`)

describe('rhythm notation', () => {
  it('writes a held chord as whole notes, tied across bars', () => {
    expect(write([[0, 4]])).toEqual(['4'])
    expect(write([[0, 8]], 8)).toEqual(['4~', '4'])
    expect(write([[0, 2]], 2)).toEqual(['2'])
  })

  it('writes short stabs as eighths followed by rests', () => {
    expect(write([0, 1, 2, 3].map((b) => [b, 0.5]))).toEqual([
      '0.5',
      'r0.5',
      '0.5',
      'r0.5',
      '0.5',
      'r0.5',
      '0.5',
      'r0.5',
    ])
  })

  it('keeps the rests on the beat structure', () => {
    expect(
      write([
        [0, 0.6],
        [1.5, 0.5],
      ]),
    ).toEqual(['0.5', 'r0.5', 'r0.5', '0.5', 'r2'])
  })

  it('never hides the middle of the bar, but allows the classic syncopations', () => {
    expect(
      write([
        [0, 1],
        [1, 2],
        [3, 1],
      ]),
    ).toEqual(['1', '2', '1'])
    expect(
      write([
        [0, 1.5],
        [1.5, 1.5],
        [3, 1],
      ]),
    ).toEqual(['1.5', '0.5~', '1', '1'])
    expect(
      write([
        [0, 1.5],
        [1.5, 0.5],
        [2, 2],
      ]),
    ).toEqual(['1.5', '0.5', '2'])
  })

  it('places bar lines from the top of the progression, not from each chord', () => {
    expect(write([[0, 2]], 2, 2)).toEqual(['2'])
    expect(write([[0, 3]], 3, 3)).toEqual(['1~', '2'])
    expect(write([[0, 1]], 2, 2)).toEqual(['1', 'r1'])
  })

  it('beams eighths inside each beat', () => {
    const s = notate(
      Array.from({ length: 8 }, (_, k) => ({ beat: k / 2, beats: 0.45 })),
      4,
    )
    expect(s.every((x) => x.value.beats === 0.5 && !x.rest)).toBe(true)
    expect(beamGroups(s)).toEqual([
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
    ])
  })

  it('writes triplet arpeggios as beamed triplet eighths', () => {
    const s = notate(
      Array.from({ length: 12 }, (_, k) => ({ beat: k * T, beats: T })),
      4,
    )
    expect(s).toHaveLength(12)
    expect(s.every((x) => x.value.triplet && !x.rest)).toBe(true)
    expect(beamGroups(s).map((g) => g.length)).toEqual([3, 3, 3, 3])
  })
})
