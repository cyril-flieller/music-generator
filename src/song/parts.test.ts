import { describe, expect, it } from 'vitest'
import { trackBus } from '../audio'
import type { Action, PartIds } from './actions'
import { counter, songWith } from './fixtures'
import { initEditor, reducer, editorFromScene, type EditorState } from './reducer'
import { isDirty } from './scene'
import type { Scene } from './types'

const act = (s: EditorState, ...actions: Action[]) => actions.reduce(reducer, s)

let n = 0
const ids = (): PartIds => ({ scene: `scene-${++n}`, part: `part-${n}` })

const edit = (tag: string): Action => ({ type: 'chords/rhythmAt', index: 0, rhythm: tag })

const blank = (): EditorState => initEditor(undefined, counter('i'))

// A song of parts [1], [2, 3] and []: parts p1 p2 p3 with track ids in their scenes.
function arranged(linked: number | null = null): EditorState {
  const song = songWith([[1], [2, 3], []], counter('s'))
  const first = song.parts[linked ?? 0]
  const scene = song.scenes[first.sceneId]
  return editorFromScene(song, scene, linked === null ? null : first.id)
}

const sceneOf = (s: EditorState, partId: string): Scene => {
  const part = s.song.parts.find((p) => p.id === partId)!
  return s.song.scenes[part.sceneId]
}

describe('part/saveAsPart', () => {
  it('adds the part and links the editor to it', () => {
    const s = act(blank(), edit('a'), { type: 'part/saveAsPart', name: 'Verse', ids: ids() })
    const part = s.song.parts[0]
    expect(part).toMatchObject({ name: 'Verse', repeat: 1 })
    expect(s.editor.partId).toBe(part.id)
    expect(s.editor.draft).toBe(s.song.scenes[part.sceneId])
    expect(isDirty(s.editor, s.song)).toBe(false)
  })

  it('uses the ids it was given', () => {
    const given = { scene: 'my-scene', part: 'my-part' }
    const s = act(blank(), { type: 'part/saveAsPart', name: 'Verse', ids: given })
    expect(s.song.parts[0].id).toBe('my-part')
    expect(s.song.parts[0].sceneId).toBe('my-scene')
    expect(s.editor.draft.id).toBe('my-scene')
  })

  it('is deterministic for the same action', () => {
    const action: Action = { type: 'part/saveAsPart', name: 'Verse', ids: { scene: 'a', part: 'b' } }
    const s = blank()
    expect(act(s, action)).toEqual(act(s, action))
  })

  it('goes to the end without afterPartId or with an unknown one', () => {
    const base = arranged()
    const last = (a: Action) => act(base, a).song.parts.at(-1)?.name
    expect(last({ type: 'part/saveAsPart', name: 'A', ids: ids() })).toBe('A')
    expect(last({ type: 'part/saveAsPart', name: 'B', afterPartId: 'missing', ids: ids() })).toBe('B')
    expect(last({ type: 'part/saveAsPart', name: 'C', afterPartId: null, ids: ids() })).toBe('C')
  })

  it('places it right after afterPartId', () => {
    const base = arranged()
    const s = act(base, { type: 'part/saveAsPart', name: 'Bridge', afterPartId: base.song.parts[0].id, ids: ids() })
    expect(s.song.parts[1].name).toBe('Bridge')
    expect(s.song.parts).toHaveLength(4)
  })

  it('falls back to a numbered name', () => {
    const s = act(blank(), { type: 'part/saveAsPart', name: '   ', ids: ids() })
    expect(s.song.parts[0].name).toBe('Part 1')
  })

  it('renumbers the tracks of the copy, copies their mix and keeps the slot ids', () => {
    const base = act(arranged(), { type: 'part/load', partId: arranged().song.parts[1].id })
    const before = base.slotIds
    const s = act(base, { type: 'part/saveAsPart', name: 'Copy', ids: ids() })
    const draftIds = s.editor.draft.tracks.map((t) => t.id)
    expect(draftIds).toEqual([base.song.nextTrackId, base.song.nextTrackId + 1])
    for (const [i, id] of draftIds.entries()) {
      expect(s.song.mix.channels[trackBus(id)]).toEqual(
        base.song.mix.channels[trackBus(base.editor.draft.tracks[i].id)],
      )
    }
    expect(s.slotIds).toBe(before)
    expect(s.song.nextTrackId).toBe(base.song.nextTrackId + 2)
  })
})

