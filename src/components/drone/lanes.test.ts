import { describe, expect, it } from 'vitest'
import type { Tone } from '../../display/tones'
import { buildLanes, holdsIn } from './lanes'

// Four chords of one bar each, then of unequal length.
const EVEN = [4, 4, 4, 4]

describe('buildLanes', () => {
  it('merges consecutive chords that keep the same note on a voice into one hold', () => {
    const voicings = [
      [67, 64, 52, 45],
      [65, 64, 52, 45],
      [67, 64, 52, 43],
      [67, 59, 52, 43],
    ]
    const lanes = buildLanes(voicings, EVEN, () => 's1')
    expect(lanes).toHaveLength(4)
    expect(lanes[0].map((h) => [h.midi, h.from, h.to])).toEqual([
      [67, 0, 0],
      [65, 1, 1],
      [67, 2, 3],
    ])
    expect(lanes[2].map((h) => [h.midi, h.from, h.to, h.beats])).toEqual([[52, 0, 3, 16]])
    expect(lanes[3].map((h) => [h.midi, h.from, h.to])).toEqual([
      [45, 0, 1],
      [43, 2, 3],
    ])
  })

  it('does not merge the same note when another one sits between', () => {
    const lanes = buildLanes([[60], [62], [60]], [4, 4, 4], () => 's1')
    expect(lanes[0]).toHaveLength(3)
  })

  it('takes the width of a hold from the real chord lengths', () => {
    const lanes = buildLanes([[60], [60], [64]], [2, 6, 8], () => 's1')
    expect(lanes[0].map((h) => h.beats)).toEqual([8, 8])
  })

  it('changes the color inside a hold without splitting the note', () => {
    const tones: Tone[] = ['s1', 's5', 's5', 's3']
    const lanes = buildLanes([[48], [48], [48], [48]], [4, 2, 2, 8], (_midi, chord) => tones[chord])
    expect(lanes[0]).toHaveLength(1)
    expect(lanes[0][0].spans).toEqual([
      { tone: 's1', from: 0, to: 0, beats: 4 },
      { tone: 's5', from: 1, to: 2, beats: 4 },
      { tone: 's3', from: 3, to: 3, beats: 8 },
    ])
  })

  it('asks for the tone of every chord a note is held under', () => {
    const asked: [number, number][] = []
    buildLanes([[48], [48]], [4, 4], (midi, chord) => {
      asked.push([midi, chord])
      return 'scale'
    })
    expect(asked).toEqual([
      [48, 0],
      [48, 1],
    ])
  })

  it('is empty without chords', () => {
    expect(buildLanes([], [], () => 's1')).toEqual([])
  })
})

describe('holdsIn', () => {
  const tone = (n: number): Tone => (n < 2 ? 's1' : 's3')
  const voicings = [[60], [60], [60], [62], [62], [64]]
  const [holds] = buildLanes(voicings, [4, 4, 4, 4, 4, 4], (_, i) => tone(i))

  it('keeps the holds that touch the chords, cut to them', () => {
    const row = holdsIn(holds, 2, 4)
    expect(row.map((h) => [h.hold.midi, h.from, h.to, h.cont])).toEqual([
      [60, 2, 2, true],
      [62, 3, 4, false],
    ])
  })

  it('cuts the color spans with the hold', () => {
    const [first] = holdsIn(holds, 1, 4)
    expect(first.spans.map((s) => [s.tone, s.from, s.to])).toEqual([
      ['s1', 1, 1],
      ['s3', 2, 2],
    ])
  })

  it('keeps a hold whole when the row holds all of it', () => {
    const [only] = holdsIn(holds, 0, 5)
    expect(only).toMatchObject({ from: 0, to: 2, cont: false })
    expect(only.hold).toBe(holds[0])
  })
})
