import { describe, expect, it } from 'vitest'
import { demoSong, slotsOf } from '../demos/build'
import { FEELS, presetByName, type Slot } from '../theory/presets'
import { applyPreset } from '../theory/progression'
import type { Action } from './actions'
import { describeAction } from './describe'
import { sceneChords } from './derive'
import { counter, songWith } from './fixtures'
import { COALESCE_MS, historyReducer, initHistory, undoLabel } from './history'
import { initEditor, reducer, type EditorState } from './reducer'
import { parseSong, serializeSong } from './serialization'

const slot = (degree: number, extra: Partial<Slot> = {}): Slot => ({ degree, type: 'triad', locked: false, ...extra })

function inKey(key: string, mode: string): EditorState {
  const progression = applyPreset(presetByName('Pop axis add9'), [])
  const slots = progression.slots.map((x, i) => ({ ...x, id: i + 1 }))
  return initEditor({ key, mode, progression: { ...progression, slots }, feel: FEELS.pop }, counter())
}

const act = (s: EditorState, ...actions: Action[]) => actions.reduce(reducer, s)
const slotAt = (s: EditorState, i: number) => s.editor.draft.chords.slots[i]
const symbols = (s: EditorState) => sceneChords(s.editor.draft.chords).map((c) => c.symbol)

describe('the chord options as actions', () => {
  const start = () => inKey('C', 'major-0')

  it('moves the root of a chord and reads it as major', () => {
    const s = act(
      start(),
      { type: 'progression/setDegree', index: 0, degree: 6 },
      { type: 'progression/setType', index: 0, chordType: 'triad' },
      { type: 'progression/setAlter', index: 0, alter: -1 },
    )
    expect(slotAt(s, 0)).toMatchObject({ degree: 6, type: 'triad', alter: -1 })
    expect(symbols(s)[0]).toBe('B♭')
    expect(s.editor.draft.chords.modified).toBe(true)
  })

  it('puts the root back with null', () => {
    const s = act(
      start(),
      { type: 'progression/setAlter', index: 0, alter: 1 },
      { type: 'progression/setAlter', index: 0, alter: null },
    )
    expect(slotAt(s, 0)).not.toHaveProperty('alter')
  })

  it('builds a seventh from the chosen triad and takes the colour of the seventh', () => {
    const s = act(
      start(),
      { type: 'progression/setDegree', index: 1, degree: 6 },
      { type: 'progression/setAlter', index: 1, alter: -1 },
      { type: 'progression/setType', index: 1, chordType: '7' },
    )
    expect(symbols(s)[1]).toBe('B♭7')
    const major = act(s, { type: 'progression/setSeventh', index: 1, seventh: 'major' })
    expect(symbols(major)[1]).toBe('B♭maj7')
    expect(slotAt(major, 1)).toMatchObject({ alter: -1, type: '7', seventh: 'major' })
    const back = act(major, { type: 'progression/setSeventh', index: 1, seventh: null })
    expect(slotAt(back, 1)).not.toHaveProperty('seventh')
  })

  it('drops what the new choice does not take', () => {
    const seventh = act(
      start(),
      { type: 'progression/setQuality', index: 0, quality: 'major' },
      { type: 'progression/setType', index: 0, chordType: '9' },
      { type: 'progression/setSeventh', index: 0, seventh: 'major' },
    )
    expect(slotAt(seventh, 0)).toMatchObject({ type: '9', seventh: 'major' })
    const dim = act(seventh, { type: 'progression/setQuality', index: 0, quality: 'dim' })
    expect(slotAt(dim, 0)).toMatchObject({ type: 'triad', quality: 'dim' })
    expect(slotAt(dim, 0)).not.toHaveProperty('seventh')
    const typed = act(seventh, { type: 'progression/setType', index: 0, chordType: 'triad' })
    expect(slotAt(typed, 0)).not.toHaveProperty('seventh')
    expect(slotAt(typed, 0)).toMatchObject({ quality: 'major' })
  })

  it('clears every part of an alteration with the degree, unless the slot is locked', () => {
    const altered = act(
      start(),
      { type: 'progression/setQuality', index: 1, quality: 'major' },
      { type: 'progression/setAlter', index: 1, alter: -1 },
      { type: 'progression/setType', index: 1, chordType: '7' },
      { type: 'progression/setSeventh', index: 1, seventh: 'major' },
    )
    const moved = act(altered, { type: 'progression/setDegree', index: 1, degree: 5 })
    expect(slotAt(moved, 1)).toEqual(slot(5, { type: '7' }))
    const locked = act(altered, { type: 'progression/toggleLock', index: 1 })
    expect(slotAt(act(locked, { type: 'progression/setDegree', index: 1, degree: 5 }), 1)).toMatchObject({
      degree: 5,
      alter: -1,
      quality: 'major',
      seventh: 'major',
      locked: true,
    })
  })

  it('clears every part of it on a reroll, and keeps it on a locked slot', () => {
    const altered = act(
      start(),
      { type: 'progression/setAlter', index: 2, alter: -1 },
      { type: 'progression/setQuality', index: 2, quality: 'minor' },
    )
    const rerolled = act(altered, { type: 'progression/reroll', index: 2, seed: 4 })
    expect(slotAt(rerolled, 2)).not.toHaveProperty('alter')
    expect(slotAt(rerolled, 2)).not.toHaveProperty('quality')
    const kept = act(altered, { type: 'progression/toggleLock', index: 2 }, { type: 'progression/vary', seed: 4 })
    expect(slotAt(kept, 2)).toMatchObject({ alter: -1, quality: 'minor' })
  })

  it('has a label of its own and one undo step each', () => {
    const labels: [Action, string][] = [
      [{ type: 'progression/setQuality', index: 0, quality: 'minor' }, 'Change chord quality'],
      [{ type: 'progression/setAlter', index: 0, alter: -1 }, 'Change chord root'],
      [{ type: 'progression/setSeventh', index: 0, seventh: 'major' }, 'Change chord seventh'],
    ]
    for (const [action, label] of labels) {
      expect(describeAction(action, start())).toEqual({ kind: 'record', label })
    }
    const base = act(
      start(),
      { type: 'progression/setQuality', index: 0, quality: 'major' },
      { type: 'progression/setType', index: 0, chordType: '7' },
    )
    let h = initHistory(base)
    for (const [i, [action]] of labels.entries())
      h = historyReducer(h, { type: 'act', action, at: i * COALESCE_MS * 4 })
    expect(h.past.map((step) => step.label)).toEqual(labels.map(([, label]) => label))
    expect(undoLabel(h)).toBe('Change chord seventh')
    const undone = historyReducer(h, { type: 'undo' })
    expect(undoLabel(undone)).toBe('Change chord root')
  })
})

