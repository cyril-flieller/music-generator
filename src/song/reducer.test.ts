import { describe, expect, it } from 'vitest'
import { DRUM_PATTERNS, patternRows } from '../theory/drums'
import { RHYTHMS, defaultStyleRhythm, styleRhythmsFor } from '../theory/bassRhythms'
import { CHORD_RHYTHMS } from '../theory/comping'
import { fitsMeter, type Meter } from '../theory/time'
import { FEELS, PRESETS, feelOf, presetByName, presetChords } from '../theory/presets'
import {
  RANDOM,
  anotherPreset,
  applyPreset,
  randomKey,
  randomKeyAndMode,
  randomProgression,
  rerolled,
  reseed,
  type KeyedSlot,
  type Progression,
} from '../theory/progression'
import { parseNote } from '../theory/notes'
import { pick, seededRng } from '../theory/random'
import { CHORD_SOUNDS } from '../audio/instruments'
import { getMode, scaleNotes } from '../theory/scales'
import { forcedOf } from '../voicing/choices'
import { TUNINGS, findShapes, voiceGuitar } from '../voicing/guitar'
import { pianoVoicings, voicePiano } from '../voicing/piano'
import type { Action } from './actions'
import { describeAction } from './describe'
import { chordsOf, sceneBassLine, sceneChords, sceneScale } from './derive'
import { initEditor, reducer, type EditorState } from './reducer'
import { DEFAULT_MIX } from '../audio'
import { counter, fullScene, songWith } from './fixtures'
import { defaultBass, defaultDrums, defaultMelody } from './scene'
import { sameNotes } from './voicing'
import { remapNote } from './transposeTracks'

const START_KEY = 'C'
const START_MODE = 'major-0'

function chordsOnly(source = 'Pop axis add9', key = START_KEY, mode = START_MODE): EditorState {
  const progression = applyPreset(presetByName(source), [])
  const slots = progression.slots.map((s, i) => ({ ...s, id: i + 1 }))
  const feel = FEELS[feelOf(presetByName(source))]
  return initEditor({ key, mode, progression: { ...progression, slots }, feel }, counter())
}

const act = (s: EditorState, ...actions: Action[]) => actions.reduce(reducer, s)

const start = (source = 'Pop axis add9', key = START_KEY, mode = START_MODE): EditorState =>
  act(
    chordsOnly(source, key, mode),
    { type: 'module/add', module: 'bass' },
    { type: 'module/add', module: 'drums' },
    { type: 'module/add', module: 'melody' },
  )
const chordsState = (s: EditorState) => s.editor.draft.chords
const keyed = (s: EditorState): Progression => ({
  source: chordsState(s).source,
  modified: chordsState(s).modified,
  slots: chordsState(s).slots.map((slot, i) => ({ ...slot, id: s.slotIds[i] })),
})
const plain = (slots: KeyedSlot[]) => slots.map(({ degree, type, locked }) => ({ degree, type, locked }))

describe('initEditor', () => {
  it('starts with the chords only, in the feel of the first progression, and an empty song', () => {
    const s = chordsOnly()
    const feel = FEELS[feelOf(presetByName('Pop axis add9'))]
    const { draft, partId } = s.editor
    expect(partId).toBeNull()
    expect(draft.chords.rhythm).toBe(feel.comp)
    expect([draft.bass, draft.drums, draft.melody]).toEqual([null, null, null])
    expect(draft.tracks).toEqual([])
    expect(s.song.bpm).toBe(90)
    expect(s.song.nextTrackId).toBe(1)
    expect(s.length).toBe(4)
    expect(s.slotIds).toEqual([1, 2, 3, 4])
  })

  it('starts the app with the chords only on a random key and preset', () => {
    const { draft } = initEditor().editor
    expect([draft.bass, draft.drums, draft.melody]).toEqual([null, null, null])
    expect(draft.chords.slots.length).toBeGreaterThan(0)
  })
})

describe('modules', () => {
  it('adds a module from the feel of the current preset', () => {
    const source = 'Jazz ii-V-I'
    const feel = FEELS[feelOf(presetByName(source))]
    const s = act(
      chordsOnly(source),
      { type: 'module/add', module: 'bass' },
      { type: 'module/add', module: 'drums' },
      { type: 'module/add', module: 'melody' },
    )
    const { draft } = s.editor
    expect(draft.bass).toMatchObject({ style: feel.bassStyle, rhythm: feel.bassRhythm, bars: [] })
    expect(draft.bass?.options).toEqual({ jazz: false, fill: false, styleRhythm: defaultStyleRhythm(feel.bassStyle) })
    expect(draft.drums).toMatchObject({ pattern: feel.drums, kit: 'acoustic', edits: null })
    expect(draft.melody).toEqual(defaultMelody())
  })

  it('adds a module with the defaults when the progression is random', () => {
    const random = act(chordsOnly(), { type: 'progression/choose', source: RANDOM, seed: 3, groove: false })
    const s = act(random, { type: 'module/add', module: 'bass' }, { type: 'module/add', module: 'drums' })
    expect(s.editor.draft.bass).toEqual(defaultBass())
    expect(s.editor.draft.drums).toEqual(defaultDrums())
  })

  it('leaves a module that is already there alone', () => {
    const s = act(start(), { type: 'bass/style', style: 'funk' })
    expect(reducer(s, { type: 'module/add', module: 'bass' })).toBe(s)
  })

  it('removes a module and ignores a module that is absent', () => {
    const s = act(start(), { type: 'module/remove', module: 'bass' }, { type: 'module/remove', module: 'drums' })
    expect(s.editor.draft.bass).toBeNull()
    expect(s.editor.draft.drums).toBeNull()
    expect(s.editor.draft.melody).not.toBeNull()
    expect(reducer(s, { type: 'module/remove', module: 'bass' })).toBe(s)
  })

  it('keeps the tracks when the melody goes away', () => {
    const s = act(
      start(),
      { type: 'tracks/add', notes: [], sound: 'lead' },
      { type: 'module/remove', module: 'melody' },
    )
    expect(s.editor.draft.melody).toBeNull()
    expect(s.editor.draft.tracks).toHaveLength(1)
  })

  it('does not bring a removed module back on a preset change or a regenerate', () => {
    const removed = act(
      start(),
      { type: 'module/remove', module: 'bass' },
      { type: 'module/remove', module: 'drums' },
      { type: 'module/remove', module: 'melody' },
    )
    const next = act(
      removed,
      { type: 'progression/choose', source: 'Jazz ii-V-I', seed: 1, groove: true },
      { type: 'progression/regenerate', seed: 5, groove: true },
      { type: 'progression/length', length: 6, seed: 2, groove: true },
    )
    expect([next.editor.draft.bass, next.editor.draft.drums, next.editor.draft.melody]).toEqual([null, null, null])
    expect(chordsState(next).rhythm).toBeDefined()
  })

  it('ignores the bass and drums edits while they are absent', () => {
    const s = chordsOnly()
    const edits: Action[] = [
      { type: 'bass/style', style: 'funk' },
      { type: 'bass/regenerate', seed: 1 },
      { type: 'bass/toggleLock', bar: 0 },
      { type: 'drums/kit', kit: 'electro' },
      { type: 'drums/toggle', voice: 'kick', step: 1 },
      { type: 'melody/options', patch: { sound: 'flute' } },
    ]
    for (const edit of edits) expect(reducer(s, edit)).toBe(s)
  })
})

