import { describe, expect, it } from 'vitest'
import { counter, pianoRoll, songWith } from './fixtures'
import { historyReducer, initHistory, undoLabel } from './history'
import { editorFromScene } from './reducer'
import { cloneScene } from './scene'
import { parseSong, serializeSong } from './serialization'
import type { Song } from './types'
import { validateDraft } from './validate'

const withTrack = (patch: object): Song => {
  const song = songWith([[1]])
  const scene = song.scenes[song.parts[0].sceneId]
  scene.tracks = [{ ...pianoRoll(1), ...patch }]
  return song
}

const firstTrack = (json: string) => {
  const result = parseSong(json)
  if (!result.ok) throw new Error(result.error)
  return Object.values(result.song.scenes)[0].tracks[0]
}

describe('the compact view of a track', () => {
  it('is kept by a save and a load', () => {
    expect(firstTrack(serializeSong(withTrack({ compactView: 'notes' }))).compactView).toBe('notes')
  })

  it('is absent when the track follows the display preference, and kept when it chooses the roll', () => {
    expect('compactView' in firstTrack(serializeSong(withTrack({})))).toBe(false)
    expect(firstTrack(serializeSong(withTrack({ compactView: 'roll' }))).compactView).toBe('roll')
  })

  it('is dropped when it is not a view', () => {
    expect('compactView' in firstTrack(serializeSong(withTrack({ compactView: 'grid' })))).toBe(false)
    expect('compactView' in firstTrack(serializeSong(withTrack({ compactView: 4 })))).toBe(false)
  })

  it('is kept by a stored draft', () => {
    const song = withTrack({ compactView: 'notes' })
    const draft = { scene: song.scenes[song.parts[0].sceneId], partId: null, mix: song.mix }
    const result = validateDraft(JSON.parse(JSON.stringify(draft)))
    expect(result.ok && result.scene.tracks[0].compactView).toBe('notes')
  })

  it('is kept by a duplicate of the scene', () => {
    const song = withTrack({ compactView: 'notes' })
    const { scene } = cloneScene(song.scenes[song.parts[0].sceneId], song, counter('copy'))
    expect(scene.tracks[0].compactView).toBe('notes')
  })

  it('changes through the track update, is kept by the next edit, and is undone as an edit of the track', () => {
    const song = withTrack({})
    const start = initHistory(editorFromScene(song, song.scenes[song.parts[0].sceneId]))
    const [track] = start.present.editor.draft.tracks
    const edited = historyReducer(start, {
      type: 'act',
      action: { type: 'tracks/update', track: { ...track, compactView: 'notes' } },
      at: 0,
    })
    expect(edited.present.editor.draft.tracks[0].compactView).toBe('notes')
    expect(undoLabel(edited)).toBe('Edit track')
    const transposed = historyReducer(edited, {
      type: 'act',
      action: { type: 'tracks/update', track: { ...edited.present.editor.draft.tracks[0], transpose: 12 } },
      at: 10_000,
    })
    expect(transposed.present.editor.draft.tracks[0]).toMatchObject({ compactView: 'notes', transpose: 12 })
    const undone = historyReducer(historyReducer(transposed, { type: 'undo' }), { type: 'undo' })
    expect(undone.present.editor.draft.tracks[0].compactView).toBeUndefined()
  })
})
