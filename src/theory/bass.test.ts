import { beforeEach, describe, expect, it } from 'vitest'
import { scaleOf } from '../test/helpers'
import {
  BASS_STYLES,
  BASS_TUNINGS,
  RHYTHMS,
  STYLE_RHYTHMS,
  bassLine,
  defaultStyleRhythm,
  hasOwnRhythm,
  rhythmFor,
  styleRhythmsFor,
} from './bass'
import { seededRng, type Rng } from './random'
import { buildChord, roleOfPc, type Chord } from './chords'
import { BASS_TUNING } from './neck'
import { forMeter } from './time'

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
          if (!hasOwnRhythm(style)) expect(bar).toHaveLength(rhythmFor(rhythm, i).onsets.length)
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

describe('bass direction and register', () => {
  const scale = scaleOf('C', 'major-0')
  const LOW = 28
  const HIGH = 56

  // Seeded random progressions of 3 to 6 chords of the key, each played with its own seeded bars.
  const lines = (style: (typeof BASS_STYLES)[number], count = 200, opts = { jazz: false, fill: false }) =>
    Array.from({ length: count }, (_, s) => {
      const r = seededRng((s + 1) * 977)
      const chords = Array.from({ length: 3 + Math.floor(r() * 4) }, () => buildChord(scale, Math.floor(r() * 7)))
      return { chords, line: bassLine(chords, style, scale, (i) => seededRng((s + 1) * 31 + i), undefined, opts) }
    })
  const sounding = (bar: { role: string; midi: number }[]) => bar.filter((n) => n.role !== 'ghost')

  it('rises and falls about as often, whatever the style', () => {
    for (const style of BASS_STYLES) {
      let up = 0
      let down = 0
      for (const { line } of lines(style)) {
        const notes = sounding(line.flat())
        for (let k = 1; k < notes.length; k++) {
          const d = notes[k].midi - notes[k - 1].midi
          if (d > 0) up++
          else if (d < 0) down++
        }
      }
      const share = up / (up + down)
      expect(share, style).toBeGreaterThan(0.35)
      expect(share, style).toBeLessThan(0.65)
    }
  })

  it('goes toward the next root: up when it is higher, down when it is lower', () => {
    // Share of the bars whose last note is not on the wrong side of the first one, by style.
    const needs: Record<string, number> = {
      'root-fifth': 1,
      arpeggio: 1,
      boogie: 1,
      anticipation: 1,
      octave: 0.9,
      walking: 0.9,
      'two-feel': 0.9,
      funk: 0.85,
    }
    for (const [style, share] of Object.entries(needs)) {
      let right = 0
      let total = 0
      for (const { line } of lines(style as (typeof BASS_STYLES)[number])) {
        line.forEach((bar, i) => {
          const notes = sounding(bar)
          const next = line[(i + 1) % line.length][0].midi
          const dir = Math.sign(next - notes[0].midi)
          if (dir === 0) return
          total++
          if (Math.sign(notes[notes.length - 1].midi - notes[0].midi) !== -dir) right++
        })
      }
      expect(right / total, style).toBeGreaterThanOrEqual(share)
    }
  })

  it('has bars that fall below the root, with the right role on every tone down there', () => {
    for (const style of ['arpeggio', 'root-fifth', 'octave', 'boogie', 'funk'] as const) {
      let below = 0
      for (const { chords, line } of lines(style)) {
        line.forEach((bar, i) => {
          for (const n of sounding(bar)) {
            if (n.midi >= bar[0].midi) continue
            below++
            const role = roleOfPc(chords[i], n.midi)
            if (role && ['R', '3', '5', '7'].includes(n.role)) expect(n.role, style).toBe(role)
          }
        })
      }
      expect(below, style).toBeGreaterThan(50)
    }
  })

  it('places the roots in a band with room both ways, not pinned to the bottom', () => {
    const roots = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((pc) => {
      const chord = { ...buildChord(scale, 0), root: { ...buildChord(scale, 0).root, pc } } as Chord
      return bassLine([chord], 'pedal', scale, rngFor)[0][0].midi
    })
    for (const m of roots) {
      expect(m).toBeGreaterThanOrEqual(31)
      expect(m).toBeLessThanOrEqual(44)
    }
    expect(roots.filter((m) => m >= 36).length).toBeGreaterThan(4)
    expect(roots.filter((m) => m - 5 >= LOW).length).toBeGreaterThan(8)
  })

  it('keeps every note in the register and fingerable on every tuning', () => {
    for (const t of Object.values(BASS_TUNINGS)) {
      for (const style of BASS_STYLES) {
        for (const { line } of lines(style, 40, { jazz: true, fill: false })) {
          for (const n of line.flat()) {
            expect(n.midi, `${t.name} ${style}`).toBeGreaterThanOrEqual(LOW)
            expect(n.midi, `${t.name} ${style}`).toBeLessThanOrEqual(HIGH)
          }
        }
        const opts = { jazz: false, fill: true, tuning: t.notes }
        const chords = [0, 3, 4, 5, 1].map((d) => buildChord(scale, d))
        for (let seed = 1; seed <= 20; seed++) {
          for (const n of bassLine(chords, style, scale, () => seededRng(seed), undefined, opts).flat()) {
            expect(t.notes[n.string] + n.fret, `${t.name} ${style}`).toBe(n.midi)
            expect(n.fret >= 0 && n.fret <= 15, `${t.name} ${style}`).toBe(true)
          }
        }
      }
    }
  })

  it('walks toward the next root without climbing only', () => {
    let down = 0
    let up = 0
    for (const { line } of lines('walking')) {
      line.forEach((bar, i) => {
        const next = line[(i + 1) % line.length][0].midi
        if (next < bar[0].midi) down += bar[3].midi < bar[0].midi ? 1 : 0
        else if (next > bar[0].midi) up += bar[3].midi > bar[0].midi ? 1 : 0
      })
    }
    expect(down).toBeGreaterThan(100)
    expect(up).toBeGreaterThan(100)
  })
})