describe('initEditor with every module', () => {
  it('starts from the feel of the first progression', () => {
    const s = start()
    const feel = FEELS[feelOf(presetByName('Pop axis add9'))]
    const { draft } = s.editor
    expect(draft.bass).toMatchObject({ style: feel.bassStyle, rhythm: feel.bassRhythm, bars: [] })
    expect(draft.bass?.options).toEqual({ jazz: false, fill: false, styleRhythm: defaultStyleRhythm(feel.bassStyle) })
    expect(draft.drums).toMatchObject({ pattern: feel.drums, kit: 'acoustic', edits: null })
  })
})

describe('purity', () => {
  it('returns the same result for the same action and leaves the input alone', () => {
    const s = start()
    const before = structuredClone(s)
    const action: Action = { type: 'progression/regenerate', seed: 42, groove: true }
    expect(reducer(s, action)).toEqual(reducer(s, action))
    expect(s).toEqual(before)
  })

  it('returns the same state for a no-op', () => {
    const s = start()
    expect(reducer(s, { type: 'progression/swap', from: 1, to: 1 })).toBe(s)
    expect(reducer(s, { type: 'progression/swap', from: 0, to: 9 })).toBe(s)
  })
})

describe('tracks follow the key and the mode', () => {
  const NOTES = [60, 62, 64, 65, 67, 69, 71].map((midi, i) => ({ step: i * 2, length: 2, midi }))
  const withTrack = (key = 'C', mode = START_MODE) =>
    act(start('Pop axis add9', key, mode), { type: 'tracks/add', notes: NOTES, sound: 'lead' })
  const notesOf = (s: EditorState) => s.editor.draft.tracks[0].notes.map((n) => n.midi)

  it('moves the notes with a key change', () => {
    const s = act(withTrack(), { type: 'progression/key', key: 'D' })
    expect(notesOf(s)).toEqual(NOTES.map((n) => n.midi + 2))
    expect(s.editor.draft.tracks[0].notes.map((n) => n.step)).toEqual(NOTES.map((n) => n.step))
  })

  it('maps the notes by degree on a mode change', () => {
    const s = act(withTrack(), { type: 'progression/mode', mode: 'major-5' })
    expect(notesOf(s)).toEqual([60, 62, 63, 65, 67, 68, 70])
  })

  it('moves the notes on a new key, keeping the mode', () => {
    const s = withTrack()
    const next = reducer(s, { type: 'progression/newKey', seed: 5 })
    const { key } = chordsState(next)
    const shift = ((parseNote(key).pc + 6) % 12) - 6
    expect(notesOf(next)).toEqual(NOTES.map((n) => n.midi + shift))
  })

  it('follows a regenerate that changes the key or the mode', () => {
    const s = withTrack()
    for (const seed of [1, 2, 3, 4, 5]) {
      const next = reducer(s, { type: 'progression/regenerate', seed, groove: false })
      const { key, mode } = chordsState(next)
      expect(notesOf(next)).toEqual(NOTES.map((n) => remapNote(n.midi, { key: 'C', mode: START_MODE }, { key, mode })))
    }
    const moved = reducer(s, { type: 'progression/regenerate', seed: 1, groove: false })
    expect(notesOf(moved)).not.toEqual(notesOf(s))
  })

  it('leaves the tracks alone on a change that keeps the key and the mode', () => {
    const s = withTrack()
    const tracks = s.editor.draft.tracks
    expect(
      reducer(s, { type: 'progression/choose', source: 'Pop axis add9', seed: 1, groove: false }).editor.draft.tracks,
    ).toBe(tracks)
    expect(reducer(s, { type: 'progression/setDegree', index: 0, degree: 3 }).editor.draft.tracks).toBe(tracks)
    expect(reducer(s, { type: 'progression/key', key: 'C' }).editor.draft.tracks).toBe(tracks)
  })
})

