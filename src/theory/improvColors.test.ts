import { describe, expect, it } from 'vitest'
import { toneOfDegree, toneOfRole } from '../display/tones'
import { buildChord } from './chords'
import { buildImprovView, createImprovModel, type ImprovSettings } from './improvNeck'
import { GUITAR_TUNING } from './neck'
import { mod, parseNote } from './notes'
import { getMode, scaleNotes } from './scales'

const scale = scaleNotes(parseNote('C'), getMode('major-0'))
const chords = [5, 3, 4, 0].map((d) => buildChord(scale, d))
const AM = chords[0]
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

const settings = (over: Partial<ImprovSettings>): ImprovSettings => ({
  mode: 'major-0',
  scale,
  chords,
  tuning: GUITAR_TUNING,
  piano: false,
  penta: true,
  follow: 'key',
  neckMode: 'positions',
  position: 0,
  stringSets: [2],
  ...over,
})

const pcOf = (m: { string: number; fret: number }) => mod(GUITAR_TUNING[m.string] + m.fret, 12)
const view = (over: Partial<ImprovSettings>, noteColors: 'chord' | 'key' = 'chord', context = true) =>
  buildImprovView(createImprovModel(settings(over)), 0, 'current', context, noteColors)

describe.each(['positions', 'scale'] as const)('the notes of C major pentatonic over Am, in %s mode', (neckMode) => {
  const v = view({ neckMode })
  const lit = v.marks.filter((m) => !m.fade)

  it('colors the chord tones by their role above the root of Am', () => {
    const tone = (pc: number) => new Set(lit.filter((m) => pcOf(m) === pc).map((m) => m.tone))
    expect(tone(PC.A)).toEqual(new Set([toneOfRole('R')]))
    expect(tone(PC.C)).toEqual(new Set([toneOfRole('3')]))
    expect(tone(PC.E)).toEqual(new Set([toneOfRole('5')]))
    expect(AM.roles.slice(0, 3)).toEqual(['R', '3', '5'])
  })

  it('leaves the other notes of the pentatonic scale neutral', () => {
    for (const pc of [PC.D, PC.G]) {
      const marks = lit.filter((m) => pcOf(m) === pc)
      expect(marks.length, `pc ${pc}`).toBeGreaterThan(0)
      expect(new Set(marks.map((m) => m.tone))).toEqual(new Set(['scale']))
    }
  })

  it('pushes the notes of the parent scale that the pentatonic leaves out to the faintest level', () => {
    const parent = v.marks.filter((m) => [PC.F, PC.B].includes(pcOf(m)))
    expect(parent.length).toBeGreaterThan(0)
    expect(parent.every((m) => m.fade === 'parent' && !m.target)).toBe(true)
    expect(v.marks.filter((m) => m.fade === 'parent').every((m) => [PC.F, PC.B].includes(pcOf(m)))).toBe(true)
  })

  it('draws every note of the pentatonic scale, lit or pushed back, and nothing outside the parent scale', () => {
    const inKey = new Set(scale.map((n) => n.pc))
    expect(v.marks.every((m) => inKey.has(pcOf(m)))).toBe(true)
  })
})

describe('in the position', () => {
  const v = view({ neckMode: 'positions' })

  it('keeps the position at full strength and pushes the rest of the pentatonic scale back, with no hue', () => {
    const inside = v.position!.cells
    for (const m of v.marks) {
      const isInside = inside.has(`${m.string}:${m.fret}`)
      if (isInside) expect(m.fade, `${m.string}:${m.fret}`).toBeUndefined()
      else if (![PC.F, PC.B].includes(pcOf(m))) expect(m.fade).toBe('scale')
    }
    expect(v.marks.some((m) => m.fade === 'scale')).toBe(true)
    expect(v.marks.filter((m) => m.fade && m.target)).toEqual([])
  })

  it('shows nothing but the position when the outside notes are hidden', () => {
    const hidden = view({ neckMode: 'positions' }, 'chord', false)
    expect(hidden.marks.every((m) => !m.fade)).toBe(true)
    expect(hidden.marks.map((m) => `${m.string}:${m.fret}`).sort()).toEqual([...hidden.position!.cells].sort())
  })

  it('shows the parent scale in the whole neck whatever the position setting says', () => {
    expect(view({ neckMode: 'scale' }, 'chord', false).marks.some((m) => m.fade === 'parent')).toBe(true)
  })
})

