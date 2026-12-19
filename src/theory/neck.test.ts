import { describe, expect, it } from 'vitest'
import { scaleOf } from '../test/helpers'
import { buildChord } from './chords'
import {
  BASS_TUNING,
  GUITAR_TUNING,
  STRING_SETS,
  buildPositions,
  nearestShape,
  pentaOf,
  positionLabel,
  triadShapes,
  type PositionShape,
} from './neck'
import { mod, noteName, parseNote, type SpelledNote } from './notes'
import { ALL_MODES } from './scales'

const DROP_D = [38, 45, 50, 55, 59, 64]
const DADGAD = [38, 45, 50, 55, 57, 62]
const OPEN_G = [38, 43, 50, 55, 59, 62]
const KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']

const pcsOf = (tones: SpelledNote[]) => tones.map((t) => t.pc)
const rows = (p: PositionShape) => p.frets.map((r) => r.join(',')).join(' | ')
const box = (key: string, mode: string, system: 'pentatonic' | '3nps', tuning = GUITAR_TUNING, max?: number) => {
  const scale = scaleOf(key, mode)
  const tones = system === 'pentatonic' ? pentaOf(scale)! : scale
  return buildPositions(pcsOf(tones), scale[0].pc, tuning, system, max)
}

describe('pentaOf', () => {
  it('keeps the pentatonic of the modes that contain one', () => {
    const minor = scaleOf('A', 'major-5')
    expect(pentaOf(minor)!.map(noteName).join(' ')).toBe('A C D E G')
    const major = scaleOf('C', 'major-0')
    expect(pentaOf(major)!.map(noteName).join(' ')).toBe('C D E G A')
    for (const index of [0, 3, 4]) expect(pentaOf(scaleOf('C', `major-${index}`)), `major-${index}`).not.toBeNull()
    for (const index of [1, 2, 5]) expect(pentaOf(scaleOf('C', `major-${index}`)), `major-${index}`).not.toBeNull()
  })

  it('has none for Locrian, harmonic minor, melodic minor and Phrygian dominant', () => {
    for (const id of ['major-6', 'harmonic-0', 'harmonic-4', 'melodic-0']) {
      expect(pentaOf(scaleOf('C', id)), id).toBeNull()
    }
  })

  it('follows the interval rule on every mode, in the key of every tonic', () => {
    for (const mode of ALL_MODES) {
      const ivs = new Set(mode.intervals)
      const expected = [
        [0, 2, 4, 7, 9],
        [0, 3, 5, 7, 10],
      ].find((p) => p.every((iv) => ivs.has(iv)))
      const tones = pentaOf(scaleOf('F#', mode.id))
      expect(tones === null, mode.id).toBe(!expected)
      if (expected) expect(tones!.map((t) => mod(t.pc - 6, 12))).toEqual(expected)
    }
  })
})