describe('progression', () => {
  it('sets the key and the mode', () => {
    const s = act(start(), { type: 'progression/key', key: 'F#' }, { type: 'progression/mode', mode: 'major-5' })
    expect(chordsState(s)).toMatchObject({ key: 'F#', mode: 'major-5' })
  })

  it('rolls everything with the dice: key, mode, a preset, and the chord sound', () => {
    const s = start()
    const next = reducer(s, { type: 'progression/regenerate', seed: 7, groove: false })
    const expected = (() => {
      const rng = seededRng(7)
      const target = randomKeyAndMode(rng)
      const scale = scaleNotes(parseNote(target.key), getMode(target.mode))
      const progression = anotherPreset(target.mode, 4, scale, keyed(s), rng)
      return { target, progression, sound: pick(Object.keys(CHORD_SOUNDS), rng) }
    })()
    expect(chordsState(next)).toMatchObject({
      key: expected.target.key,
      mode: expected.target.mode,
      source: expected.progression.source,
      modified: expected.progression.modified,
      sound: expected.sound,
    })
    expect(chordsState(next).slots).toEqual(plain(expected.progression.slots))
    expect(next.slotIds).toEqual(s.slotIds)
    expect(Object.keys(CHORD_SOUNDS)).toContain(chordsState(next).sound)
  })

  it('rolls random chords with the dice when the source is random, keeping locked chords', () => {
    const s = act(
      start(),
      { type: 'progression/choose', source: RANDOM, seed: 1, groove: false },
      { type: 'progression/toggleLock', index: 2 },
    )
    const next = reducer(s, { type: 'progression/regenerate', seed: 9, groove: true })
    const expected = (() => {
      const rng = seededRng(9)
      const target = randomKeyAndMode(rng)
      const scale = scaleNotes(parseNote(target.key), getMode(target.mode))
      return { target, progression: randomProgression(keyed(s).slots, 4, scale, rng) }
    })()
    expect(chordsState(next).slots).toEqual(plain(expected.progression.slots))
    expect(chordsState(next).slots[2]).toEqual(chordsState(s).slots[2])
    expect(chordsState(next)).toMatchObject({ source: RANDOM, modified: false, key: expected.target.key })
  })

  it('draws the chord sound from the available sounds', () => {
    const sounds = new Set<string>()
    for (let seed = 1; seed <= 60; seed++) {
      sounds.add(chordsState(reducer(start(), { type: 'progression/regenerate', seed, groove: false })).sound)
    }
    expect(sounds.size).toBeGreaterThan(1)
  })

  it('changes only the key with new key', () => {
    const s = act(
      start(),
      { type: 'progression/toggleLock', index: 1 },
      { type: 'progression/setType', index: 0, chordType: '7' },
      { type: 'chords/rhythmAt', index: 0, rhythm: 'halves' },
      { type: 'chords/sound', sound: 'pad' },
      { type: 'bass/style', style: 'funk' },
      { type: 'drums/toggle', voice: 'kick', step: 1 },
    )
    const next = reducer(s, { type: 'progression/newKey', seed: 5 })
    expect(chordsState(next).key).not.toBe(START_KEY)
    expect(next.editor.draft).toEqual({
      ...s.editor.draft,
      chords: { ...chordsState(s), key: chordsState(next).key },
    })
    expect(next.slotIds).toBe(s.slotIds)
    expect(next.length).toBe(s.length)
  })

  it('picks the new key like randomKey does, in the current mode, whatever the seed', () => {
    const s = act(start('Pop axis add9', 'F#', 'major-5'))
    const next = reducer(s, { type: 'progression/newKey', seed: 5 })
    expect(chordsState(next).key).toBe(randomKey('major-5', seededRng(5), 'F#'))
    expect(chordsState(next).mode).toBe('major-5')
    for (let seed = 1; seed <= 40; seed++) {
      expect(chordsState(reducer(s, { type: 'progression/newKey', seed })).key).not.toBe('F#')
    }
  })

  it('changes the length and regenerates with it', () => {
    const next = reducer(start(), { type: 'progression/length', length: 8, seed: 3, groove: false })
    expect(next.length).toBe(8)
    const slots = chordsState(next).slots
    expect(slots).toHaveLength(presetChords(presetByName(chordsState(next).source)).length)
    expect(next.slotIds).toHaveLength(slots.length)
  })

  it('gives new slots fresh ids and keeps the ids of the slots that stay', () => {
    const s = start()
    const longer = reducer(s, { type: 'progression/choose', source: 'Pop axis add9', seed: 1, groove: false })
    expect(longer.slotIds).toEqual(s.slotIds)
    const random = act(s, { type: 'progression/length', length: 6, seed: 1, groove: false })
    const grown = act(random, { type: 'progression/choose', source: RANDOM, seed: 2, groove: false })
    expect(grown.slotIds.length).toBe(chordsState(grown).slots.length)
    expect(new Set(grown.slotIds).size).toBe(grown.slotIds.length)
    expect(grown.slotIds.slice(0, 4)).toEqual([1, 2, 3, 4])
    expect(grown.nextSlotId).toBeGreaterThan(Math.max(...grown.slotIds))
  })

  it('chooses a preset and marks it unmodified, or random chords', () => {
    const preset = reducer(start(), { type: 'progression/choose', source: 'Pop axis add9', seed: 1, groove: false })
    expect(chordsState(preset)).toMatchObject({ source: 'Pop axis add9', modified: false })
    const random = reducer(start(), { type: 'progression/choose', source: RANDOM, seed: 4, groove: true })
    expect(chordsState(random)).toMatchObject({ source: RANDOM, modified: false })
  })

  it('leaves the chords alone when the preset that is already there is chosen again', () => {
    const s = start()
    expect(reducer(s, { type: 'progression/choose', source: 'Pop axis add9', seed: 9, groove: true })).toBe(s)
  })

  it('applies the preset again to take back the edits made on it', () => {
    const edited = act(start(), { type: 'progression/setDegree', index: 0, degree: 3 })
    expect(chordsState(edited)).toMatchObject({ source: 'Pop axis add9', modified: true })
    const back = reducer(edited, { type: 'progression/choose', source: 'Pop axis add9', seed: 9, groove: false })
    expect(chordsState(back).modified).toBe(false)
    expect(chordsState(back).slots).toEqual(chordsState(start()).slots)
  })

  it('rerolls the chords every time random is chosen, even when already random', () => {
    const random = act(start(), { type: 'progression/choose', source: RANDOM, seed: 1, groove: false })
    const again = reducer(random, { type: 'progression/choose', source: RANDOM, seed: 2, groove: false })
    expect(again).not.toBe(random)
    expect(chordsState(again).slots).not.toEqual(chordsState(random).slots)
    expect(chordsState(again).source).toBe(RANDOM)
  })

  it('carries the groove of the preset it lands on when asked to', () => {
    const base = act(
      start(),
      { type: 'bass/style', style: 'funk' },
      { type: 'drums/toggle', voice: 'kick', step: 1 },
      { type: 'chords/rhythm', rhythm: 'sustain' },
    )
    const source = 'Jazz ii-V-I'
    const feel = FEELS[feelOf(presetByName(source))]
    const withGroove = reducer(base, { type: 'progression/choose', source, seed: 1, groove: true })
    expect(chordsState(withGroove).rhythm).toBe(feel.comp)
    expect(withGroove.editor.draft.bass).toMatchObject({ style: feel.bassStyle, rhythm: feel.bassRhythm })
    expect(withGroove.editor.draft.bass?.options.styleRhythm).toBe(defaultStyleRhythm(feel.bassStyle))
    expect(withGroove.editor.draft.drums).toMatchObject({ pattern: feel.drums, edits: null })

    const without = reducer(base, { type: 'progression/choose', source, seed: 1, groove: false })
    expect(chordsState(without).rhythm).toBe('sustain')
    expect(without.editor.draft.bass?.style).toBe('funk')
    expect(without.editor.draft.drums?.edits).not.toBeNull()
  })

  it('leaves the groove alone when the progression is random', () => {
    const base = act(start(), { type: 'bass/style', style: 'funk' })
    const next = reducer(base, { type: 'progression/choose', source: RANDOM, seed: 1, groove: true })
    expect(next.editor.draft.bass?.style).toBe('funk')
  })

  it('rerolls one chord like rerolled did and leaves a locked chord alone', () => {
    const s = start()
    const next = reducer(s, { type: 'progression/reroll', index: 1, seed: 11 })
    const scale = sceneScale(chordsState(s))
    const expected = rerolled(keyed(s).slots[1], false, scale, seededRng(11))
    expect(chordsState(next).slots[1]).toEqual(plain([expected])[0])
    expect(chordsState(next).slots[0]).toEqual(chordsState(s).slots[0])
    expect(chordsState(next).modified).toBe(true)

    const locked = act(s, { type: 'progression/toggleLock', index: 1 })
    expect(chordsState(reducer(locked, { type: 'progression/reroll', index: 1, seed: 11 })).slots[1]).toEqual(
      chordsState(locked).slots[1],
    )
  })

  it('rerolls an unlocked random chord to another chord of the scale', () => {
    const s = act(start(), { type: 'progression/choose', source: RANDOM, seed: 2, groove: false })
    const next = reducer(s, { type: 'progression/reroll', index: 0, seed: 12 })
    expect(chordsState(next).modified).toBe(false)
    expect(chordsState(next).slots[0].degree).not.toBe(chordsState(s).slots[0].degree)
  })

  it('varies every unlocked chord', () => {
    const s = act(start(), { type: 'progression/toggleLock', index: 0 })
    const next = reducer(s, { type: 'progression/vary', seed: 3 })
    const rng = seededRng(3)
    const expected = keyed(s).slots.map((slot) => rerolled(slot, false, sceneScale(chordsState(s)), rng))
    expect(chordsState(next).slots).toEqual(plain(expected))
    expect(chordsState(next).slots[0]).toEqual(chordsState(s).slots[0])
  })

  it('toggles a lock without marking the progression modified', () => {
    const next = reducer(start(), { type: 'progression/toggleLock', index: 2 })
    expect(chordsState(next).slots[2].locked).toBe(true)
    expect(chordsState(next).modified).toBe(false)
  })

  it('sets a chord type and a degree and marks a preset modified', () => {
    const s = start()
    const typed = reducer(s, { type: 'progression/setType', index: 0, chordType: '7' })
    expect(chordsState(typed).slots[0].type).toBe('7')
    expect(chordsState(typed).modified).toBe(true)
    const moved = reducer(s, { type: 'progression/setDegree', index: 3, degree: 6 })
    expect(chordsState(moved).slots[3].degree).toBe(6)
  })

  it('swaps chords, their ids and their rhythm overrides together', () => {
    const s = act(
      start(),
      { type: 'chords/rhythmAt', index: 0, rhythm: 'halves' },
      { type: 'chords/rhythmAt', index: 2, rhythm: 'sustain' },
    )
    const next = reducer(s, { type: 'progression/swap', from: 0, to: 2 })
    const slots = chordsState(s).slots
    expect(chordsState(next).slots).toEqual([slots[2], slots[1], slots[0], slots[3]])
    expect(next.slotIds).toEqual([3, 2, 1, 4])
    expect(chordsState(next).rhythmOverrides.map((r) => r ?? null)).toEqual(['sustain', null, 'halves'])
    expect(chordsState(next).modified).toBe(true)
  })
})

