import { beforeEach, describe, expect, it } from 'vitest'
import { scaleOf } from '../test/helpers'
import { BASS_STYLES, BASS_TUNINGS, RHYTHMS, STYLE_RHYTHMS, bassLine, hasOwnRhythm } from './bass'
import { seededRng, type Rng } from './random'
import { buildChord } from './chords'
import { BASS_TUNING } from './neck'

let rng: Rng
const rngFor = () => rng
beforeEach(() => {
  rng = seededRng(7)
})

describe('bass', () => {
  const scale = scaleOf('C', 'major-0')
  const chords = [0, 4, 5, 3].map((d) => buildChord(scale, d))

  it('walks with chord tones only by default, landing near the next root', () => {
    for (let t = 0; t < 50; t++) {
      const line = bassLine(chords, 'walking', scale, rngFor)
      line.forEach((bar, i) => {
        expect(bar).toHaveLength(4)
        expect(bar[0].midi % 12).toBe(chords[i].root.pc)
        for (let k = 1; k < 4; k++) expect(bar[k].midi).not.toBe(bar[k - 1].midi)
        for (const n of bar) expect(chords[i].tones.map((x) => x.pc)).toContain(n.midi % 12)
        const next = line[(i + 1) % line.length][0].midi
        expect(Math.abs(bar[3].midi - next)).toBeLessThanOrEqual(7)
      })
    }
  })

  it('allows chromatic approach notes only with the jazz option', () => {
    const pcs = new Set(scale.map((x) => x.pc))
    let outside = 0
    for (let t = 0; t < 50; t++) {
      for (const bar of bassLine(chords, 'walking', scale, rngFor, undefined, { jazz: true, fill: false }))
        outside += bar.filter((n) => !pcs.has(n.midi % 12)).length
    }
    expect(outside).toBeGreaterThan(0)
  })

  it('moves by inversions in the smooth style', () => {
    const line = bassLine(chords, 'smooth', scale)
    expect(line.map((bar) => bar[0].midi)).toEqual([36, 35, 33, 33])
  })

  it('anticipates the next root and ties it over the bar line', () => {
    const line = bassLine(chords, 'anticipation', scale)
    for (let i = 1; i < line.length; i++) {
      const last = line[i - 1][line[i - 1].length - 1]
      expect(last.beat).toBe(3.5)
      expect(last.midi).toBe(line[i][0].midi)
      expect(line[i][0].tied).toBe(true)
    }
  })

  it('varies the ending fill and keeps it inside the last bar', () => {
    for (const style of BASS_STYLES) {
      const fills = new Set<string>()
      for (let seed = 1; seed <= 40; seed++) {
        const opts = { jazz: false, fill: true }
        const line = bassLine(chords, style, scale, () => seededRng(seed), undefined, opts)
        const last = line[line.length - 1]
        if (style !== 'smooth') expect(last[0].midi % 12, style).toBe(chords[3].root.pc)
        for (const n of last) expect(n.beat + n.beats).toBeLessThanOrEqual(4 + 1e-9)
        fills.add(JSON.stringify(last.map((n) => [n.midi, n.beat])))
      }
      expect(fills.size, style).toBeGreaterThan(8)
    }
  })

  it('gives every style several variants to regenerate from', () => {
    for (const style of BASS_STYLES) {
      const variants = new Set<string>()
      for (let seed = 1; seed <= 40; seed++) {
        variants.add(
          JSON.stringify(bassLine(chords, style, scale, () => seededRng(seed))[1].map((n) => [n.midi, n.beat])),
        )
      }
      expect(variants.size, style).toBeGreaterThan(1)
    }
  })

  it('plays funk ghost notes quietly', () => {
    const ghosts = bassLine(chords, 'funk', scale)
      .flat()
      .filter((n) => n.role === 'ghost')
    expect(ghosts.length).toBeGreaterThan(0)
    for (const g of ghosts) expect(g.velocity).toBeLessThan(0.5)
  })

  it('keeps a bar identical when only another bar is regenerated', () => {
    const seeds = [11, 22, 33, 44]
    const before = bassLine(chords, 'walking', scale, (i) => seededRng(seeds[i]))
    const after = bassLine(chords, 'walking', scale, (i) => seededRng(i === 2 ? 99 : seeds[i]))
    for (const i of [0, 1, 3]) expect(after[i]).toEqual(before[i])
  })

  it('fingers every note on a 4-string bass', () => {
    for (const style of BASS_STYLES) {
      for (const n of bassLine(chords, style, scale, rngFor).flat()) {
        expect(BASS_TUNING[n.string] + n.fret).toBe(n.midi)
        expect(n.fret >= 0 && n.fret <= 15).toBe(true)
      }
    }
  })

  it('applies every rhythm preset inside the bar, starting on the root', () => {
    for (const style of BASS_STYLES) {
      for (const rhythm of Object.values(RHYTHMS)) {
        const line = bassLine(chords, style, scale, rngFor, rhythm)
        line.forEach((bar, i) => {
          if (!hasOwnRhythm(style)) expect(bar).toHaveLength(rhythm.onsets.length)
          if (style !== 'smooth') expect(bar[0].midi % 12).toBe(chords[i].root.pc)
          for (const n of bar) {
            expect(n.beat + n.beats).toBeLessThanOrEqual(4 + 1e-9)
            expect(BASS_TUNING[n.string] + n.fret).toBe(n.midi)
          }
        })
      }
    }
  })
})