describe('an altered chord in a file', () => {
  const full: Slot[] = [
    slot(0),
    slot(6, { alter: -1 }),
    slot(5, { alter: -1, type: '7', seventh: 'major', locked: true }),
    slot(3, { alter: 1, quality: 'dim' }),
    slot(4, { quality: 'aug' }),
    slot(4, { quality: 'major', type: '9', seventh: 'dominant' }),
  ]
  const song = (slots: unknown[]) => {
    const s = songWith([[]])
    const scene = s.scenes[s.parts[0].sceneId]
    scene.chords.slots = slots as Slot[]
    return { s, id: s.parts[0].sceneId }
  }
  const read = (value: unknown) => {
    const r = parseSong(JSON.stringify(value))
    if (!r.ok) throw new Error(r.error)
    return r.song
  }
  const back = (slots: unknown[]) => {
    const { s, id } = song(slots)
    return read(JSON.parse(JSON.stringify(s))).scenes[id].chords.slots
  }

  it('comes back from a save as it went in', () => {
    const { s, id } = song(full)
    expect(read(JSON.parse(serializeSong(s))).scenes[id].chords.slots).toEqual(full)
  })

  it('writes nothing for a diatonic chord', () => {
    const { s, id } = song([slot(0), slot(1, { alter: -1 })])
    const raw = JSON.parse(serializeSong(s)).scenes[id].chords.slots
    expect(Object.keys(raw[0]).sort()).toEqual(['degree', 'locked', 'type'])
  })

  it('drops an alter that is not a flat or a sharp, and a quality or a seventh it does not know', () => {
    const [a, b, c] = back([
      { ...slot(0), alter: 2 },
      { ...slot(1), alter: 0, quality: 'diminished' },
      { ...slot(2), quality: 'major', seventh: 'lydian', type: '7' },
    ])
    expect(a).toEqual(slot(0))
    expect(b).toEqual(slot(1))
    expect(c).toEqual(slot(2, { quality: 'major', type: '7' }))
  })

  it('drops a seventh a diatonic chord or a type without one cannot take', () => {
    const result = back([
      { ...slot(0), type: '7', seventh: 'major' },
      { ...slot(1), quality: 'major', seventh: 'major' },
      { ...slot(2), quality: 'dim', type: '7', seventh: 'major' },
      { ...slot(3), quality: 'major', type: '7sus4', seventh: 'major' },
      { ...slot(4), quality: 'major', type: '7', seventh: 'minor' },
    ])
    expect(result).toEqual([
      slot(0, { type: '7' }),
      slot(1, { quality: 'major' }),
      slot(2, { quality: 'dim', type: '7' }),
      slot(3, { quality: 'major', type: '7sus4' }),
      slot(4, { quality: 'major', type: '7' }),
    ])
  })

  it('makes a triad of a type the quality does not take', () => {
    const [a, b] = back([
      { ...slot(0), quality: 'dim', type: 'sus4' },
      { ...slot(1), quality: 'aug', type: '9' },
    ])
    expect(a).toEqual(slot(0, { quality: 'dim' }))
    expect(b).toEqual(slot(1, { quality: 'aug' }))
  })

  it('reads a save of the previous quality row as it was', () => {
    expect(back([{ ...slot(3), quality: 'major' }])).toEqual([slot(3, { quality: 'major' })])
  })
})