describe('chords', () => {
  it('sets the sound, rhythm, changes, phrase and tuning', () => {
    const s = act(
      start(),
      { type: 'chords/sound', sound: 'pad' },
      { type: 'chords/rhythm', rhythm: 'eighths' },
      { type: 'chords/changes', changes: 'push' },
      { type: 'chords/phrase', phrase: 'buildUp' },
      { type: 'chords/tuning', tuningId: 'dropD' },
    )
    expect(chordsState(s)).toMatchObject({
      sound: 'pad',
      rhythm: 'eighths',
      changes: 'push',
      phrase: 'buildUp',
      tuningId: 'dropD',
    })
  })

  it('sets a rhythm override for one chord', () => {
    const s = act(start(), { type: 'chords/rhythmAt', index: 1, rhythm: 'halves' })
    expect(chordsState(s).rhythmOverrides[1]).toBe('halves')
    const cleared = reducer(s, { type: 'chords/rhythmAt', index: 1, rhythm: null })
    expect(chordsState(cleared).rhythmOverrides[1]).toBeNull()
  })

  it('cycles the forced piano voicing through every option and back', () => {
    const s = start()
    const chords = sceneChords(chordsState(s))
    const count = pianoVoicings(chords[0]).length
    expect(count).toBeGreaterThan(1)
    let state = s
    const seen = new Set<string>()
    for (let n = 0; n < count; n++) {
      state = reducer(state, { type: 'chords/cyclePiano', index: 0, dir: 1 })
      const c = chordsState(state)
      const forced = forcedOf(
        c.pianoChoices,
        chords.map((x) => x.symbol),
      )
      expect(forced[0]).toBeDefined()
      const voiced = voicePiano(chords, forced)[0]
      expect(sameNotes(pianoVoicings(chords[0])[forced[0]!].notes, voiced)).toBe(true)
      seen.add(voiced.join())
    }
    expect(seen.size).toBe(count)
    expect(chordsState(state).pianoChoices[0].key).toBe(chords[0].symbol)
    const back = reducer(state, { type: 'chords/cyclePiano', index: 0, dir: -1 })
    expect(chordsState(back).pianoChoices[0].index).toBe((chordsState(state).pianoChoices[0].index + count - 1) % count)
  })

  it('cycles the forced guitar shape and keys it by tuning', () => {
    const s = act(start(), { type: 'chords/tuning', tuningId: 'dropD' })
    const chords = sceneChords(chordsState(s))
    const tuning = TUNINGS.dropD.notes
    const options = findShapes(chords[1], tuning)
    expect(options.length).toBeGreaterThan(1)
    const next = reducer(s, { type: 'chords/cycleShape', index: 1, dir: 1 })
    const choice = chordsState(next).shapeChoices[1]
    expect(choice.key).toBe(`dropD:${chords[1].symbol}`)
    const forced = forcedOf(
      chordsState(next).shapeChoices,
      chords.map((c) => `dropD:${c.symbol}`),
    )
    expect(voiceGuitar(chords, forced, tuning)[1]?.frets).toEqual(options[choice.index].frets)
  })

  it('ignores a cycle on a chord that does not exist', () => {
    const s = start()
    expect(reducer(s, { type: 'chords/cyclePiano', index: 9, dir: 1 })).toBe(s)
    expect(reducer(s, { type: 'chords/cycleShape', index: 9, dir: 1 })).toBe(s)
  })
})

