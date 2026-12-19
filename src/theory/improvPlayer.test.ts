import { describe, expect, it } from 'vitest'
import { ARP_PATTERNS } from './arpeggio'
import { buildChord } from './chords'
import type { Direction, LineNote } from './improvLine'
import {
  KEYBOARD_RANGE,
  buildImprovView,
  chordCells,
  createImprovModel,
  keysWithSounding,
  neckCells,
  neckWithSounding,
  nearestCell,
  resolveNeckMode,
  triadStrings,
  type ImprovSettings,
  type TriadView,
} from './improvNeck'
import { createImprovPlayer } from './improvPlayer'
import { GUITAR_TUNING, NECK_FRETS } from './neck'
import { parseNote } from './notes'
import { getMode, scaleNotes } from './scales'

const scale = scaleNotes(parseNote('C'), getMode('major-0'))
const chords = [0, 4, 5, 3].map((d) => buildChord(scale, d))

const settings = (over: Partial<ImprovSettings> = {}): ImprovSettings => ({
  mode: 'major-0',
  scale,
  chords,
  tuning: GUITAR_TUNING,
  piano: false,
  penta: false,
  follow: 'key',
  neckMode: 'scale',
  position: 0,
  stringSets: [2],
  ...over,
})

const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0).toString(16)
}

const viewOf = (over: Partial<ImprovSettings>, index = 1, triadView: TriadView = 'current', context = true) =>
  buildImprovView(createImprovModel(settings(over)), index, triadView, context)

function line(over: Partial<ImprovSettings>, arp: string, k: number, steps = 12) {
  const player = createImprovPlayer(createImprovModel(settings(over)))
  let prev: LineNote | null = null
  let dir: Direction = 1
  const out: string[] = []
  for (let step = 0; step < steps; step++) {
    const r = player.next(k, ARP_PATTERNS[arp], step, prev, dir, step % 2 === 0)
    if (!r) {
      out.push('null')
      continue
    }
    prev = r.note
    dir = r.dir
    out.push(r.note.cell ? `${r.note.midi}@${r.note.cell}` : String(r.note.midi))
  }
  return out.join(' ')
}

describe('neck cells', () => {
  it('lists every fret of every string, string by string', () => {
    const cells = neckCells(GUITAR_TUNING)
    expect(cells).toHaveLength(6 * (NECK_FRETS + 1))
    expect(cells[0]).toEqual({ string: 0, fret: 0, midi: 40, cell: '0:0' })
    expect(cells[NECK_FRETS + 1]).toEqual({ string: 1, fret: 0, midi: 45, cell: '1:0' })
  })

  it('keeps the cells of a chord on the chosen strings', () => {
    const strings = triadStrings([0, 3])
    expect(strings).toEqual([0, 1, 2, 3, 4, 5])
    const g = chordCells(neckCells(GUITAR_TUNING, triadStrings([2])), chords[1])
    expect(new Set(g.map((c) => c.string))).toEqual(new Set([2, 3, 4]))
    expect(g.every((c) => [7, 11, 2].includes(c.midi % 12))).toBe(true)
  })

  it('picks the string whose fret is nearest, first string on ties', () => {
    expect(nearestCell(GUITAR_TUNING, 64, 5)).toEqual({ string: 4, fret: 5, midi: 64, cell: '4:5' })
    expect(nearestCell(GUITAR_TUNING, 30, 5)).toBeNull()
    expect(nearestCell(GUITAR_TUNING, 100, 5)).toBeNull()
  })

  it('falls back to the scale view on piano for positions', () => {
    expect(resolveNeckMode('positions', true)).toBe('scale')
    expect(resolveNeckMode('positions', false)).toBe('positions')
    expect(resolveNeckMode('triads', true)).toBe('triads')
  })
})