describe('style rhythms', () => {
  const scale = scaleOf('C', 'major-0')
  const chords = [0, 4, 5, 3].map((d) => buildChord(scale, d))

  it('keeps every style rhythm inside the bar, starting on the root', () => {
    for (const style of BASS_STYLES) {
      for (const r of STYLE_RHYTHMS[style] ?? []) {
        const line = bassLine(chords, style, scale, rngFor, undefined, {
          jazz: false,
          fill: false,
          styleRhythm: r.id,
        })
        line.forEach((bar, i) => {
          expect(bar[0].midi % 12, `${style} ${r.id}`).toBe(chords[i].root.pc)
          for (const n of bar) expect(n.beat + n.beats).toBeLessThanOrEqual(4 + 1e-9)
        })
      }
    }
  })
})

describe('bass tunings', () => {
  it('fingers every note on the chosen bass tuning', () => {
    const scale = scaleOf('C', 'major-0')
    const chords = [0, 4, 5, 3].map((d) => buildChord(scale, d))
    for (const t of Object.values(BASS_TUNINGS)) {
      for (const style of BASS_STYLES) {
        const opts = { jazz: false, fill: true, tuning: t.notes }
        for (const n of bassLine(chords, style, scale, rngFor, undefined, opts).flat()) {
          expect(n.string, t.name).toBeLessThan(t.notes.length)
          expect(t.notes[n.string] + n.fret, t.name).toBe(n.midi)
          expect(n.fret >= 0 && n.fret <= 15, t.name).toBe(true)
        }
      }
    }
  })

  it('keeps the same notes when only the tuning changes', () => {
    const scale = scaleOf('C', 'major-0')
    const chords = [0, 4, 5, 3].map((d) => buildChord(scale, d))
    for (const style of BASS_STYLES) {
      const midis = (tuning: number[]) =>
        bassLine(chords, style, scale, (i) => seededRng(i + 7), undefined, { jazz: false, fill: false, tuning })
          .flat()
          .map((n) => n.midi)
      const standard = midis(BASS_TUNINGS.standard.notes)
      for (const key of ['dropD', 'halfDown', 'dStandard', 'fiveString', 'tenor'])
        expect(midis(BASS_TUNINGS[key].notes), `${style} ${key}`).toEqual(standard)
    }
  })
})