describe('dirty transitions', () => {
  const dirty = (s: EditorState) => isDirty(s.editor, s.song)

  it('goes clean on save, dirty on edit, clean on update', () => {
    let s = act(blank(), edit('a'))
    expect(dirty(s)).toBe(true)
    s = act(s, { type: 'part/saveAsPart', name: 'Verse', ids: ids() })
    expect(dirty(s)).toBe(false)
    s = act(s, edit('b'))
    expect(dirty(s)).toBe(true)
    s = act(s, { type: 'part/update' })
    expect(dirty(s)).toBe(false)
  })

  it('goes clean on revert and on load', () => {
    let s = act(arranged(1), edit('x'))
    expect(dirty(s)).toBe(true)
    s = act(s, { type: 'part/revert' })
    expect(dirty(s)).toBe(false)
    s = act(s, edit('y'))
    s = act(s, { type: 'part/load', partId: s.song.parts[2].id })
    expect(dirty(s)).toBe(false)
  })

  it('stays clean when a duplicate or a rename touches the song', () => {
    let s = arranged(0)
    s = act(s, { type: 'part/duplicate', partId: s.song.parts[1].id, ids: ids() })
    s = act(s, { type: 'part/rename', partId: s.song.parts[0].id, name: 'Intro' })
    expect(dirty(s)).toBe(false)
  })
})

describe('part/update', () => {
  it('writes the draft into the scene of the linked part and nowhere else', () => {
    const base = arranged(1)
    const others = [sceneOf(base, base.song.parts[0].id), sceneOf(base, base.song.parts[2].id)]
    const s = act(base, edit('changed'))
    const updated = act(s, { type: 'part/update' })
    const scene = sceneOf(updated, base.song.parts[1].id)
    expect(scene.chords.rhythmOverrides[0]).toBe('changed')
    expect(scene.id).toBe(base.editor.draft.id)
    expect(updated.editor.draft).toBe(scene)
    expect(sceneOf(updated, base.song.parts[0].id)).toBe(others[0])
    expect(sceneOf(updated, base.song.parts[2].id)).toBe(others[1])
    expect(updated.editor.partId).toBe(base.editor.partId)
  })

  it('does nothing without a linked part', () => {
    const s = act(arranged(), edit('x'))
    expect(act(s, { type: 'part/update' })).toBe(s)
  })

  it('drops the mix channel of a track removed from the draft', () => {
    const base = arranged(1)
    const gone = base.editor.draft.tracks[0].id
    const s = act(base, { type: 'tracks/remove', id: gone }, { type: 'part/update' })
    expect(s.song.mix.channels[trackBus(gone)]).toBeUndefined()
    expect(s.song.mix.channels[trackBus(base.editor.draft.tracks[1].id)]).toBeDefined()
  })

  it('takes the next track id past the tracks of the draft', () => {
    const base = arranged(0)
    const s = act(base, { type: 'tracks/add', notes: [], sound: 'lead' }, { type: 'part/update' })
    expect(s.song.nextTrackId).toBeGreaterThan(Math.max(...s.editor.draft.tracks.map((t) => t.id)))
  })
})

describe('part/saveAsNew', () => {
  it('creates a copy right after the linked part and links to it', () => {
    const base = arranged(1)
    const edited = act(base, edit('variation'))
    const s = act(edited, { type: 'part/saveAsNew', ids: ids() })
    const linked = base.song.parts[1]
    expect(s.song.parts).toHaveLength(4)
    expect(s.song.parts[2].name).toBe(`${linked.name} copy`)
    expect(s.editor.partId).toBe(s.song.parts[2].id)
    expect(s.song.parts[2].sceneId).not.toBe(linked.sceneId)
    expect(sceneOf(s, s.song.parts[2].id).chords.rhythmOverrides[0]).toBe('variation')
    expect(isDirty(s.editor, s.song)).toBe(false)
  })

  it('leaves the original part as it was saved', () => {
    const base = arranged(1)
    const originalScene = sceneOf(base, base.song.parts[1].id)
    const s = act(base, edit('variation'), { type: 'part/saveAsNew', ids: ids() })
    expect(sceneOf(s, base.song.parts[1].id)).toBe(originalScene)
  })

  it('takes the given name', () => {
    const s = act(arranged(1), { type: 'part/saveAsNew', name: 'Chorus 2', ids: ids() })
    expect(s.song.parts[2].name).toBe('Chorus 2')
  })

  it('appends a numbered part when nothing is linked', () => {
    const s = act(blank(), { type: 'part/saveAsNew', ids: ids() })
    expect(s.song.parts[0].name).toBe('Part 1')
    expect(s.editor.partId).toBe(s.song.parts[0].id)
  })
})