describe('neck marks', () => {
  const digest = (v: ReturnType<typeof viewOf>) => ({
    count: v.marks.length,
    lines: v.lines.length,
    hash: hash(JSON.stringify(v.marks) + JSON.stringify(v.lines)),
  })

  it('pins the scale view', () => {
    expect(digest(viewOf({}))).toEqual({ count: 59, lines: 0, hash: 'ca0223dc' })
  })

  it('pins the scale per chord with pentatonics', () => {
    expect(digest(viewOf({ follow: 'chord', penta: true }))).toEqual({ count: 59, lines: 0, hash: '626bdb75' })
  })

  it('pins a position', () => {
    expect(digest(viewOf({ neckMode: 'positions', position: 2 }))).toEqual({ count: 59, lines: 0, hash: '2ef20b00' })
  })

  it('draws the whole 3NPS position at full strength, with its root marks and the rest of the scale pushed back', () => {
    const v = viewOf({ neckMode: 'positions', position: 2 })
    const lit = v.marks.filter((m) => !m.fade)
    expect(lit).toHaveLength(18)
    expect(lit.map((m) => `${m.string}:${m.fret}`).sort()).toEqual([...v.position!.cells].sort())
    expect(v.positionName).toBe('3NPS 3 · frets 0-5')
    const roots = v.marks.filter((m) => m.tone === 's1')
    expect(roots.length).toBeGreaterThan(0)
    expect(roots.every((m) => (GUITAR_TUNING[m.string] + m.fret) % 12 === v.chord.root.pc)).toBe(true)
    expect(v.marks.some((m) => m.fade === 'scale')).toBe(true)
    const bare = buildImprovView(
      createImprovModel(settings({ neckMode: 'positions', position: 2 })),
      1,
      'current',
      false,
    )
    expect(bare.marks.every((m) => !m.fade)).toBe(true)
  })

  it('falls back to the full scale when the mode has no pentatonic', () => {
    const minor = scaleNotes(parseNote('A'), getMode('harmonic-0'))
    const model = createImprovModel(
      settings({ scale: minor, chords: [0, 3].map((d) => buildChord(minor, d)), mode: 'harmonic-0', penta: true }),
    )
    expect(model.hasPenta).toBe(false)
    expect(model.keyPositions).toHaveLength(7)
    expect(model.positionSystem).toBe('3nps')
    expect(buildImprovView(model, 0, 'current').pentaFallback).toBe(true)
  })

  it('takes the key position as pentatonic boxes when the mode has one', () => {
    const model = createImprovModel(settings({ penta: true }))
    expect(model.hasPenta).toBe(true)
    expect(model.keyPositions).toHaveLength(5)
    expect(model.positionSystem).toBe('pentatonic')
  })

  it('moves to the closest playable position when the chosen one does not fit', () => {
    const minor = scaleNotes(parseNote('C'), getMode('major-5'))
    const model = createImprovModel(settings({ scale: minor, mode: 'major-5', neckMode: 'positions', position: 2 }))
    expect(model.keyPositions[2].available).toBe(false)
    expect(model.keyPositions[model.positionIndex].available).toBe(true)
  })

  it('follows the chord with a box built from its own scale, nearest to the key box', () => {
    const base = { neckMode: 'positions' as const, follow: 'chord' as const, penta: true, position: 0 }
    const model = createImprovModel(settings(base))
    const key = model.keyPositions[model.positionIndex]
    for (let i = 0; i < chords.length; i++) {
      const own = model.positionFor(i)
      expect(own.cells.size).toBe(12)
      const allowed = new Set(model.scaleFor(i).tones.map((t) => t.pc))
      expect(allowed.size).toBe(5)
      expect([...own.cells].every((c) => allowed.has((GUITAR_TUNING[+c.split(':')[0]] + +c.split(':')[1]) % 12))).toBe(
        true,
      )
      expect(Math.abs((own.minFret + own.maxFret) / 2 - (key.minFret + key.maxFret) / 2)).toBeLessThanOrEqual(6)
    }
  })

  it('plays the cells it draws, in key and chord mode', () => {
    for (const follow of ['key', 'chord'] as const) {
      for (const penta of [false, true]) {
        const over = { neckMode: 'positions' as const, follow, penta, position: 1 }
        const model = createImprovModel(settings(over))
        const player = createImprovPlayer(model)
        for (let i = 0; i < chords.length; i++) {
          const drawn = buildImprovView(model, i, 'current')
            .marks.filter((m) => !m.fade)
            .map((m) => `${m.string}:${m.fret}`)
          expect(
            player
              .pool(i)
              .map((n) => n.cell)
              .sort(),
            `${follow} ${penta} ${i}`,
          ).toEqual(drawn.sort())
        }
      }
    }
  })

  it('pins the triads of the current chord', () => {
    expect(digest(viewOf({ neckMode: 'triads' }))).toEqual({ count: 59, lines: 4, hash: '6bed330e' })
  })

  it('pins the triads of every chord', () => {
    const v = viewOf({ neckMode: 'triads', stringSets: [0, 3] }, 1, 'all')
    expect(digest(v)).toEqual({ count: 59, lines: 29, hash: '854d711a' })
    expect(v.showAll).toBe(true)
  })

  it('pins the keyboard marks', () => {
    const keys = (over: Partial<ImprovSettings>) => {
      const m = viewOf(over).keyMarks
      return { count: m.size, hash: hash(JSON.stringify([...m])) }
    }
    expect(keys({})).toEqual({ count: 14, hash: '48781fea' })
    expect(keys({ neckMode: 'triads' }).count).toBe(14)
  })

  it('colors by the chosen reference whatever the scale follows', () => {
    const at = (follow: 'key' | 'chord') =>
      new Map(
        buildImprovView(createImprovModel(settings({ follow })), 1, 'current', true, 'chord').marks.map((m) => [
          `${m.string}:${m.fret}`,
          m.tone,
        ]),
      )
    const key = at('key')
    const chord = at('chord')
    const shared = [...key.keys()].filter((cell) => chord.has(cell))
    expect(shared.length).toBeGreaterThan(20)
    for (const cell of shared) expect(chord.get(cell), cell).toBe(key.get(cell))
  })

  it('names the degree of every note and rings the chord tones when colors are relative to the key', () => {
    const v = buildImprovView(createImprovModel(settings({ follow: 'chord' })), 1, 'current', true, 'key')
    expect(v.ringed).toBe(true)
    for (const m of v.marks) expect(m.role).toMatch(/^degree \d/)
    for (const m of v.marks) expect(m.label).toMatch(/^[A-G][♯♭]?$/)
    const ringed = v.marks.filter((m) => m.target)
    expect(ringed.length).toBeGreaterThan(0)
    expect(ringed.every((m) => v.chord.tones.some((t) => t.pc === (GUITAR_TUNING[m.string] + m.fret) % 12))).toBe(true)
    const byChord = buildImprovView(createImprovModel(settings({ follow: 'chord' })), 1, 'current', true, 'chord')
    expect(byChord.ringed).toBe(false)
    expect(byChord.marks.some((m) => m.target)).toBe(false)
  })

  it('flags the chord tones of a static scale as targets', () => {
    const v = viewOf({})
    expect(v.staticScale).toBe(true)
    const targets = v.marks.filter((m) => m.target)
    expect(targets.length).toBeGreaterThan(0)
    expect(targets.every((m) => [7, 11, 2].includes((GUITAR_TUNING[m.string] + m.fret) % 12))).toBe(true)
  })

  it('reports a chord without a pentatonic only when it matters', () => {
    const minorKey = scaleNotes(parseNote('C'), getMode('melodic-6'))
    const odd = [0, 1, 2, 5].map((d) => buildChord(minorKey, d))
    const base = { scale: minorKey, chords: odd, mode: 'melodic-6', follow: 'chord' as const, penta: true }
    const flags = odd.map((_, i) => buildImprovView(createImprovModel(settings(base)), i, 'current').noPentaOnChord)
    expect(flags.some(Boolean)).toBe(true)
    expect(buildImprovView(createImprovModel(settings({ ...base, penta: false })), 0, 'current').noPentaOnChord).toBe(
      false,
    )
  })
})