describe('buildPositions', () => {
  it('pins the A minor pentatonic boxes', () => {
    expect(box('A', 'major-5', 'pentatonic').map(rows)).toEqual([
      '5,8 | 5,7 | 5,7 | 5,7 | 5,8 | 5,8',
      '8,10 | 7,10 | 7,10 | 7,9 | 8,10 | 8,10',
      '10,12 | 10,12 | 10,12 | 9,12 | 10,13 | 10,12',
      '12,15 | 12,15 | 12,14 | 12,14 | 13,15 | 12,15',
      '3,5 | 3,5 | 2,5 | 2,5 | 3,5 | 3,5',
    ])
  })

  it('moves E major pentatonic box 1 up whole instead of cutting its low strings', () => {
    const [one] = box('E', 'major-0', 'pentatonic')
    expect(rows(one)).toBe('12,14 | 11,14 | 11,14 | 11,13 | 12,14 | 12,14')
    expect(one.number).toBe(1)
    expect(one.available).toBe(true)
  })

  it('pins the A Aeolian and C Ionian 3NPS first positions', () => {
    expect(rows(box('A', 'major-5', '3nps')[0])).toBe('5,7,8 | 5,7,8 | 5,7,9 | 5,7,9 | 6,8,10 | 7,8,10')
    expect(rows(box('C', 'major-0', '3nps')[0])).toBe('8,10,12 | 8,10,12 | 9,10,12 | 9,10,12 | 10,12,13 | 10,12,13')
  })

  it('keeps every string complete in Drop D and flags the stretched box 1 as wide', () => {
    const [one] = box('A', 'major-5', 'pentatonic', DROP_D)
    expect(rows(one)).toBe('7,10 | 5,7 | 5,7 | 5,7 | 5,8 | 5,8')
    expect(one.wide).toBe(true)
    expect(one.available).toBe(true)
  })

  it('numbers box 1 from the tonic on the low string, for major and minor alike', () => {
    for (const key of KEYS) {
      for (const mode of ['major-0', 'major-5']) {
        const scale = scaleOf(key, mode)
        const [one] = box(key, mode, 'pentatonic')
        const low = mod(GUITAR_TUNING[0] + one.frets[0][0], 12)
        expect(low, `${key} ${mode}`).toBe(scale[0].pc)
        expect(one.degree).toBe(0)
      }
    }
  })

  it('gives 2 notes per string in every available pentatonic box, on guitar and bass', () => {
    for (const tuning of [GUITAR_TUNING, BASS_TUNING]) {
      for (const key of KEYS) {
        for (const mode of ['major-0', 'major-5']) {
          for (const p of box(key, mode, 'pentatonic', tuning).filter((x) => x.available)) {
            expect(
              p.frets.map((r) => r.length),
              `${key} ${mode} #${p.number}`,
            ).toEqual(tuning.map(() => 2))
            expect(p.cells.size).toBe(2 * tuning.length)
            expect(p.minFret).toBeGreaterThanOrEqual(0)
            expect(p.maxFret).toBeLessThanOrEqual(15)
          }
        }
      }
    }
  })

  it('reaches every pentatonic pitch class on every string, with every box available on a standard guitar', () => {
    for (const key of KEYS) {
      for (const mode of ['major-0', 'major-5']) {
        const scale = scaleOf(key, mode)
        const wanted = new Set(pcsOf(pentaOf(scale)!))
        const boxes = box(key, mode, 'pentatonic')
        expect(
          boxes.every((p) => p.available),
          `${key} ${mode}`,
        ).toBe(true)
        GUITAR_TUNING.forEach((open, s) => {
          const seen = new Set(boxes.flatMap((p) => p.frets[s].map((f) => mod(open + f, 12))))
          expect(seen, `${key} ${mode} string ${s}`).toEqual(wanted)
        })
      }
    }
  })

  it('covers every pentatonic cell of the neck that a box can reach', () => {
    for (const key of KEYS) {
      for (const mode of ['major-0', 'major-5']) {
        const scale = scaleOf(key, mode)
        const wanted = new Set(pcsOf(pentaOf(scale)!))
        const drawn = new Set(box(key, mode, 'pentatonic').flatMap((p) => [...p.cells]))
        const missing = GUITAR_TUNING.flatMap((open, s) =>
          Array.from({ length: 16 }, (_, f) => f)
            .filter((f) => wanted.has(mod(open + f, 12)) && !drawn.has(`${s}:${f}`))
            .map((f) => `${s}:${f}`),
        )
        expect(missing.length, `${key} ${mode}`).toBeLessThanOrEqual(GUITAR_TUNING.length * 2)
      }
    }
  })

  it('shares one note per string between neighbouring boxes', () => {
    for (const key of KEYS) {
      for (const mode of ['major-0', 'major-5']) {
        const boxes = box(key, mode, 'pentatonic')
        boxes.forEach((p, i) => {
          const next = boxes[(i + 1) % boxes.length]
          GUITAR_TUNING.forEach((open, s) => {
            const a = p.frets[s].map((f) => mod(open + f, 12))
            const b = next.frets[s].map((f) => mod(open + f, 12))
            expect(
              a.filter((pc) => b.includes(pc)),
              `${key} ${mode} #${p.number} string ${s}`,
            ).toHaveLength(1)
          })
        })
      }
    }
  })

  it('draws C major as the A minor boxes renumbered', () => {
    const major = box('C', 'major-0', 'pentatonic')
    const minor = box('A', 'major-5', 'pentatonic')
    major.forEach((p, i) => expect([...p.cells].sort()).toEqual([...minor[(i + 1) % 5].cells].sort()))
  })

  it('has 7 positions of 18 cells that cover the whole scale in 3NPS', () => {
    for (const mode of ALL_MODES) {
      for (const key of ['C', 'F#', 'Bb']) {
        const scale = scaleOf(key, mode.id)
        const boxes = buildPositions(pcsOf(scale), scale[0].pc, GUITAR_TUNING, '3nps')
        expect(boxes).toHaveLength(7)
        expect(boxes.map((p) => p.number)).toEqual([1, 2, 3, 4, 5, 6, 7])
        for (const p of boxes.filter((x) => x.available)) {
          expect(p.cells.size, `${key} ${mode.id} #${p.number}`).toBe(18)
          expect(p.frets.every((r) => r.length === 3)).toBe(true)
        }
        const pcs = new Set(pcsOf(scale))
        GUITAR_TUNING.forEach((open, s) => {
          const seen = new Set(
            boxes.filter((p) => p.available).flatMap((p) => p.frets[s].map((f) => mod(open + f, 12))),
          )
          expect(seen, `${key} ${mode.id} string ${s}`).toEqual(pcs)
        })
      }
    }
  })

  it('derives the span policy from the pentatonic and 3NPS limits', () => {
    for (const p of box('A', 'major-5', 'pentatonic', DROP_D)) {
      const span = p.maxFret - p.minFret
      if (p.available) {
        expect(span).toBeLessThanOrEqual(5)
        expect(p.wide).toBe(span === 5)
      }
    }
    for (const p of box('C', 'major-0', '3nps')) {
      const span = p.maxFret - p.minFret
      if (p.available) {
        expect(span).toBeLessThanOrEqual(6)
        expect(p.wide).toBe(span === 6)
      } else expect(p.cells.size).toBe(0)
    }
  })

  it('never truncates a string on other tunings or a bass', () => {
    for (const tuning of [DADGAD, OPEN_G, DROP_D, BASS_TUNING]) {
      for (const key of KEYS) {
        for (const mode of ['major-0', 'major-5']) {
          for (const [system, n] of [
            ['pentatonic', 2],
            ['3nps', 3],
          ] as const) {
            for (const p of box(key, mode, system, tuning)) {
              if (!p.available) {
                expect(p.cells.size).toBe(0)
                continue
              }
              expect(p.frets.map((r) => r.length)).toEqual(tuning.map(() => n))
              expect(p.cells.size).toBe(n * tuning.length)
            }
          }
        }
      }
    }
  })

  it('works on a 4-string bass and honours a shorter neck', () => {
    const bass = box('A', 'major-5', 'pentatonic', BASS_TUNING)
    expect(bass.every((p) => p.available)).toBe(true)
    expect(bass[0].frets.every((r) => r.length === 2)).toBe(true)
    const short = box('A', 'major-5', 'pentatonic', GUITAR_TUNING, 12)
    for (const p of short.filter((x) => x.available)) expect(p.maxFret).toBeLessThanOrEqual(12)
  })
})