describe('part/revert', () => {
  it('puts the saved scene back in the draft', () => {
    const base = arranged(1)
    const s = act(base, edit('x'), { type: 'part/revert' })
    expect(s.editor.draft).toBe(sceneOf(base, base.song.parts[1].id))
    expect(s.editor.partId).toBe(base.editor.partId)
    expect(s.slotIds).toEqual(s.editor.draft.chords.slots.map((_, i) => i + 1))
  })

  it('does nothing without a linked part', () => {
    const s = act(arranged(), edit('x'))
    expect(act(s, { type: 'part/revert' })).toBe(s)
  })
})

describe('part/load', () => {
  it('loads the scene of the part and links to it', () => {
    const base = arranged()
    const target = base.song.parts[1]
    const s = act(base, { type: 'part/load', partId: target.id })
    expect(s.editor.partId).toBe(target.id)
    expect(s.editor.draft).toBe(base.song.scenes[target.sceneId])
  })

  it('throws away unsaved edits of the draft without asking', () => {
    const base = act(arranged(0), edit('lost'))
    const s = act(base, { type: 'part/load', partId: base.song.parts[2].id })
    expect(s.editor.draft.chords.rhythmOverrides[0]).not.toBe('lost')
  })

  it('does nothing for an unknown part', () => {
    const base = arranged()
    expect(act(base, { type: 'part/load', partId: 'nope' })).toBe(base)
  })

  it('takes the chord count of the loaded part', () => {
    const base = act(arranged(), { type: 'progression/length', length: 6, seed: 1, groove: false })
    const part = base.song.parts[1]
    const loaded = act(base, { type: 'part/load', partId: part.id })
    expect(loaded.length).toBe(base.song.scenes[part.sceneId].chords.slots.length)
  })
})

describe('part/duplicate', () => {
  it('adds an independent part right after the source', () => {
    const base = arranged()
    const source = base.song.parts[1]
    const s = act(base, { type: 'part/duplicate', partId: source.id, ids: ids() })
    const copy = s.song.parts[2]
    expect(copy.name).toBe(`${source.name} copy`)
    expect(copy.repeat).toBe(source.repeat)
    expect(copy.sceneId).not.toBe(source.sceneId)
    const copied = s.song.scenes[copy.sceneId]
    const original = s.song.scenes[source.sceneId]
    expect(copied.id).toBe(copy.sceneId)
    expect(copied.tracks.map((t) => t.id).some((id) => original.tracks.some((o) => o.id === id))).toBe(false)
    expect(copied.chords).toEqual(original.chords)
    expect(s.song.nextTrackId).toBe(base.song.nextTrackId + original.tracks.length)
  })

  it('copies the mix of the tracks onto the new track buses', () => {
    const base = arranged()
    const source = base.song.parts[1]
    const s = act(base, { type: 'part/duplicate', partId: source.id, ids: ids() })
    const from = s.song.scenes[source.sceneId].tracks
    const to = s.song.scenes[s.song.parts[2].sceneId].tracks
    to.forEach((t, i) => {
      expect(s.song.mix.channels[trackBus(t.id)]).toEqual(s.song.mix.channels[trackBus(from[i].id)])
    })
  })

  it('does not follow edits made to the source afterwards', () => {
    const base = arranged()
    const source = base.song.parts[0]
    let s = act(base, { type: 'part/duplicate', partId: source.id, ids: ids() })
    const copyScene = s.song.scenes[s.song.parts[1].sceneId]
    s = act(s, { type: 'part/load', partId: source.id }, edit('source only'), { type: 'part/update' })
    expect(s.song.scenes[s.song.parts[1].sceneId]).toBe(copyScene)
    expect(s.song.scenes[source.sceneId].chords.rhythmOverrides[0]).toBe('source only')
  })

  it('leaves the editor alone', () => {
    const base = act(arranged(0), edit('x'))
    const s = act(base, { type: 'part/duplicate', partId: base.song.parts[1].id, ids: ids() })
    expect(s.editor).toBe(base.editor)
  })

  it('uses the ids it was given and ignores an unknown part', () => {
    const base = arranged()
    const s = act(base, { type: 'part/duplicate', partId: base.song.parts[0].id, ids: { scene: 'sc', part: 'pt' } })
    expect(s.song.parts[1].id).toBe('pt')
    expect(s.song.parts[1].sceneId).toBe('sc')
    expect(act(base, { type: 'part/duplicate', partId: 'nope', ids: ids() })).toBe(base)
  })
})

