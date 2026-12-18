import { describe, expect, it } from 'vitest'
import { scaleOf } from '../test/helpers'
import { buildChord } from './chords'
import { STRING_SETS, pentatonic, positionAnchors, positions, triadShapes } from './neck'
import { noteName } from './notes'
import { ALL_MODES } from './scales'

describe('neck', () => {
  it('finds the classic minor pentatonic boxes', () => {
    const scale = scaleOf('A', 'major-5')
    const tones = pentatonic(scale, buildChord(scale, 0))!
    expect(tones.map(noteName).join(' ')).toBe('A C D E G')
    const pcs = new Set(tones.map((t) => t.pc))
    const all = positions(pcs, positionAnchors(scale, buildChord(scale, 0)))
    expect(all).toHaveLength(5)
    const box1 = all.find((p) => p.start === 5)!
    expect([...box1.notes].sort()).toEqual(
      ['0:5', '0:8', '1:5', '1:7', '2:5', '2:7', '3:5', '3:7', '4:5', '4:8', '5:5', '5:8'].sort(),
    )
  })

  it('has 5 positions for 7-note scales too', () => {
    for (const mode of ALL_MODES) {
      const scale = scaleOf('C', mode.id)
      const all = positions(new Set(scale.map((t) => t.pc)), positionAnchors(scale, buildChord(scale, 0)))
      expect(all).toHaveLength(5)
    }
  })

  it('has no pentatonic for diminished or augmented tonics', () => {
    const scale = scaleOf('B', 'major-6')
    expect(pentatonic(scale, buildChord(scale, 0))).toBeNull()
  })

  it('builds close triads on string sets', () => {
    const c = buildChord(scaleOf('C', 'major-0'), 0)
    const shapes = triadShapes(
      c.tones.map((t) => t.pc),
      STRING_SETS[3],
    )
    expect(shapes.map((s) => s.frets.join('-'))).toContain('5-5-3')
    expect(shapes.every((s) => [0, 1, 2].includes(s.inversion))).toBe(true)
  })
})
