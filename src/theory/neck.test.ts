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

  it('starts on the tonic and moves boxes past the last fret down an octave', () => {
    const scale = scaleOf('D', 'major-0')
    const tones = pentatonic(scale, buildChord(scale, 0))!
    const all = positions(
      new Set(tones.map((t) => t.pc)),
      positionAnchors(scale, buildChord(scale, 0)),
      undefined,
      scale[0].pc,
    )
    expect(all.map((p) => p.start)).toEqual([10, 12, 2, 5, 7])
    expect([...all[0].notes].sort()).toEqual(
      ['0:10', '0:12', '1:9', '1:12', '2:9', '2:12', '3:9', '3:11', '4:10', '4:12', '5:10', '5:12'].sort(),
    )
  })

  it('covers every string with a playable span in every position', () => {
    for (const mode of ALL_MODES) {
      for (const key of ['C', 'D', 'F#', 'Bb']) {
        const scale = scaleOf(key, mode.id)
        const anchors = positionAnchors(scale, buildChord(scale, 0))
        const penta = pentatonic(scale, buildChord(scale, 0))
        const sets = [scale, ...(penta ? [penta] : [])].map((tones) => new Set(tones.map((t) => t.pc)))
        for (const p of sets.flatMap((pcs) => positions(pcs, anchors, undefined, scale[0].pc))) {
          const cells = [...p.notes].map((c) => c.split(':').map(Number))
          expect(new Set(cells.map(([s]) => s)).size, `${key} ${mode.id} @${p.start}`).toBe(6)
          const frets = cells.map(([, f]) => f)
          expect(Math.max(...frets) - Math.min(...frets)).toBeLessThanOrEqual(5)
          expect(Math.max(...frets)).toBeLessThanOrEqual(15)
        }
      }
    }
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