describe('bass', () => {
  const bassOf = (s: EditorState) => s.editor.draft.bass!

  it('resets the style rhythm with the style', () => {
    const s = act(start(), { type: 'bass/style', style: 'walking' })
    expect(bassOf(s).style).toBe('walking')
    expect(bassOf(s).options.styleRhythm).toBe(defaultStyleRhythm('walking'))
  })

  it('sets the rhythm, tuning and sound', () => {
    const s = act(
      start(),
      { type: 'bass/rhythm', rhythm: 'eighths' },
      { type: 'bass/tuning', tuningId: 'fiveString' },
      { type: 'bass/sound', sound: 'synth' },
    )
    expect(bassOf(s)).toMatchObject({ rhythm: 'eighths', tuningId: 'fiveString', sound: 'synth' })
  })

  it('stores the options without a tuning', () => {
    const s = act(start(), { type: 'bass/options', options: { jazz: true, fill: true, tuning: [1, 2] } })
    expect(bassOf(s).options).toEqual({ jazz: true, fill: true })
  })

  it('reseeds the unlocked bars like reseed did and keeps the locked ones', () => {
    const s = act(start(), { type: 'bass/toggleLock', bar: 1 })
    expect(bassOf(s).bars).toEqual([
      { seed: 1, locked: false },
      { seed: 2, locked: true },
      { seed: 3, locked: false },
      { seed: 4, locked: false },
    ])
    const next = reducer(s, { type: 'bass/regenerate', seed: 21 })
    const c = chordsState(s)
    const scale = sceneScale(c)
    const chords = chordsOf(c.slots, scale)
    const barOf = (seeds: number[], bar: number) =>
      JSON.stringify(sceneBassLine(chords, scale, bassOf(s), (i) => seeds[i] ?? i + 1)[bar])
    const expected = reseed(bassOf(s).bars, chords.length, (_, b) => !b.locked, barOf, seededRng(21))
    expect(bassOf(next).bars).toEqual(expected)
    expect(bassOf(next).bars[1]).toEqual({ seed: 2, locked: true })
    expect(bassOf(next).bars[0].seed).not.toBe(1)
  })

  it('reseeds one bar only', () => {
    const next = act(start(), { type: 'bass/regenerateBar', bar: 2, seed: 8 })
    const bars = bassOf(next).bars
    expect(bars.map((b) => b.seed).filter((_, i) => i !== 2)).toEqual([1, 2, 4])
    expect(bars[2].seed).not.toBe(3)
  })

  it('toggles the lock of a bar, padding the bars first', () => {
    const s = act(start(), { type: 'bass/toggleLock', bar: 0 })
    expect(bassOf(s).bars[0].locked).toBe(true)
    expect(bassOf(reducer(s, { type: 'bass/toggleLock', bar: 0 })).bars[0].locked).toBe(false)
  })
})

describe('drums', () => {
  const drumsOf = (s: EditorState) => s.editor.draft.drums!

  it('sets the kit', () => {
    expect(drumsOf(act(start(), { type: 'drums/kit', kit: 'electro' })).kit).toBe('electro')
  })

  it('edits one step of the grid from the pattern, then drops the edits on reset', () => {
    const s = start()
    const rows = patternRows(DRUM_PATTERNS[drumsOf(s).pattern])
    const edited = reducer(s, { type: 'drums/toggle', voice: 'kick', step: 1 })
    expect(drumsOf(edited).edits?.kick[1]).not.toBe(rows.kick[1])
    expect(drumsOf(edited).edits?.kick.filter((_, i) => i !== 1)).toEqual(rows.kick.filter((_, i) => i !== 1))
    expect(drumsOf(edited).edits?.snare).toEqual(rows.snare)
    expect(drumsOf(reducer(edited, { type: 'drums/reset' })).edits).toBeNull()
    expect(reducer(s, { type: 'drums/reset' })).toBe(s)
  })

  it('drops the edits when the pattern changes', () => {
    const s = act(
      start(),
      { type: 'drums/toggle', voice: 'kick', step: 1 },
      { type: 'drums/pattern', pattern: 'rockDrive' },
    )
    expect(drumsOf(s)).toMatchObject({ pattern: 'rockDrive', edits: null })
  })
})

describe('melody options', () => {
  const melodyOf = (s: EditorState) => s.editor.draft.melody!

  it('starts from the default options', () => {
    expect(melodyOf(start())).toEqual(defaultMelody())
  })

  it('merges a patch into the options and leaves the rest alone', () => {
    const s = act(start(), { type: 'melody/options', patch: { rate: 'swing', penta: true } })
    expect(melodyOf(s)).toEqual({ ...defaultMelody(), rate: 'swing', penta: true })
    const next = act(s, { type: 'melody/options', patch: { stringSets: [1, 3], neckMode: 'triads' } })
    expect(melodyOf(next)).toEqual({ ...melodyOf(s), stringSets: [1, 3], neckMode: 'triads' })
  })

  it('keeps the state when the patch changes nothing', () => {
    const s = start()
    expect(reducer(s, { type: 'melody/options', patch: { rate: melodyOf(s).rate } })).toBe(s)
    expect(reducer(s, { type: 'melody/options', patch: { stringSets: [...melodyOf(s).stringSets] } })).toBe(s)
  })

  it('ignores the options while the melody module is absent', () => {
    const s = chordsOnly()
    expect(reducer(s, { type: 'melody/options', patch: { rate: 'swing' } })).toBe(s)
  })

  it('keeps the options when the progression changes', () => {
    const s = act(start(), { type: 'melody/options', patch: { rate: 'swing' } })
    const next = act(s, { type: 'progression/regenerate', seed: 4, groove: true })
    expect(melodyOf(next).rate).toBe('swing')
  })
})