describe('the demo grammar for chords outside the key', () => {
  it('keeps the tokens that were there', () => {
    expect(slotsOf('1 5:7 6:sus2 4:maj 2:min')).toEqual([
      slot(0),
      slot(4, { type: '7' }),
      slot(5, { type: 'sus2' }),
      slot(3, { quality: 'major' }),
      slot(1, { quality: 'minor' }),
    ])
  })

  it('reads a b or a # in front as the root moved, a quality as the triad', () => {
    expect(slotsOf('b7:maj #4:dim b3 #1:min')).toEqual([
      slot(6, { alter: -1, quality: 'major' }),
      slot(3, { alter: 1, quality: 'dim' }),
      slot(2, { alter: -1 }),
      slot(0, { alter: 1, quality: 'minor' }),
    ])
  })

  it('reads a quality and a type, in any order', () => {
    const expected = slot(4, { quality: 'major', type: '7' })
    expect(slotsOf('5:maj:7')).toEqual([expected])
    expect(slotsOf('5:7:maj')).toEqual([expected])
    expect(slotsOf('2:aug:7')).toEqual([slot(1, { quality: 'aug', type: '7' })])
  })

  it('reads a seventh word as a 7 chord, or as the seventh of the type named', () => {
    expect(slotsOf('b7:maj:maj7')).toEqual([slot(6, { alter: -1, quality: 'major', type: '7', seventh: 'major' })])
    expect(slotsOf('5:maj:9:maj7')).toEqual([slot(4, { quality: 'major', type: '9', seventh: 'major' })])
    expect(slotsOf('7:dim:dim7')).toEqual([slot(6, { quality: 'dim', type: '7', seventh: 'minor' })])
    expect(slotsOf('5:maj:dom7')).toEqual([slot(4, { quality: 'major', type: '7', seventh: 'dominant' })])
  })

  it('throws on a word it does not know', () => {
    expect(() => slotsOf('5:major')).toThrow('Unknown chord part "major" in "5:major"')
  })

  it('builds the chords of a song', () => {
    const song = demoSong(
      'Test',
      90,
      [
        {
          name: 'A',
          scene: { key: 'C', mode: 'major-0', chords: '1 b7 b6:maj:maj7 5:maj:7', rhythm: 'sustain', sound: 'keys' },
        },
      ],
      { newId: counter() },
    )
    const scene = song.scenes[song.parts[0].sceneId]
    expect(sceneChords(scene.chords).map((c) => c.symbol)).toEqual(['C', 'B♭', 'A♭maj7', 'G7'])
    expect(sceneChords(scene.chords).map((c) => c.roman)).toEqual(['I', '♭VII', '♭VImaj7', 'V7'])
  })
})

describe('the demo grammar for the tie of a chord', () => {
  const ties = (chords: string) => slotsOf(chords).map((s) => s.tie)

  it('ties a chord to the next with a ~ after it', () => {
    expect(ties('1~ 4 5~ 1')).toEqual([true, undefined, true, undefined])
    expect(slotsOf('1~ 4')[1]).not.toHaveProperty('tie')
  })

  it('reads a tie on a chord with parts, a dynamic or a moved root', () => {
    expect(slotsOf('mp b7:maj:7~ 1')[0]).toEqual(
      slot(6, { alter: -1, quality: 'major', type: '7', dynamic: 0.6, tie: true }),
    )
  })

  it('ignores a tie on the last chord', () => {
    expect(ties('1 4~')).toEqual([undefined, undefined])
    expect(slotsOf('1 4~')[1]).not.toHaveProperty('tie')
  })
})

describe('the demo grammar for the dynamic of a chord', () => {
  const levels = (chords: string) => slotsOf(chords).map((s) => s.dynamic)

  it('keeps a dynamic marking in force until the next one', () => {
    expect(levels('1 pp 5 6 f 4 1')).toEqual([undefined, 0.3, 0.3, 0.85, 0.85])
  })

  it('reads ff as the level of a chord without a dynamic', () => {
    expect(levels('p 1 ff 5')).toEqual([0.45, undefined])
    expect(slotsOf('p 1 ff 5')[1]).not.toHaveProperty('dynamic')
  })

  it('leaves the other parts of a chord as they were', () => {
    expect(slotsOf('mp 5:maj:7')).toEqual([slot(4, { quality: 'major', type: '7', dynamic: 0.6 })])
  })

  it('does not count a marking as a chord', () => {
    expect(slotsOf('p 1 5 f 1 4')).toHaveLength(4)
  })
})