describe('phrase rhythms', () => {
  const scale = scaleOf('C', 'major-0')
  const chords = [0, 3, 4, 5, 1, 0].map((d) => buildChord(scale, d))
  const phrases = Object.entries(RHYTHMS).filter(([, r]) => r.steps)
  const onsetsOf = (bar: { beat: number; beats: number }[]) => bar.map((n) => [n.beat, n.beats])

  it('offers several phrases, each with a different rhythm per step, apart from the single rhythms', () => {
    expect(phrases.length).toBeGreaterThanOrEqual(3)
    expect(phrases.length).toBeLessThanOrEqual(5)
    for (const [, phrase] of phrases) {
      expect(phrase.genre).toBe('Phrases')
      expect(phrase.steps!.length).toBeGreaterThanOrEqual(2)
      expect(new Set(phrase.steps!.map((s) => JSON.stringify(s.onsets))).size).toBeGreaterThan(1)
      expect(phrase.onsets).toEqual(phrase.steps![0].onsets)
    }
    expect(Object.values(RHYTHMS).filter((r) => !r.steps).length).toBeGreaterThan(10)
  })

  it('gives chord i the step i % length of the phrase', () => {
    for (const [, phrase] of phrases) {
      for (const style of ['pedal', 'octave', 'root-fifth', 'arpeggio']) {
        const line = bassLine(chords, style as (typeof BASS_STYLES)[number], scale, rngFor, phrase)
        line.forEach((bar, i) => {
          expect(onsetsOf(bar)).toEqual(phrase.steps![i % phrase.steps!.length].onsets)
        })
      }
    }
  })

  it('loops over a progression longer than the phrase', () => {
    const phrase = RHYTHMS.phraseSteadyPush
    const long = Array.from({ length: 9 }, (_, i) => buildChord(scale, i % 7))
    const line = bassLine(long, 'root-fifth', scale, rngFor, phrase)
    expect(line.map((bar) => bar.length)).toEqual(long.map((_, i) => phrase.steps![i % 2].onsets.length))
    expect(onsetsOf(line[8])).toEqual(onsetsOf(line[0]))
  })

  it('resolves the rhythm of a chord', () => {
    const phrase = RHYTHMS.phraseBuild
    expect([0, 1, 2, 3, 4, 5].map((i) => rhythmFor(phrase, i))).toEqual([0, 1, 2, 3, 0, 1].map((i) => phrase.steps![i]))
    expect(rhythmFor(RHYTHMS.quarters, 5)).toBe(RHYTHMS.quarters)
  })

  it('keeps the rhythm of the single rhythms and the built-in rhythm of the styles that have one', () => {
    expect(RHYTHMS.quarters.onsets).toEqual([0, 1, 2, 3].map((b) => [b, 1]))
    expect(RHYTHMS.whole.onsets).toEqual([[0, 4]])
    for (const style of BASS_STYLES.filter(hasOwnRhythm)) {
      const plain = bassLine(chords, style, scale, () => seededRng(3), RHYTHMS.quarters)
      const phrased = bassLine(chords, style, scale, () => seededRng(3), RHYTHMS.phraseBuild)
      expect(phrased, style).toEqual(plain)
    }
  })
})