describe('nearestShape', () => {
  it('picks the available shape closest to the target, the lower one on a tie', () => {
    const shapes = box('A', 'major-5', 'pentatonic')
    expect(nearestShape(shapes, { minFret: 5, maxFret: 8 })!.number).toBe(1)
    expect(nearestShape(shapes, { minFret: 11, maxFret: 14 })!.number).toBe(4)
    const tie = nearestShape(shapes, { minFret: 6, maxFret: 9 })
    expect(tie!.number).toBe(1)
  })

  it('skips unavailable shapes and returns null when none is left', () => {
    const shapes = box('A', 'major-5', 'pentatonic').map((p) => ({ ...p, available: false }))
    expect(nearestShape(shapes, { minFret: 5, maxFret: 8 })).toBeNull()
  })
})

describe('positionLabel', () => {
  it('shows the number, the fret range and the wide or unavailable state', () => {
    const [one, , , , five] = box('A', 'major-5', 'pentatonic')
    expect(positionLabel(one, 'pentatonic')).toBe('Box 1 · frets 5-8')
    expect(positionLabel(five, 'pentatonic')).toBe('Box 5 · frets 2-5')
    expect(positionLabel(box('A', 'major-5', 'pentatonic', DROP_D)[0], 'pentatonic')).toBe('Box 1 · frets 5-10 · wide')
    expect(positionLabel(box('C', 'major-0', '3nps')[3], '3nps')).toBe('3NPS 4 · frets 1-7 · wide')
    expect(positionLabel({ ...one, available: false }, 'pentatonic')).toBe('Box 1 · unavailable')
  })
})

describe('neck', () => {
  it('builds close triads on string sets', () => {
    const c = buildChord(scaleOf('C', 'major-0'), 0)
    const shapes = triadShapes(
      c.tones.map((t) => t.pc),
      STRING_SETS[3],
    )
    expect(shapes.map((s) => s.frets.join('-'))).toContain('5-5-3')
    expect(shapes.every((s) => [0, 1, 2].includes(s.inversion))).toBe(true)
  })

  it('parses the keys used by the tests', () => {
    expect(KEYS.map((k) => parseNote(k).pc)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  })
})