describe('with the full scale', () => {
  it('has no parent notes to push back', () => {
    const v = view({ neckMode: 'scale', penta: false })
    expect(v.marks.some((m) => m.fade)).toBe(false)
    expect(v.marks.every((m) => m.tone !== 'out')).toBe(true)
  })
})

describe('colors by key', () => {
  it('give each note of the pentatonic scale the tone of its degree in the key', () => {
    const v = view({ neckMode: 'scale' }, 'key')
    for (const m of v.marks.filter((m) => !m.fade)) {
      const degree = scale.findIndex((n) => n.pc === pcOf(m))
      expect(m.tone, `pc ${pcOf(m)}`).toBe(toneOfDegree(degree))
    }
  })
})

describe('the keyboard', () => {
  const v = view({ neckMode: 'scale', piano: true })

  it('colors the chord tones by role, leaves D and G neutral and pushes F and B back', () => {
    const at = (pc: number) => [...v.keyMarks].filter(([midi]) => mod(midi, 12) === pc).map(([, m]) => m)
    expect(new Set(at(PC.A).map((m) => m.tone))).toEqual(new Set([toneOfRole('R')]))
    expect(new Set(at(PC.C).map((m) => m.tone))).toEqual(new Set([toneOfRole('3')]))
    expect(new Set(at(PC.E).map((m) => m.tone))).toEqual(new Set([toneOfRole('5')]))
    for (const pc of [PC.D, PC.G]) expect(at(pc).every((m) => m.tone === 'scale' && !m.fade)).toBe(true)
    for (const pc of [PC.F, PC.B]) expect(at(pc).every((m) => m.fade === 'parent')).toBe(true)
  })
})

describe('the triads of all chords', () => {
  const progression = [0, 5, 3, 4].map((d) => buildChord(scale, d))
  const all = (context = true) =>
    buildImprovView(
      createImprovModel(settings({ neckMode: 'triads', chords: progression, penta: false, stringSets: [0, 1, 2, 3] })),
      0,
      'all',
      context,
    )
  const marksAt = (v: ReturnType<typeof all>, pc: number) => v.marks.filter((m) => pcOf(m) === pc && !m.fade)

  it('gives a note that one triad owns the color of its chord', () => {
    const d = marksAt(all(), PC.D)
    expect(d.length).toBeGreaterThan(0)
    expect(d.every((m) => m.tone === toneOfDegree(4) && !m.rings && m.flat)).toBe(true)
  })

  it('rings a shared note once per triad, in the color of each chord', () => {
    const v = all()
    const rings = (pc: number) => new Set(marksAt(v, pc).map((m) => m.rings?.join()))
    expect(rings(PC.C)).toEqual(new Set([[toneOfDegree(0), toneOfDegree(5), toneOfDegree(3)].join()]))
    expect(rings(PC.E)).toEqual(new Set([[toneOfDegree(0), toneOfDegree(5)].join()]))
    expect(marksAt(v, PC.C).every((m) => m.tone === 'scale')).toBe(true)
  })

  it('draws every line solid in the color of its chord, with no dash pattern', () => {
    const v = all()
    expect(v.lines.length).toBeGreaterThan(0)
    expect(v.lines.every((l) => l.tone && !('dash' in l))).toBe(true)
    expect(new Set(v.lines.map((l) => l.tone))).toEqual(new Set([0, 5, 3, 4].map((d) => toneOfDegree(d))))
  })

  it('pushes the other notes of the key back, or hides them', () => {
    const two = (context: boolean) =>
      buildImprovView(
        createImprovModel(
          settings({ neckMode: 'triads', chords: [0, 5].map((d) => buildChord(scale, d)), penta: false }),
        ),
        0,
        'all',
        context,
      )
    expect(two(true).marks.some((m) => m.fade === 'scale' && [PC.D, PC.F, PC.B].includes(pcOf(m)))).toBe(true)
    expect(two(false).marks.every((m) => !m.fade)).toBe(true)
  })
})
