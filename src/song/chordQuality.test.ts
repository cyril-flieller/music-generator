import { describe, expect, it } from 'vitest'
import { demoSong } from '../demos/build'
import { noteName } from '../theory/notes'
import { FEELS, feelOf, presetByName, type Slot } from '../theory/presets'
import { applyPreset } from '../theory/progression'
import { mod } from '../theory/notes'
import type { Action } from './actions'
import { deriveScene, sceneChords } from './derive'
import { counter, songWith } from './fixtures'
import { initEditor, reducer, type EditorState } from './reducer'
import { parseSong, serializeSong } from './serialization'

const A_MINOR = { key: 'A', mode: 'major-5' } as const

const withSlots = (slots: Slot[]): EditorState => {
  const source = 'Pop axis add9'
  const progression = applyPreset(presetByName(source), [])
  const s = initEditor(
    {
      ...A_MINOR,
      progression: { ...progression, slots: progression.slots.map((x, i) => ({ ...x, id: i + 1 })) },
      feel: FEELS[feelOf(presetByName(source))],
    },
    counter(),
  )
  const chords = { ...s.editor.draft.chords, slots }
  return { ...s, editor: { ...s.editor, draft: { ...s.editor.draft, chords } } }
}

const slots = (s: EditorState) => s.editor.draft.chords.slots
const act = (s: EditorState, ...actions: Action[]) => actions.reduce(reducer, s)
const slot = (degree: number, extra: Partial<Slot> = {}): Slot => ({ degree, type: 'triad', locked: false, ...extra })

describe('a triad outside the mode in a scene', () => {
  const state = () => withSlots([slot(0), slot(3, { quality: 'major' }), slot(4, { quality: 'major' }), slot(0)])

  it('is derived from the slot: D major and E major over A minor', () => {
    const chords = sceneChords(state().editor.draft.chords)
    expect(chords.map((c) => c.symbol)).toEqual(['Am', 'D', 'E', 'Am'])
    expect(chords.map((c) => c.roman)).toEqual(['i', 'IV', 'V', 'i'])
    expect(chords[1].tones.map(noteName)).toEqual(['D', 'F♯', 'A'])
  })

  it('reaches the bass line and the voicings of the derived scene', () => {
    const d = deriveScene({ ...state().editor.draft, bass: null })
    expect(d.chords[1].tones.map((t) => t.pc)).toContain(6)
    expect(d.piano[1].map((m) => mod(m, 12))).toContain(6)
    expect(d.piano[1].map((m) => mod(m, 12))).not.toContain(5)
  })

  it('clears the quality when an unlocked slot is rerolled, whatever the progression', () => {
    expect(slots(act(state(), { type: 'progression/reroll', index: 1, seed: 3 }))[1].quality).toBeUndefined()
    expect(slots(act(state(), { type: 'progression/vary', seed: 3 })).every((x) => x.quality === undefined)).toBe(true)
  })

  it('keeps the quality of a locked slot through a reroll and a vary', () => {
    const s = act(state(), { type: 'progression/toggleLock', index: 1 })
    expect(slots(act(s, { type: 'progression/reroll', index: 1, seed: 3 }))[1]).toEqual(
      slot(3, { quality: 'major', locked: true }),
    )
    const varied = act(s, { type: 'progression/vary', seed: 9 })
    expect(slots(varied)[1].quality).toBe('major')
    expect(slots(varied)[2].quality).toBeUndefined()
  })

  it('clears the quality when the degree is set, and keeps it on a locked slot', () => {
    const s = state()
    expect(slots(act(s, { type: 'progression/setDegree', index: 1, degree: 5 }))[1]).toEqual(slot(5))
    const locked = act(s, { type: 'progression/toggleLock', index: 1 })
    expect(slots(act(locked, { type: 'progression/setDegree', index: 1, degree: 5 }))[1]).toEqual(
      slot(5, { quality: 'major', locked: true }),
    )
  })

  it('keeps the quality when the type is set: a seventh on E major is E7', () => {
    const s = act(state(), { type: 'progression/setType', index: 2, chordType: '7' })
    expect(slots(s)[2]).toEqual(slot(4, { type: '7', quality: 'major' }))
    expect(sceneChords(s.editor.draft.chords)[2].symbol).toBe('E7')
  })

  it('keeps the quality when slots are swapped', () => {
    const s = act(state(), { type: 'progression/swap', from: 1, to: 3 })
    expect(slots(s).map((x) => x.quality)).toEqual([undefined, undefined, 'major', 'major'])
  })

  it('flags the progression as modified', () => {
    const s = act(
      state(),
      { type: 'progression/toggleLock', index: 1 },
      { type: 'progression/choose', source: 'Pop axis add9', seed: 1, groove: false },
    )
    expect(s.editor.draft.chords.modified).toBe(true)
  })
})

describe('a triad outside the mode in a file', () => {
  const song = () => {
    const s = songWith([[]])
    const scene = s.scenes[s.parts[0].sceneId]
    scene.chords.key = 'A'
    scene.chords.mode = 'major-5'
    scene.chords.slots = [
      slot(0),
      slot(3, { quality: 'major' }),
      slot(4, { quality: 'minor', locked: true }),
      slot(5, { type: '7' }),
    ]
    return { s, scene }
  }
  const read = (value: unknown) => {
    const r = parseSong(JSON.stringify(value))
    if (!r.ok) throw new Error(r.error)
    return r.song
  }

  it('comes back from a save as it went in', () => {
    const { s, scene } = song()
    expect(read(JSON.parse(serializeSong(s))).scenes[s.parts[0].sceneId].chords.slots).toEqual(scene.chords.slots)
  })

  it('reads an absent quality as diatonic and writes none', () => {
    const { s } = song()
    const json = JSON.parse(serializeSong(s))
    const raw = json.scenes[s.parts[0].sceneId].chords.slots
    expect('quality' in raw[0]).toBe(false)
    expect(read(json).scenes[s.parts[0].sceneId].chords.slots[0]).toEqual(slot(0))
  })

  it('keeps a quality on a type that takes it and drops one it does not know', () => {
    const { s } = song()
    const json = JSON.parse(serializeSong(s))
    const raw = json.scenes[s.parts[0].sceneId].chords.slots
    raw[0] = { ...raw[0], type: '7', quality: 'major' }
    raw[1] = { ...raw[1], quality: 'diminished' }
    const back = read(json).scenes[s.parts[0].sceneId].chords.slots
    expect(back[0]).toEqual(slot(0, { type: '7', quality: 'major' }))
    expect(back[1]).toEqual(slot(3))
  })
})

describe('a demo with a chord outside the mode', () => {
  it('reads 4:maj and 2:min as a triad with a quality', () => {
    const song = demoSong(
      'Test',
      90,
      [{ name: 'A', scene: { ...A_MINOR, chords: '1 4:maj 2:min 5:7', rhythm: 'sustain', sound: 'keys' } }],
      { newId: counter() },
    )
    const scene = song.scenes[song.parts[0].sceneId]
    expect(scene.chords.slots).toEqual([
      slot(0),
      slot(3, { quality: 'major' }),
      slot(1, { quality: 'minor' }),
      slot(4, { type: '7' }),
    ])
    expect(sceneChords(scene.chords).map((c) => c.symbol)).toEqual(['Am', 'D', 'Bm', 'Em7'])
  })
})
