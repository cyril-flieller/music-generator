import { describe, expect, it, vi } from 'vitest'
import type { MelodyTrack } from '../audio/transport'
import { reconcileBuses, type TrackAudio } from '../song/reconcile'
import { editorFromScene, reducer, type EditorState } from '../song/reducer'
import { counter, fullScene } from '../song/fixtures'
import { newSong } from '../song/song'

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

function stateWith(tracks: MelodyTrack[]): EditorState {
  const state = editorFromScene(newSong(counter()), { ...fullScene(counter('scene')), tracks })
  return { ...state, song: { ...state.song, nextTrackId: Math.max(0, ...tracks.map((t) => t.id)) + 1 } }
}

// What the hook does: dispatch, then reconcile the audio after the commit.
function run(state: EditorState, action: Parameters<typeof reducer>[1], sink: TrackAudio) {
  const next = reducer(state, action)
  reconcileBuses(state, next, sink)
  return next
}

const tracksOf = (s: EditorState) => s.editor.draft.tracks

describe('tracks/add', () => {
  it('appends a named piano roll that is on and untransposed', () => {
    const next = run(stateWith([track(1)]), { type: 'tracks/add', notes: [], sound: 'pad' }, audio())
    expect(tracksOf(next)).toHaveLength(2)
    expect(tracksOf(next)[1]).toEqual({ ...track(2), sound: 'pad', name: 'Piano roll 2' })
  })

  it('takes ids from the song counter and never reuses one', () => {
    const sink = audio()
    let s = stateWith([])
    s = run(s, { type: 'tracks/add', notes: [], sound: 'pad' }, sink)
    s = run(s, { type: 'tracks/remove', id: 1 }, sink)
    s = run(s, { type: 'tracks/add', notes: [], sound: 'pad' }, sink)
    expect(tracksOf(s).map((t) => t.id)).toEqual([2])
    expect(s.song.nextTrackId).toBe(3)
  })
})

describe('tracks/remove', () => {
  it('drops the track and disposes its audio', () => {
    const sink = audio()
    const next = run(stateWith([track(1), track(2)]), { type: 'tracks/remove', id: 1 }, sink)
    expect(tracksOf(next).map((t) => t.id)).toEqual([2])
    expect(sink.dispose).toHaveBeenCalledWith(1)
    expect(sink.dispose).toHaveBeenCalledTimes(1)
  })
})

describe('tracks/update', () => {
  it('silences the queued notes of a track that is switched off', () => {
    const sink = audio()
    const next = run(stateWith([track(1), track(2)]), { type: 'tracks/update', track: track(2, false) }, sink)
    expect(tracksOf(next)[1].on).toBe(false)
    expect(sink.silence).toHaveBeenCalledWith(2)
  })

  it('leaves the audio alone for any other change', () => {
    const sink = audio()
    run(stateWith([track(1, false)]), { type: 'tracks/update', track: track(1, true) }, sink)
    run(stateWith([track(1)]), { type: 'tracks/update', track: { ...track(1), transpose: 2 } }, sink)
    expect(sink.silence).not.toHaveBeenCalled()
    expect(sink.dispose).not.toHaveBeenCalled()
  })
})
