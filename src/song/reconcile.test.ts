import { describe, expect, it, vi } from 'vitest'
import type { MelodyTrack } from '../audio/transport'
import { counter, fullScene, songWith } from './fixtures'
import { reconcileBuses, type TrackAudio } from './reconcile'
import { editorFromScene } from './reducer'

const track = (id: number, on = true): MelodyTrack => ({
  kind: 'pianoRoll',
  id,
  name: `Piano roll ${id}`,
  notes: [],
  sound: 'lead',
  on,
  transpose: 0,
})

const audio = (): TrackAudio => ({ silence: vi.fn(), dispose: vi.fn() })

const withDraft = (ids: number[][], draftTracks: MelodyTrack[]) => {
  const song = songWith(ids)
  return editorFromScene(song, { ...fullScene(counter('draft')), tracks: draftTracks })
}

describe('reconcileBuses', () => {
  it('does nothing when the state did not change', () => {
    const sink = audio()
    const s = withDraft([], [track(1)])
    reconcileBuses(s, s, sink)
    expect(sink.silence).not.toHaveBeenCalled()
    expect(sink.dispose).not.toHaveBeenCalled()
  })

  it('keeps the strip of a track that a saved scene still references', () => {
    const sink = audio()
    const prev = withDraft([[1]], [track(1)])
    const next = { ...prev, editor: { ...prev.editor, draft: { ...prev.editor.draft, tracks: [] } } }
    reconcileBuses(prev, next, sink)
    expect(sink.dispose).not.toHaveBeenCalled()
  })

  it('disposes a track that neither the draft nor any scene references', () => {
    const sink = audio()
    const prev = withDraft([[2]], [track(1), track(2)])
    const next = { ...prev, editor: { ...prev.editor, draft: { ...prev.editor.draft, tracks: [track(2)] } } }
    reconcileBuses(prev, next, sink)
    expect(sink.dispose).toHaveBeenCalledTimes(1)
    expect(sink.dispose).toHaveBeenCalledWith(1)
  })

  it('disposes the tracks of the old draft when another scene is loaded', () => {
    const sink = audio()
    const prev = withDraft([], [track(1), track(2)])
    const next = editorFromScene(prev.song, fullScene(counter('other')))
    reconcileBuses(prev, next, sink)
    expect(sink.dispose).toHaveBeenCalledWith(1)
    expect(sink.dispose).toHaveBeenCalledWith(2)
  })

  it('silences a track that was switched off and disposes nothing', () => {
    const sink = audio()
    const prev = withDraft([], [track(1)])
    const next = { ...prev, editor: { ...prev.editor, draft: { ...prev.editor.draft, tracks: [track(1, false)] } } }
    reconcileBuses(prev, next, sink)
    expect(sink.silence).toHaveBeenCalledWith(1)
    expect(sink.dispose).not.toHaveBeenCalled()
  })
})