describe('bass in 6/8', () => {
  const scale = scaleOf('C', 'major-0')
  const chords = [0, 4, 5, 3].map((d) => buildChord(scale, d))
  const line = (style: (typeof BASS_STYLES)[number], rhythm = RHYTHMS.bass68, opts = {}) =>
    bassLine(chords, style, scale, () => seededRng(5), rhythm, { jazz: false, fill: false, meter: '6/8', ...opts })

  it('offers the 6/8 rhythms and the rhythms free of the meter', () => {
    expect(Object.keys(forMeter(RHYTHMS, '6/8'))).toEqual(['whole', 'bass68', 'bass68Rock'])
    expect(Object.keys(forMeter(RHYTHMS, '3/4'))).not.toContain('bass68')
    expect(Object.keys(forMeter(RHYTHMS, '4/4'))).not.toContain('bass68Rock')
  })

  it('writes dotted quarters and the rock ballad figure on the eighths', () => {
    expect(RHYTHMS.bass68.onsets).toEqual([
      [0, 1.5],
      [1.5, 1.5],
    ])
    expect(RHYTHMS.bass68Rock.onsets).toEqual([
      [0, 1],
      [1, 0.5],
      [1.5, 1],
      [2.5, 0.5],
    ])
  })

  it('plays the onsets of the 6/8 rhythms on the basic styles', () => {
    for (const id of ['bass68', 'bass68Rock']) {
      for (const bar of line('root-fifth', RHYTHMS[id]))
        expect(bar.map((n) => [n.beat, n.beats])).toEqual(RHYTHMS[id].onsets)
    }
  })

  it('keeps every note of every style inside the bar', () => {
    for (const style of BASS_STYLES) {
      for (const id of ['whole', 'bass68', 'bass68Rock']) {
        for (const fill of [false, true]) {
          for (const bar of line(style, RHYTHMS[id], { fill })) {
            expect(bar.length, `${style} ${id}`).toBeGreaterThan(0)
            for (const n of bar) expect(n.beat + n.beats, `${style} ${id}`).toBeLessThanOrEqual(3 + 1e-9)
          }
        }
      }
    }
  })

  it('keeps every style rhythm inside the bar', () => {
    for (const style of BASS_STYLES.filter(hasOwnRhythm)) {
      for (const r of STYLE_RHYTHMS[style] ?? []) {
        for (const bar of line(style, RHYTHMS.bass68, { styleRhythm: r.id })) {
          for (const n of bar) expect(n.beat + n.beats, `${style} ${r.id}`).toBeLessThanOrEqual(3 + 1e-9)
        }
      }
    }
  })

  it('rocks the two-feel on the two pulses and walks the boogie on six eighths', () => {
    for (const bar of line('two-feel')) expect(bar.map((n) => n.beat)).toEqual([0, 1.5, 2.5])
    for (const bar of line('boogie', RHYTHMS.bass68, { styleRhythm: 'straight' }))
      expect(bar.map((n) => n.beat)).toEqual([0, 0.5, 1, 1.5, 2, 2.5])
  })

  it('offers the style rhythms that fit 6/8 and leaves 3/4 alone', () => {
    expect(styleRhythmsFor('walking', '6/8').map((r) => r.id)).toEqual(['quarters'])
    expect(styleRhythmsFor('boogie', '6/8').map((r) => r.id)).toEqual(['straight'])
    expect(styleRhythmsFor('anticipation', '6/8').map((r) => r.id)).toEqual(['push4'])
    expect(styleRhythmsFor('boogie', '3/4').map((r) => r.id)).toEqual(['straight', 'shuffle', 'quarters'])
    for (const style of BASS_STYLES.filter(hasOwnRhythm)) expect(defaultStyleRhythm(style, '6/8')).toBeDefined()
  })
})