describe('no scene mute', () => {
  it('stores no muted flag on the bass and the drums', () => {
    const { draft } = start().editor
    expect(draft.bass).not.toHaveProperty('muted')
    expect(draft.drums).not.toHaveProperty('muted')
    expect(draft.chords).not.toHaveProperty('voicing')
  })
})

describe('tracks and song', () => {
  it('adds a track with the next id of the song', () => {
    const s = act(
      start(),
      { type: 'tracks/add', notes: [], sound: 'lead' },
      { type: 'tracks/add', notes: [], sound: 'pad' },
    )
    expect(s.editor.draft.tracks.map((t) => t.id)).toEqual([1, 2])
    expect(s.song.nextTrackId).toBe(3)
  })

  it('clamps the tempo', () => {
    expect(act(start(), { type: 'song/bpm', bpm: 120 }).song.bpm).toBe(120)
    expect(act(start(), { type: 'song/bpm', bpm: 999 }).song.bpm).toBe(180)
    expect(act(start(), { type: 'song/bpm', bpm: 1 }).song.bpm).toBe(50)
  })

  it('renames the song and keeps the old name for an empty one', () => {
    const named = act(start(), { type: 'song/name', name: '  My song  ' })
    expect(named.song.name).toBe('My song')
    expect(act(named, { type: 'song/name', name: '   ' }).song.name).toBe('My song')
  })
})

describe('mix and workspace', () => {
  const loud = () => {
    const mix = structuredClone(DEFAULT_MIX)
    mix.master = 0.5
    return mix
  }

  it('stores the mix of the engine in the song', () => {
    const mix = loud()
    expect(act(start(), { type: 'song/mix', mix }).song.mix).toEqual(mix)
  })

  it('keeps the state when the mix is already the same', () => {
    const s = start()
    expect(act(s, { type: 'song/mix', mix: structuredClone(s.song.mix) })).toBe(s)
  })

  it('replaces the song and the draft and rebuilds the slot ids', () => {
    const song = songWith([[1]], counter('w'))
    const draft = { ...fullScene(counter('d')), tracks: [] }
    const s = act(start(), { type: 'workspace/load', song, draft, partId: song.parts[0].id })
    expect(s.song.id).toBe(song.id)
    expect(s.editor.draft).toBe(draft)
    expect(s.editor.partId).toBe(song.parts[0].id)
    expect(s.slotIds).toEqual(draft.chords.slots.map((_, i) => i + 1))
    expect(s.nextSlotId).toBe(draft.chords.slots.length + 1)
  })

  it('keeps the current draft when none is given', () => {
    const before = start()
    const song = songWith([[]], counter('w'))
    const s = act(before, { type: 'workspace/load', song, draft: null, partId: null })
    expect(s.editor.draft).toBe(before.editor.draft)
    expect(s.song.id).toBe(song.id)
  })

  it('forgets a part id the song does not have', () => {
    const song = songWith([[]], counter('w'))
    const s = act(start(), { type: 'workspace/load', song, draft: null, partId: 'nope' })
    expect(s.editor.partId).toBeNull()
  })

  it('never hands out a track id the draft already uses', () => {
    const song = { ...songWith([[]], counter('w')), nextTrackId: 1 }
    const draft = fullScene(counter('d'), [5])
    const s = act(start(), { type: 'workspace/load', song, draft, partId: null })
    expect(s.song.nextTrackId).toBe(6)
  })

  it('keeps the generator length', () => {
    const before = act(start(), { type: 'progression/length', length: 6, seed: 1, groove: false })
    const song = songWith([[]], counter('w'))
    expect(act(before, { type: 'workspace/load', song, draft: null, partId: null }).length).toBe(before.length)
  })
})

describe.each(['3/4', '6/8'] as const)('grooves in a %s scene', (meter) => {
  const inMeter = (s: EditorState, to: Meter): EditorState => ({
    ...s,
    editor: { ...s.editor, draft: { ...s.editor.draft, meter: to } },
  })
  const fits = (s: EditorState, withChords = true) => {
    const { chords, bass, drums, meter } = s.editor.draft
    if (withChords) expect(fitsMeter(CHORD_RHYTHMS[chords.rhythm], meter), chords.rhythm).toBe(true)
    expect(fitsMeter(RHYTHMS[bass!.rhythm], meter), bass!.rhythm).toBe(true)
    expect(fitsMeter(DRUM_PATTERNS[drums!.pattern], meter), drums!.pattern).toBe(true)
    const own = styleRhythmsFor(bass!.style, meter).map((r) => r.id)
    if (own.length > 0) expect(own).toContain(bass!.options.styleRhythm)
  }

  it('carries a fitting groove over from every preset', () => {
    const s = inMeter(act(start(), { type: 'progression/choose', source: RANDOM, seed: 1, groove: false }), meter)
    for (const preset of PRESETS)
      fits(reducer(s, { type: 'progression/choose', source: preset.name, seed: 1, groove: true }))
  })

  it('carries a fitting groove over from a regenerate and a length change', () => {
    const s = inMeter(start(), meter)
    for (let seed = 1; seed <= 30; seed++) {
      fits(reducer(s, { type: 'progression/regenerate', seed, groove: true }))
      fits(reducer(s, { type: 'progression/length', length: 3 + (seed % 5), seed, groove: true }))
    }
  })

  it('leaves the rhythms alone without groove', () => {
    const s = inMeter(start('Jazz ii-V-I'), meter)
    const next = reducer(s, { type: 'progression/choose', source: 'Pop axis', seed: 1, groove: false })
    expect(next.editor.draft.chords.rhythm).toBe(s.editor.draft.chords.rhythm)
    expect(next.editor.draft.drums!.pattern).toBe(s.editor.draft.drums!.pattern)
  })

  it('adds modules with rhythms that fit, from a preset or from none', () => {
    for (const source of ['Jazz ii-V-I', 'Pop axis', RANDOM]) {
      const base = inMeter(chordsOnly(), meter)
      const s = act(
        source === RANDOM ? act(base, { type: 'progression/choose', source: RANDOM, seed: 3, groove: false }) : base,
        { type: 'module/add', module: 'bass' },
        { type: 'module/add', module: 'drums' },
      )
      fits(s, false)
    }
  })

  it('picks a style rhythm that fits when the style changes', () => {
    const s = inMeter(start(), meter)
    for (const style of ['walking', 'two-feel', 'anticipation', 'boogie', 'funk'] as const) {
      const next = reducer(s, { type: 'bass/style', style })
      expect(styleRhythmsFor(style, meter).map((r) => r.id)).toContain(next.editor.draft.bass!.options.styleRhythm)
    }
  })

  it('toggles a drum step on the grid of the meter', () => {
    const s = inMeter(act(start(), { type: 'drums/pattern', pattern: meter === '3/4' ? 'waltz' : 'sixEight' }), meter)
    const next = reducer(s, { type: 'drums/toggle', voice: 'closedHat', step: 1 })
    expect(next.editor.draft.drums!.edits!.closedHat).toHaveLength(12)
    expect(next.editor.draft.drums!.edits!.closedHat[0]).toBe('X')
  })
})

