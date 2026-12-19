import { describe, expect, it } from 'vitest'
import { scaleOf } from '../test/helpers'
import { ARP_PATTERNS, arpInBox, arpMidi, patternRoots, randomPattern, stackInterval, voiceLedRoots } from './arpeggio'
import { buildChord } from './chords'

const scale = scaleOf('C', 'major-0')
const C = buildChord(scale, 0, 'triad')
const F = buildChord(scale, 3, 'triad')
const G = buildChord(scale, 4, 'triad')
const G7 = buildChord(scale, 4, '7')
const Cadd9 = buildChord(scale, 0, 'add9')

const play = (chord = C, id: string, root = 48) =>
  ARP_PATTERNS[id].steps!(3).map((_, k) => arpMidi(chord, root, ARP_PATTERNS[id], k))

describe('arpeggio patterns', () => {
  it('builds every pattern for triads and seventh chords', () => {
    for (const [id, a] of Object.entries(ARP_PATTERNS)) {
      if (!a.steps) continue
      for (const n of [3, 4]) {
        const steps = a.steps(n)
        expect(steps.length, id).toBeGreaterThan(1)
        for (const st of steps) expect(st, id).toBeGreaterThanOrEqual(0)
        for (const st of steps) expect(st, id).toBeLessThanOrEqual(2 * n + 2)
      }
    }
  })

  it('writes sequences and broken thirds the usual way', () => {
    expect(ARP_PATTERNS.groups3.steps!(3)).toEqual([0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5])
    expect(ARP_PATTERNS.groups3Down.steps!(3)).toEqual([5, 4, 3, 4, 3, 2, 3, 2, 1, 2, 1, 0])
    expect(ARP_PATTERNS.thirds.steps!(3)).toEqual([0, 2, 1, 3, 2, 4])
    expect(ARP_PATTERNS.converge.steps!(3)).toEqual([0, 3, 1, 2])
  })

  it('stacks chord tones across octaves, extensions folded into the octave', () => {
    expect([-1, 0, 1, 2, 3, 4].map((s) => stackInterval(C, s))).toEqual([-5, 0, 4, 7, 12, 16])
    expect([0, 1, 2, 3, 4].map((s) => stackInterval(Cadd9, s))).toEqual([0, 2, 4, 7, 12])
  })

  it('plays triad patterns from the root', () => {
    expect(play(C, 'up')).toEqual([48, 52, 55, 60])
    expect(play(C, 'alberti').slice(0, 4)).toEqual([48, 55, 52, 55])
    expect(play(C, 'open')).toEqual([48, 55, 64, 55])
  })

  it('climbs through every tone of a seventh chord', () => {
    const steps = ARP_PATTERNS.up.steps!(4)
    expect(steps.map((_, k) => arpMidi(G7, 43, ARP_PATTERNS.up, k))).toEqual([43, 47, 50, 53, 55])
  })

  it('leaves the line and inversion modes to the caller', () => {
    expect(arpMidi(C, 48, ARP_PATTERNS.inversions, 0)).toBeNull()
    expect(arpMidi(C, 48, ARP_PATTERNS.line, 0)).toBeNull()
  })

  it('keeps roots close from chord to chord inside the range', () => {
    expect(voiceLedRoots([C, F, G, C], 45, 57, 48)).toEqual([48, 53, 55, 48])
    for (const r of patternRoots([C, F, G], ARP_PATTERNS.twoOctaves, 40, 79)) expect(r + 24).toBeLessThanOrEqual(79)
  })

  it('stays inside a box of chord tones', () => {
    const box = [43, 48, 52, 55, 60, 64, 67].map((midi) => ({ midi }))
    const notes = Array.from({ length: 12 }, (_, k) => arpInBox(box, C, ARP_PATTERNS.twoOctaves, k)!.midi)
    expect(notes[0]).toBe(48)
    expect(Math.max(...notes)).toBeLessThanOrEqual(67)
  })
})

describe('random pattern', () => {
  it('never repeats the previous arpeggio and only picks real patterns', () => {
    let prev: string | null = null
    for (let k = 0; k < 200; k++) {
      const next = randomPattern(prev)
      expect(next).not.toBe(prev)
      expect(ARP_PATTERNS[next].kind).toBe('pattern')
      prev = next
    }
  })
})