describe('sounding overlay', () => {
  const v = viewOf({})

  it('lights the cell that is playing and unfades it', () => {
    const marks = neckWithSounding(v, { midi: 52, cell: '2:2' })
    const base = v.marks.find((m) => m.string === 2 && m.fret === 2)
    expect(marks.filter((m) => m.sounding)).toEqual([{ ...base, fade: undefined, sounding: true }])
    expect(marks).toHaveLength(v.marks.length)
  })

  it('draws a mark for a sounding note that is not on the neck yet', () => {
    const triads = viewOf({ neckMode: 'triads' }, 1, 'all', false)
    const marks = neckWithSounding(triads, { midi: 40 })
    expect(marks).toHaveLength(triads.marks.length + 1)
    expect(marks.at(-1)).toMatchObject({ string: 0, fret: 0, tone: 'scale', sounding: true })
  })

  it('leaves the base marks alone when nothing sounds', () => {
    expect(neckWithSounding(v, null)).toBe(v.marks)
    expect(keysWithSounding(v, null)).toBe(v.keyMarks)
  })

  it('folds the sounding note into the keyboard range without touching the base map', () => {
    const keys = keysWithSounding(v, { midi: 90 })
    const lit = [...keys].filter(([, m]) => m.sounding)
    expect(lit).toHaveLength(1)
    expect(lit[0][0]).toBeGreaterThanOrEqual(KEYBOARD_RANGE[0])
    expect(lit[0][0]).toBeLessThanOrEqual(KEYBOARD_RANGE[1])
    expect([...v.keyMarks.values()].some((m) => m.sounding)).toBe(false)
  })
})