describe('the dynamic of a chord', () => {
  const levels = (s: EditorState) => chordsState(s).slots.map((slot) => slot.dynamic)

  it('sets the level of one chord and clears it at full level or with null', () => {
    const s = act(start(), { type: 'chords/dynamicAt', index: 1, dynamic: 0.456 })
    expect(levels(s)).toEqual([undefined, 0.46, ...Array(s.length - 2).fill(undefined)])
    expect(Object.keys(chordsState(s).slots[1])).toContain('dynamic')
    expect(levels(reducer(s, { type: 'chords/dynamicAt', index: 1, dynamic: 1 }))).toEqual(
      Array(s.length).fill(undefined),
    )
    expect(levels(reducer(s, { type: 'chords/dynamicAt', index: 1, dynamic: null }))).toEqual(
      Array(s.length).fill(undefined),
    )
  })

  it('leaves the chord, its lock and the progression as they were', () => {
    const s = act(start(), { type: 'progression/toggleLock', index: 0 })
    const next = reducer(s, { type: 'chords/dynamicAt', index: 0, dynamic: 0.3 })
    expect(chordsState(next).slots[0]).toEqual({ ...chordsState(s).slots[0], dynamic: 0.3 })
    expect(chordsState(next).modified).toBe(chordsState(s).modified)
    expect(chordsState(next).slots.slice(1)).toEqual(chordsState(s).slots.slice(1))
  })

  it('keeps the level through the edits of the chord and stays on its position in a swap', () => {
    const s = act(start(), { type: 'chords/dynamicAt', index: 0, dynamic: 0.3 })
    expect(levels(reducer(s, { type: 'progression/setType', index: 0, chordType: '7' }))[0]).toBe(0.3)
    expect(levels(reducer(s, { type: 'progression/setType', index: 1, chordType: '7' }))[0]).toBe(0.3)
    expect(levels(reducer(s, { type: 'progression/swap', from: 0, to: 1 })).slice(0, 2)).toEqual([0.3, undefined])
  })

  it('is one undoable step with a label of its own', () => {
    expect(describeAction({ type: 'chords/dynamicAt', index: 2, dynamic: 0.5 }, start())).toEqual({
      kind: 'record',
      label: 'Change chord dynamic',
      key: 'chord-dynamic:2',
    })
  })
})

describe('the tie of a chord', () => {
  const ties = (s: EditorState) => chordsState(s).slots.map((slot) => slot.tie)

  it('ties one chord to the next and drops the field when it is untied', () => {
    const s = act(start(), { type: 'chords/tieAt', index: 1, tie: true })
    expect(ties(s)).toEqual([undefined, true, ...Array(s.length - 2).fill(undefined)])
    const untied = reducer(s, { type: 'chords/tieAt', index: 1, tie: false })
    expect(ties(untied)).toEqual(Array(s.length).fill(undefined))
    expect(Object.keys(chordsState(untied).slots[1])).not.toContain('tie')
  })

  it('leaves the chord, its dynamic and the progression as they were', () => {
    const s = act(start(), { type: 'chords/dynamicAt', index: 0, dynamic: 0.3 })
    const next = reducer(s, { type: 'chords/tieAt', index: 0, tie: true })
    expect(chordsState(next).slots[0]).toEqual({ ...chordsState(s).slots[0], tie: true })
    expect(chordsState(next).modified).toBe(chordsState(s).modified)
    expect(chordsState(next).slots.slice(1)).toEqual(chordsState(s).slots.slice(1))
  })

  it('keeps the tie through the edits of the chord and stays on its position in a swap', () => {
    const s = act(start(), { type: 'chords/tieAt', index: 0, tie: true })
    expect(ties(reducer(s, { type: 'progression/setType', index: 0, chordType: '7' }))[0]).toBe(true)
    expect(ties(reducer(s, { type: 'progression/setType', index: 1, chordType: '7' }))[0]).toBe(true)
    expect(ties(reducer(s, { type: 'progression/swap', from: 0, to: 1 })).slice(0, 2)).toEqual([true, undefined])
  })

  it('is one undoable step with a label of its own', () => {
    expect(describeAction({ type: 'chords/tieAt', index: 2, tie: true }, start())).toMatchObject({
      kind: 'record',
      label: 'Tie chord to the next',
    })
    expect(describeAction({ type: 'chords/tieAt', index: 2, tie: false }, start())).toMatchObject({
      kind: 'record',
      label: 'Untie chord',
    })
  })
})

