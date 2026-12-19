import { describe, expect, it } from 'vitest'
import { DRUM_PATTERNS, patternRows } from '../theory/drums'
import { counter, fullScene, pianoRoll } from './fixtures'
import { editorFromScene, reducer } from './reducer'
import { deepEqual } from '../util/deepEqual'
import { newSong } from './song'
import type { Scene } from './types'

function richScene(): Scene {
  const scene = fullScene(counter('scene'), [1, 2])
  return {
    ...scene,
    chords: {
      ...scene.chords,
      key: 'F#',
      mode: 'major-5',
      modified: true,
      rhythmOverrides: [null, 'halves', null, 'sustain'],
      pianoChoices: { 1: { key: 'F#maj', index: 2 } },
      shapeChoices: { 2: { key: 'standard:Bm', index: 1 } },
    },
    bass: {
      ...scene.bass!,
      style: 'funk',
      bars: [
        { seed: 11, locked: true },
        { seed: 7, locked: false },
      ],
    },
    drums: { ...scene.drums!, edits: patternRows(DRUM_PATTERNS.rock), kit: 'electro' },
    tracks: [
      { ...pianoRoll(1), transpose: 12 },
      { ...pianoRoll(2), on: false },
    ],
  }
}

describe('scene to editor to scene', () => {
  it('keeps the seeds, voicing choices, drum grid and notes', () => {
    const scene = richScene()
    const song = newSong(counter())
    const state = editorFromScene(song, scene)
    expect(state.editor.draft).toBe(scene)
    expect(state.slotIds).toHaveLength(scene.chords.slots.length)
    expect(new Set(state.slotIds).size).toBe(state.slotIds.length)

    const loaded = reducer(state, { type: 'scene/load', scene: structuredClone(scene) })
    const draft = loaded.editor.draft
    expect(draft.bass?.bars).toEqual([
      { seed: 11, locked: true },
      { seed: 7, locked: false },
    ])
    expect(draft.chords.pianoChoices).toEqual(scene.chords.pianoChoices)
    expect(draft.chords.shapeChoices).toEqual(scene.chords.shapeChoices)
    expect(draft.drums?.edits).toEqual(patternRows(DRUM_PATTERNS.rock))
    expect(draft.tracks[0].notes).toEqual(pianoRoll(1).notes)
    expect(deepEqual(draft, scene)).toBe(true)
    expect(deepEqual(JSON.parse(JSON.stringify(draft)), scene)).toBe(true)
  })

  it('moves the track counter past the loaded tracks', () => {
    const loaded = reducer(editorFromScene(newSong(counter()), fullScene(counter('a'))), {
      type: 'scene/load',
      scene: richScene(),
    })
    expect(loaded.song.nextTrackId).toBe(3)
    const added = reducer(loaded, { type: 'tracks/add', notes: [], sound: 'lead' })
    expect(added.editor.draft.tracks.at(-1)?.id).toBe(3)
  })

  it('leaves the draft untouched by actions that are not about the scene', () => {
    const state = editorFromScene(newSong(counter()), richScene())
    expect(reducer(state, { type: 'song/bpm', bpm: 140 }).editor.draft).toBe(state.editor.draft)
  })

  it('edits survive a load of the edited draft', () => {
    const state = editorFromScene(newSong(counter()), richScene())
    const edited = reducer(reducer(state, { type: 'bass/toggleLock', bar: 1 }), {
      type: 'drums/toggle',
      voice: 'kick',
      step: 3,
    })
    const loaded = reducer(state, { type: 'scene/load', scene: edited.editor.draft })
    expect(loaded.editor.draft).toEqual(edited.editor.draft)
  })
})
