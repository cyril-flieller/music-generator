import { describe, expect, it } from 'vitest'
import { trackBus } from '../audio'
import { counter, fullScene, songWith } from './fixtures'
import { cloneScene, defaultScene, isDirty, maxTrackId, sceneBeats } from './scene'
import type { Editor } from './types'

describe('defaultScene', () => {
  it('has chords only', () => {
    const scene = defaultScene(counter('s'))
    expect(scene.id).toBe('s-1')
    expect(scene.chords.slots).toHaveLength(4)
    expect(scene.chords.slots.every((s) => s.locked === false && !('id' in s))).toBe(true)
    expect([scene.bass, scene.drums, scene.melody]).toEqual([null, null, null])
    expect(scene.tracks).toEqual([])
  })

  it('is in 4/4', () => {
    expect(defaultScene(counter()).meter).toBe('4/4')
  })

  it('does not share state between calls', () => {
    const a = defaultScene(counter())
    const b = defaultScene(counter())
    a.chords.slots[0].locked = true
    expect(b.chords.slots[0].locked).toBe(false)
  })
})

describe('sceneBeats', () => {
  const withChanges = (changes: string) => {
    const scene = defaultScene(counter())
    scene.chords.changes = changes
    return scene
  }

  it('counts the chord lengths of the change pattern', () => {
    expect(sceneBeats(withChanges('bar'))).toBe(16)
    expect(sceneBeats(withChanges('half'))).toBe(8)
    expect(sceneBeats(withChanges('tresillo'))).toBe(12)
  })

  it('rounds up to whole bars of the scene meter', () => {
    const scene = withChanges('half')
    scene.chords.slots = scene.chords.slots.slice(0, 3)
    expect(sceneBeats(scene)).toBe(8)
    expect(sceneBeats({ ...scene, meter: '6/8' })).toBe(6)
    scene.chords.changes = 'bar'
    expect(sceneBeats({ ...scene, meter: '3/4' })).toBe(9)
  })

  it('falls back to one chord per bar for an unknown pattern', () => {
    expect(sceneBeats(withChanges('nope'))).toBe(16)
  })
})

describe('cloneScene', () => {
  it('gives a new scene id and leaves the original alone', () => {
    const song = songWith([[]])
    const original = Object.values(song.scenes)[0]
    const snapshot = structuredClone(original)
    const { scene } = cloneScene(original, song, counter('new'))
    expect(scene.id).toBe('new-1')
    expect({ ...scene, id: original.id }).toEqual(original)
    scene.chords.slots[0].locked = true
    scene.bass!.bars.push({ seed: 1, locked: false })
    expect(original).toEqual(snapshot)
  })

  it('numbers tracks from nextTrackId and copies their channels', () => {
    const song = songWith([[1, 2]])
    const original = Object.values(song.scenes)[0]
    const { scene, song: next } = cloneScene(original, song, counter('new'))
    expect(scene.tracks.map((t) => t.id)).toEqual([3, 4])
    expect(next.nextTrackId).toBe(5)
    expect(next.mix.channels[trackBus(3)]).toEqual(song.mix.channels[trackBus(1)])
    expect(next.mix.channels[trackBus(4)]).toEqual(song.mix.channels[trackBus(2)])
    expect(next.mix.channels[trackBus(3)]).not.toBe(song.mix.channels[trackBus(1)])
    expect(next.mix.channels[trackBus(3)]?.fx).not.toBe(song.mix.channels[trackBus(1)]?.fx)
    expect(next.mix.channels[trackBus(3)]?.fx[0]).not.toBe(song.mix.channels[trackBus(1)]?.fx[0])
    expect(next.mix.channels[trackBus(1)]).toBe(song.mix.channels[trackBus(1)])
    expect(scene.tracks[0].notes).toEqual(original.tracks[0].notes)
    expect(scene.tracks[0].notes).not.toBe(original.tracks[0].notes)
  })

  it('skips channels that do not exist', () => {
    const song = songWith([[]])
    const scene = fullScene(counter('x'), [9])
    const { song: next } = cloneScene(scene, song, counter('new'))
    expect(next.mix.channels[trackBus(1)]).toBeUndefined()
  })
})

describe('maxTrackId', () => {
  it('is 0 without tracks', () => {
    expect(maxTrackId([])).toBe(0)
    expect(maxTrackId(Object.values(songWith([[3], [7, 5]]).scenes))).toBe(7)
  })
})

describe('isDirty', () => {
  const song = songWith([[1]])
  const part = song.parts[0]
  const saved = song.scenes[part.sceneId]

  it('is clean when the draft equals the saved scene', () => {
    expect(isDirty({ draft: structuredClone(saved), partId: part.id }, song)).toBe(false)
  })

  it('is dirty after any change, including a track note', () => {
    const draft = structuredClone(saved)
    draft.tracks[0].notes[0].midi += 1
    expect(isDirty({ draft, partId: part.id }, song)).toBe(true)
  })

  it('is dirty when the part is gone', () => {
    expect(isDirty({ draft: saved, partId: 'missing' }, song)).toBe(true)
  })

  it('compares an unsaved draft with a fresh default scene', () => {
    const draft = defaultScene(() => 'draft')
    const editor: Editor = { draft, partId: null }
    expect(isDirty(editor, song)).toBe(false)
    draft.chords.key = 'D'
    expect(isDirty(editor, song)).toBe(true)
  })
})