describe('bass in 3/4', () => {
  const scale = scaleOf('C', 'major-0')
  const chords = [0, 4, 5, 3].map((d) => buildChord(scale, d))
  const waltz = ['waltzBass', 'waltzBass13', 'waltzQuarters']
  const line = (style: (typeof BASS_STYLES)[number], rhythm = RHYTHMS.waltzQuarters, opts = {}) =>
    bassLine(chords, style, scale, () => seededRng(5), rhythm, { jazz: false, fill: false, meter: '3/4', ...opts })

  it('offers only the rhythms that fit 3/4', () => {
    const fitting = Object.keys(forMeter(RHYTHMS, '3/4'))
    expect(fitting).toEqual(['whole', ...waltz])
    expect(Object.keys(forMeter(RHYTHMS, '4/4'))).not.toEqual(expect.arrayContaining(waltz))
    expect(Object.keys(forMeter(RHYTHMS, '4/4'))).toContain('whole')
    expect(Object.keys(forMeter(RHYTHMS, '4/4'))).toHaveLength(Object.keys(RHYTHMS).length - waltz.length - 2)
  })

  it('writes the waltz rhythms over 3 beats', () => {
    expect(RHYTHMS.waltzBass.onsets).toEqual([[0, 3]])
    expect(RHYTHMS.waltzBass13.onsets).toEqual([
      [0, 2],
      [2, 1],
    ])
    expect(RHYTHMS.waltzQuarters.onsets).toEqual([
      [0, 1],
      [1, 1],
      [2, 1],
    ])
  })

  it('keeps every note of every style inside the bar with each waltz rhythm', () => {
    for (const style of BASS_STYLES) {
      for (const id of [...waltz, 'whole']) {
        for (const fill of [false, true]) {
          for (const bar of line(style, RHYTHMS[id], { fill })) {
            expect(bar.length, `${style} ${id}`).toBeGreaterThan(0)
            for (const n of bar) {
              expect(n.beat, `${style} ${id}`).toBeGreaterThanOrEqual(0)
              expect(n.beat + n.beats, `${style} ${id}`).toBeLessThanOrEqual(3 + 1e-9)
            }
          }
        }
      }
    }
  })

  it('plays the onsets of the waltz rhythm on the basic styles', () => {
    for (const id of waltz) {
      const bars = line('root-fifth', RHYTHMS[id])
      bars.forEach((bar) => expect(bar.map((n) => [n.beat, n.beats])).toEqual(RHYTHMS[id].onsets))
    }
  })

  it('fills the bar with a whole note in any meter', () => {
    expect(line('pedal', RHYTHMS.whole)[0].map((n) => [n.beat, n.beats])).toEqual([[0, 3]])
    expect(bassLine(chords, 'pedal', scale, rngFor, RHYTHMS.whole)[0].map((n) => [n.beat, n.beats])).toEqual([[0, 4]])
  })

  it('keeps every style rhythm inside the bar, whatever the rhythm id', () => {
    for (const style of BASS_STYLES.filter(hasOwnRhythm)) {
      for (const r of STYLE_RHYTHMS[style] ?? []) {
        for (const bar of line(style, RHYTHMS.waltzQuarters, { styleRhythm: r.id })) {
          for (const n of bar) expect(n.beat + n.beats, `${style} ${r.id}`).toBeLessThanOrEqual(3 + 1e-9)
        }
      }
    }
  })

  it('walks three quarters', () => {
    for (const bar of line('walking')) {
      expect(bar.map((n) => [n.beat, n.beats])).toEqual([
        [0, 1],
        [1, 1],
        [2, 1],
      ])
    }
  })

  it('anticipates the next root from the and of 2', () => {
    const bars = line('anticipation')
    for (let i = 1; i < bars.length; i++) {
      const last = bars[i - 1].at(-1)!
      expect(last.beat).toBe(2.5)
      expect(last.midi).toBe(bars[i][0].midi)
      expect(bars[i][0].tied).toBe(true)
    }
  })

  it('offers the style rhythms that fit the meter and falls back to the first of them', () => {
    expect(styleRhythmsFor('walking', '3/4').map((r) => r.id)).toEqual(['quarters', 'skips'])
    expect(styleRhythmsFor('walking', '4/4').map((r) => r.id)).toEqual(['quarters', 'skips', 'halfTime'])
    expect(styleRhythmsFor('two-feel', '3/4').map((r) => r.id)).toEqual(['classic'])
    expect(defaultStyleRhythm('boogie', '3/4')).toBe('straight')
    expect(defaultStyleRhythm('funk', '3/4')).toBe('mixed')
    expect(defaultStyleRhythm('pedal', '3/4')).toBeUndefined()
    for (const style of BASS_STYLES) expect(defaultStyleRhythm(style)).toBe(defaultStyleRhythm(style, '4/4'))
  })

  it('leaves the 4/4 lines as they were', () => {
    const plain = bassLine(chords, 'walking', scale, () => seededRng(5), RHYTHMS.quarters)
    const tagged = bassLine(chords, 'walking', scale, () => seededRng(5), RHYTHMS.quarters, {
      jazz: false,
      fill: false,
      meter: '4/4',
    })
    expect(tagged).toEqual(plain)
  })
})