describe('part/remove', () => {
  it('removes a part that is not linked and keeps the link', () => {
    const base = arranged(0)
    const s = act(base, { type: 'part/remove', partId: base.song.parts[2].id })
    expect(s.song.parts).toHaveLength(2)
    expect(s.editor.partId).toBe(base.editor.partId)
    expect(s.editor.draft).toBe(base.editor.draft)
  })

  it('drops the scene and the track channels of the removed part', () => {
    const base = arranged(0)
    const removed = base.song.parts[1]
    const s = act(base, { type: 'part/remove', partId: removed.id })
    expect(s.song.scenes[removed.sceneId]).toBeUndefined()
    expect(s.song.mix.channels[trackBus(2)]).toBeUndefined()
    expect(s.song.mix.channels[trackBus(1)]).toBeDefined()
  })

  it('detaches the editor but keeps the draft and the mix of its tracks when the linked part goes', () => {
    const base = act(arranged(1), edit('unsaved'))
    const s = act(base, { type: 'part/remove', partId: base.editor.partId! })
    expect(s.song.parts).toHaveLength(2)
    expect(s.editor.partId).toBeNull()
    expect(s.editor.draft).toBe(base.editor.draft)
    expect(s.editor.draft.chords.rhythmOverrides[0]).toBe('unsaved')
    for (const t of s.editor.draft.tracks) {
      expect(s.song.mix.channels[trackBus(t.id)]).toEqual(base.song.mix.channels[trackBus(t.id)])
    }
  })

  it('does nothing for an unknown part', () => {
    const base = arranged(0)
    expect(act(base, { type: 'part/remove', partId: 'nope' })).toBe(base)
  })

  it('leaves an empty arrangement once every part is gone', () => {
    let s = arranged(0)
    for (const p of [...s.song.parts]) s = act(s, { type: 'part/remove', partId: p.id })
    expect(s.song.parts).toEqual([])
    expect(s.song.scenes).toEqual({})
    expect(s.editor.partId).toBeNull()
  })
})

describe('part/move', () => {
  const names = (s: EditorState) => s.song.parts.map((p) => p.id)

  it('moves a part to an index', () => {
    const base = arranged()
    const [a, b, c] = names(base)
    expect(names(act(base, { type: 'part/move', partId: a, toIndex: 2 }))).toEqual([b, c, a])
    expect(names(act(base, { type: 'part/move', partId: c, toIndex: 0 }))).toEqual([c, a, b])
  })

  it('clamps the index to the bounds', () => {
    const base = arranged()
    const [a, b, c] = names(base)
    expect(names(act(base, { type: 'part/move', partId: a, toIndex: 99 }))).toEqual([b, c, a])
    expect(names(act(base, { type: 'part/move', partId: c, toIndex: -5 }))).toEqual([c, a, b])
  })

  it('keeps the state when nothing moves or the input is not usable', () => {
    const base = arranged()
    const [a] = names(base)
    expect(act(base, { type: 'part/move', partId: a, toIndex: 0 })).toBe(base)
    expect(act(base, { type: 'part/move', partId: a, toIndex: Number.NaN })).toBe(base)
    expect(act(base, { type: 'part/move', partId: 'nope', toIndex: 1 })).toBe(base)
  })

  it('does not touch the editor', () => {
    const base = arranged(1)
    expect(act(base, { type: 'part/move', partId: base.song.parts[0].id, toIndex: 2 }).editor).toBe(base.editor)
  })
})