describe('the expression of a position', () => {
  const levels = (s: EditorState) => chordsState(s).slots.map((slot) => slot.dynamic)
  const ties = (s: EditorState) => chordsState(s).slots.map((slot) => slot.tie)
  const chordsAt = (s: EditorState) => chordsState(s).slots.map(({ degree, type }) => `${degree}:${type}`)

  const expressive = (source = 'Pop axis add9') =>
    act(
      start(source),
      { type: 'chords/dynamicAt', index: 0, dynamic: 0.3 },
      { type: 'chords/dynamicAt', index: 2, dynamic: 0.6 },
      { type: 'chords/tieAt', index: 1, tie: true },
      { type: 'chords/tieAt', index: 2, tie: true },
    )
  const LEVELS = [0.3, undefined, 0.6, undefined]
  const TIES = [undefined, true, true, undefined]

  const kept = (s: EditorState) => {
    expect(levels(s)).toEqual(LEVELS)
    expect(ties(s)).toEqual(TIES)
  }

  it.each([1, 2, 3, 4, 5])('survives a regenerate and the dice (seed %i)', (seed) => {
    const s = expressive()
    kept(reducer(s, { type: 'progression/regenerate', seed, groove: false }))
    kept(reducer(s, { type: 'progression/regenerate', seed, groove: true }))
    const random = act(s, { type: 'progression/choose', source: RANDOM, seed, groove: false })
    kept(random)
    kept(reducer(random, { type: 'progression/regenerate', seed: seed + 10, groove: false }))
  })

  it('survives the choice of a preset, and the preset still reads as that preset', () => {
    const next = reducer(expressive(), { type: 'progression/choose', source: 'Pop axis', seed: 1, groove: false })
    expect(chordsState(next).source).toBe('Pop axis')
    expect(chordsState(next).modified).toBe(false)
    kept(next)
  })

  it('does not count the expression as a change of the preset', () => {
    const s = expressive()
    expect(chordsState(s).modified).toBe(false)
    const same = reducer(s, { type: 'progression/choose', source: 'Pop axis add9', seed: 1, groove: false })
    expect(same).toBe(s)
    kept(same)
  })

  it('survives a vary and the reroll of one chord', () => {
    const s = expressive()
    const varied = reducer(s, { type: 'progression/vary', seed: 3 })
    kept(varied)
    expect(chordsAt(varied)).not.toEqual(chordsAt(s))
    for (const index of [0, 1, 2, 3]) kept(reducer(s, { type: 'progression/reroll', index, seed: 5 }))
    const random = act(s, { type: 'progression/choose', source: RANDOM, seed: 2, groove: false })
    kept(reducer(random, { type: 'progression/vary', seed: 4 }))
    kept(reducer(random, { type: 'progression/reroll', index: 1, seed: 4 }))
  })

  it('survives the edits of a chord', () => {
    const s = expressive()
    for (const index of [0, 1, 2]) {
      kept(reducer(s, { type: 'progression/setDegree', index, degree: 4 }))
      kept(reducer(s, { type: 'progression/setType', index, chordType: '7' }))
      kept(reducer(s, { type: 'progression/setQuality', index, quality: 'minor' }))
      kept(reducer(s, { type: 'progression/setAlter', index, alter: -1 }))
      kept(reducer(s, { type: 'progression/setSeventh', index, seventh: 'minor' }))
    }
  })

  it('survives a change of key and mode', () => {
    const s = expressive()
    kept(reducer(s, { type: 'progression/key', key: 'D' }))
    kept(reducer(s, { type: 'progression/mode', mode: 'major-1' }))
    kept(reducer(s, { type: 'progression/newKey', seed: 3 }))
  })

  it('stays on its position in a swap while the chords and their locks move', () => {
    const s = act(expressive(), { type: 'progression/toggleLock', index: 0 })
    const next = reducer(s, { type: 'progression/swap', from: 0, to: 2 })
    expect(chordsAt(next)).toEqual([chordsAt(s)[2], chordsAt(s)[1], chordsAt(s)[0], chordsAt(s)[3]])
    expect(chordsState(next).slots[2].locked).toBe(true)
    kept(next)
  })

  it('leaves a locked chord as it is and keeps the expression of the others', () => {
    const s = act(expressive(), { type: 'progression/toggleLock', index: 2 })
    const next = reducer(s, { type: 'progression/regenerate', seed: 8, groove: false })
    expect(chordsState(next).slots[2]).toEqual(chordsState(s).slots[2])
    kept(next)
  })

  it('keeps the expression of the positions that stay when the length shrinks and drops the tie of the new last one', () => {
    const next = reducer(expressive(), { type: 'progression/length', length: 3, seed: 2, groove: false })
    expect(chordsState(next).slots).toHaveLength(3)
    expect(levels(next)).toEqual([0.3, undefined, 0.6])
    expect(ties(next)).toEqual([undefined, true, undefined])
  })

  it('keeps the expression when the length shrinks with a random progression', () => {
    const random = act(expressive(), { type: 'progression/choose', source: RANDOM, seed: 2, groove: false })
    const next = reducer(random, { type: 'progression/length', length: 3, seed: 2, groove: false })
    expect(levels(next)).toEqual([0.3, undefined, 0.6])
    expect(ties(next)).toEqual([undefined, true, undefined])
    expect(chordsState(next).slots.at(-1)).not.toHaveProperty('tie')
  })

  it('gives no expression to the positions a longer progression adds', () => {
    const s = expressive()
    const next = reducer(s, { type: 'progression/length', length: 6, seed: 2, groove: false })
    expect(levels(next)).toEqual([...LEVELS, undefined, undefined])
    expect(ties(next)).toEqual([...TIES, undefined, undefined])
    const random = act(s, { type: 'progression/choose', source: RANDOM, seed: 2, groove: false })
    const longer = reducer(random, { type: 'progression/length', length: 6, seed: 2, groove: false })
    expect(levels(longer)).toEqual([...LEVELS, undefined, undefined])
    expect(ties(longer)).toEqual([...TIES, undefined, undefined])
  })

  it('never ties the last chord out when a shorter preset lands', () => {
    const short = reducer(expressive(), { type: 'progression/choose', source: 'Plagal bounce', seed: 1, groove: false })
    expect(chordsState(short).slots).toHaveLength(3)
    expect(levels(short)).toEqual([0.3, undefined, 0.6])
    expect(ties(short)).toEqual([undefined, true, undefined])
    expect(chordsState(short).modified).toBe(false)
  })
})