describe('improv notes', () => {
  it('walks the scale line on the guitar', () => {
    expect(line({}, 'line', 1)).toBe('55 57 59 60 62 64 67 69 71 72 71 69')
  })

  it('walks the scale line on the piano', () => {
    expect(line({ piano: true }, 'line', 0)).toBe('48 50 52 53 55 57 60 62 64 65 67 69')
  })

  it('runs an arpeggio inside the position box', () => {
    const positions = { neckMode: 'positions' as const, position: 2 }
    expect(line(positions, 'up', 1)).toBe(
      '43@0:3 47@1:2 50@2:0 55@3:0 43@0:3 47@1:2 50@2:0 55@3:0 43@0:3 47@1:2 50@2:0 55@3:0',
    )
    expect(line(positions, 'line', 2)).toBe(
      '45@1:0 47@1:2 48@1:3 50@2:0 52@2:2 53@2:3 57@3:2 59@3:4 60@4:1 62@4:3 64@4:5 65@5:1',
    )
  })

  it('goes through the triad inversions', () => {
    expect(line({ neckMode: 'triads' }, 'inversions', 1)).toBe(
      '50@2:0 55@3:0 59@4:0 55@2:5 59@3:4 62@4:3 59@2:9 62@3:7 67@4:8 62@2:12 67@3:12 71@4:12',
    )
    expect(line({ neckMode: 'triads', piano: true }, 'inversions', 1)).toBe('55 59 62 59 62 67 62 67 71 55 59 62')
  })

  it('arpeggiates triads on the selected strings', () => {
    expect(line({ neckMode: 'triads', stringSets: [1, 2] }, 'upDown', 3)).toBe(
      '53@1:8 57@2:7 60@2:10 65@3:10 60@2:10 57@2:7 53@1:8 57@2:7 60@2:10 65@3:10 60@2:10 57@2:7',
    )
  })

  it('arpeggiates over the neck and the keys', () => {
    expect(line({}, 'alberti', 1)).toBe(
      '67@5:3 74@5:10 71@5:7 74@5:10 67@5:3 74@5:10 71@5:7 74@5:10 67@5:3 74@5:10 71@5:7 74@5:10',
    )
    expect(line({}, 'twoOctaves', 3)).toBe(
      '53@2:3 57@3:2 60@3:5 65@4:6 69@5:5 72@5:8 77@5:13 72@5:8 69@5:5 65@4:6 60@3:5 57@3:2',
    )
    expect(line({ piano: true }, 'travis', 2)).toBe('57 69 60 72 57 76 60 69 57 69 60 72')
  })

  it('clamps a chord index past the end to the last chord', () => {
    expect(line({}, 'line', 9)).toBe(line({}, 'line', 3))
  })

  it('returns the same note for the same inputs, whatever the call order', () => {
    const player = createImprovPlayer(createImprovModel(settings({ neckMode: 'triads' })))
    const call = (k: number, step: number) => player.next(k, ARP_PATTERNS.up, step, null, 1, true)
    const forward = [0, 1, 2, 3].map((k) => call(k, 2))
    const backward = [3, 2, 1, 0].map((k) => call(k, 2)).reverse()
    expect(backward).toEqual(forward)
  })

  // Triad arpeggios return before the generic neck path, so nothing there can depend on the triad shapes.
  it.each([false, true])('never reaches the generic path in triad mode (piano: %s)', (piano) => {
    for (const stringSets of [[2], [0, 3]]) {
      const player = createImprovPlayer(createImprovModel(settings({ neckMode: 'triads', piano, stringSets })))
      const strings = new Set(triadStrings(stringSets))
      for (const [id, pattern] of Object.entries(ARP_PATTERNS)) {
        if (pattern.kind !== 'pattern') continue
        for (let k = 0; k < chords.length; k++) {
          for (let step = 0; step < 24; step++) {
            const r = player.next(k, pattern, step, null, 1, true)
            expect(r, id).not.toBeNull()
            if (piano) {
              expect(r!.note.cell, id).toBeUndefined()
              continue
            }
            const [string, fret] = r!.note.cell!.split(':').map(Number)
            expect(strings.has(string), id).toBe(true)
            expect(GUITAR_TUNING[string] + fret, id).toBe(r!.note.midi)
          }
        }
      }
    }
  })
})