describe('part/rename and part/repeat', () => {
  it('renames, trimming, and keeps the old name for a blank one', () => {
    const base = arranged()
    const id = base.song.parts[0].id
    expect(act(base, { type: 'part/rename', partId: id, name: '  Intro  ' }).song.parts[0].name).toBe('Intro')
    expect(act(base, { type: 'part/rename', partId: id, name: '   ' }).song.parts[0].name).toBe('Part 1')
  })

  it('ignores an unknown part', () => {
    const base = arranged()
    expect(act(base, { type: 'part/rename', partId: 'nope', name: 'x' })).toBe(base)
    expect(act(base, { type: 'part/repeat', partId: 'nope', repeat: 3 })).toBe(base)
  })

  it('sets the repeat count within bounds', () => {
    const base = arranged()
    const id = base.song.parts[0].id
    const repeat = (value: number) => act(base, { type: 'part/repeat', partId: id, repeat: value }).song.parts[0].repeat
    expect(repeat(4)).toBe(4)
    expect(repeat(0)).toBe(1)
    expect(repeat(1000)).toBe(64)
    expect(repeat(Number.NaN)).toBe(1)
  })

  it('does not make the editor dirty', () => {
    const base = arranged(0)
    const s = act(base, { type: 'part/repeat', partId: base.song.parts[0].id, repeat: 3 })
    expect(isDirty(s.editor, s.song)).toBe(false)
  })
})

describe('part/bpm', () => {
  it('sets and resets the tempo of one part', () => {
    const base = arranged()
    const [first, second] = base.song.parts.map((p) => p.id)
    const set = act(base, { type: 'part/bpm', partId: first, bpm: 140 })
    expect(set.song.parts.map((p) => p.bpm)).toEqual([140, undefined, undefined])
    const reset = act(set, { type: 'part/bpm', partId: first, bpm: null })
    expect('bpm' in reset.song.parts[0]).toBe(false)
    expect(act(base, { type: 'part/bpm', partId: second, bpm: null }).song).toEqual(base.song)
  })

  it('clamps like the song tempo and ignores an unknown part', () => {
    const base = arranged()
    const id = base.song.parts[0].id
    const bpm = (value: number) => act(base, { type: 'part/bpm', partId: id, bpm: value }).song.parts[0].bpm
    expect(bpm(5)).toBe(50)
    expect(bpm(1000)).toBe(180)
    expect(act(base, { type: 'part/bpm', partId: 'nope', bpm: 100 })).toBe(base)
  })

  it('leaves the song tempo and the editor alone', () => {
    const base = arranged(0)
    const s = act(base, { type: 'part/bpm', partId: base.song.parts[0].id, bpm: 140 })
    expect(s.song.bpm).toBe(base.song.bpm)
    expect(s.editor).toBe(base.editor)
    expect(isDirty(s.editor, s.song)).toBe(false)
  })
})

describe('part/new', () => {
  it('adds a blank chords-only part and leaves the editor alone', () => {
    const base = act(arranged(0), edit('x'))
    const s = act(base, { type: 'part/new', name: 'Outro', ids: { scene: 'sc', part: 'pt' } })
    const part = s.song.parts.at(-1)!
    expect(part).toMatchObject({ id: 'pt', sceneId: 'sc', name: 'Outro', repeat: 1 })
    const scene = s.song.scenes.sc
    expect(scene.id).toBe('sc')
    expect([scene.bass, scene.drums, scene.melody, scene.tracks]).toEqual([null, null, null, []])
    expect(scene.chords.slots.length).toBeGreaterThan(0)
    expect(s.editor).toBe(base.editor)
  })

  it('inserts after the given part', () => {
    const base = arranged()
    const s = act(base, { type: 'part/new', name: 'Bridge', afterPartId: base.song.parts[0].id, ids: ids() })
    expect(s.song.parts[1].name).toBe('Bridge')
  })

  it('can be loaded and linked right after', () => {
    const s = act(
      blank(),
      { type: 'part/new', name: 'Intro', ids: { scene: 'sc', part: 'pt' } },
      { type: 'part/load', partId: 'pt' },
    )
    expect(s.editor.partId).toBe('pt')
    expect(isDirty(s.editor, s.song)).toBe(false)
  })

  it('does not change the song mix or the next track id', () => {
    const base = arranged()
    const s = act(base, { type: 'part/new', name: 'Intro', ids: ids() })
    expect(s.song.mix).toEqual(base.song.mix)
    expect(s.song.nextTrackId).toBe(base.song.nextTrackId)
  })
})
