import { describe, expect, it } from 'vitest'
import { DEFAULT_MIX, TRACK_CHANNEL, newSlot, trackBus, type Mix } from '../audio/fx'
import { FEELS, feelOf, presetByName } from '../theory/presets'
import { RANDOM, applyPreset } from '../theory/progression'
import type { Action } from './actions'
import {
  COALESCE_MS,
  HISTORY_LIMIT,
  historyReducer,
  initHistory,
  redoLabel,
  undoLabel,
  type History,
  type HistoryAction,
} from './history'
import { counter, fullScene, songWith } from './fixtures'
import { initEditor, reducer, type EditorState } from './reducer'
import { editorFromScene } from './reducer'

const PRESET = 'Pop axis add9'

function chordsOnly(): EditorState {
  const progression = applyPreset(presetByName(PRESET), [])
  const slots = progression.slots.map((s, i) => ({ ...s, id: i + 1 }))
  const feel = FEELS[feelOf(presetByName(PRESET))]
  return initEditor({ key: 'C', mode: 'major-0', progression: { ...progression, slots }, feel }, counter())
}

const step = (h: History, ...actions: HistoryAction[]) => actions.reduce(historyReducer, h)
const act = (action: Action, at = 0): HistoryAction => ({ type: 'act', action, at })
const undo: HistoryAction = { type: 'undo' }
const redo: HistoryAction = { type: 'redo' }
const bpm = (n: number, at = 0) => act({ type: 'song/bpm', bpm: n }, at)
const fresh = () => initHistory(chordsOnly())

const withBass = () =>
  step(fresh(), act({ type: 'module/add', module: 'bass' }), act({ type: 'bass/regenerate', seed: 7 }, 10_000))

describe('history core', () => {
  it('records an undoable action and restores the state before it', () => {
    const h0 = fresh()
    const h1 = step(h0, bpm(100))
    expect(h1.present.song.bpm).toBe(100)
    expect(h1.past).toHaveLength(1)
    expect(undoLabel(h1)).toBe('Change tempo')
    const h2 = step(h1, undo)
    expect(h2.present).toBe(h0.present)
    expect(h2.past).toHaveLength(0)
    expect(h2.future).toHaveLength(1)
    expect(redoLabel(h2)).toBe('Change tempo')
  })

  it('redo reapplies the undone state', () => {
    const h1 = step(fresh(), bpm(100))
    const back = step(h1, undo, redo)
    expect(back.present).toBe(h1.present)
    expect(back.future).toHaveLength(0)
  })

  it('does nothing when there is nothing to undo or redo', () => {
    const h = fresh()
    expect(step(h, undo)).toBe(h)
    expect(step(h, redo)).toBe(h)
  })

  it('ignores an action that leaves the state unchanged', () => {
    const h = step(fresh(), bpm(100))
    expect(step(h, bpm(100, 5_000))).toBe(h)
  })

  it('clears the future on a new action after an undo', () => {
    const h = step(fresh(), bpm(100), act({ type: 'progression/key', key: 'D' }), undo)
    expect(h.future).toHaveLength(1)
    const next = step(h, act({ type: 'progression/mode', mode: 'minor-0' }))
    expect(next.future).toHaveLength(0)
    expect(step(next, redo)).toBe(next)
  })

  it('undoes a key change together with the notes of the tracks', () => {
    const notes = [60, 64, 67].map((midi, i) => ({ step: i, length: 1, midi }))
    const h = step(fresh(), act({ type: 'tracks/add', notes, sound: 'lead' }, 0))
    const keyed = step(h, act({ type: 'progression/key', key: 'D' }, 10_000))
    expect(keyed.present.editor.draft.tracks[0].notes.map((n) => n.midi)).toEqual([62, 66, 69])
    expect(keyed.past).toHaveLength(h.past.length + 1)
    const back = step(keyed, undo)
    expect(back.present).toEqual(h.present)
    expect(back.present.editor.draft.tracks[0].notes).toEqual(notes)
  })

  it('caps the past', () => {
    let h = fresh()
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) h = step(h, bpm(60 + (i % 2) * 10 + (i % 7), i * 10_000))
    expect(h.past.length).toBeLessThanOrEqual(HISTORY_LIMIT)
    expect(h.past).toHaveLength(HISTORY_LIMIT)
  })

  it('clears everything on workspace/load', () => {
    const song = { ...chordsOnly().song, name: 'Loaded' }
    const h = step(fresh(), bpm(100), undo, bpm(90, 5_000))
    const loaded = step(h, act({ type: 'workspace/load', song, draft: null, partId: null }))
    expect(loaded.past).toHaveLength(0)
    expect(loaded.future).toHaveLength(0)
    expect(loaded.present.song.name).toBe('Loaded')
  })

  it('applies a mix reported by the engine after a track channel was dropped without a step of its own', () => {
    const s = chordsOnly()
    const channels = { ...DEFAULT_MIX.channels, [trackBus(1)]: DEFAULT_MIX.channels.melody }
    const mix: Mix = { ...DEFAULT_MIX, channels }
    const h = step(initHistory({ ...s, song: { ...s.song, mix } }), act({ type: 'song/mix', mix: DEFAULT_MIX }))
    expect(h.past).toHaveLength(0)
    expect(h.present.song.mix).toBe(DEFAULT_MIX)
  })
})

describe('coalescing', () => {
  it('merges edits with the same key inside the window into one step', () => {
    const h = step(fresh(), bpm(100, 1000), bpm(101, 1200), bpm(102, 1400))
    expect(h.past).toHaveLength(1)
    expect(h.present.song.bpm).toBe(102)
    expect(step(h, undo).present.song.bpm).not.toBe(101)
  })

  it('undoes a whole gesture in one step', () => {
    const start = fresh()
    const h = step(start, bpm(100, 1000), bpm(110, 1100), bpm(120, 1200), undo)
    expect(h.present).toBe(start.present)
  })

  it('extends the window with every edit of the gesture', () => {
    const h = step(fresh(), bpm(100, 0), bpm(101, COALESCE_MS - 1), bpm(102, 2 * COALESCE_MS - 2))
    expect(h.past).toHaveLength(1)
  })

  it('starts a new step once the window has passed', () => {
    const h = step(fresh(), bpm(100, 0), bpm(101, COALESCE_MS))
    expect(h.past).toHaveLength(2)
  })

  it('does not merge different keys', () => {
    const h = step(fresh(), bpm(100, 0), act({ type: 'song/name', name: 'Other' }, 100))
    expect(h.past).toHaveLength(2)
  })

  it('does not merge an edit that follows an action without a key', () => {
    const h = step(fresh(), bpm(100, 0), act({ type: 'progression/key', key: 'D' }, 50), bpm(101, 100))
    expect(h.past).toHaveLength(3)
  })

  it('does not merge across an undo', () => {
    const h = step(fresh(), bpm(100, 0), undo, bpm(101, 50))
    expect(h.past).toHaveLength(1)
    expect(h.future).toHaveLength(0)
  })

  it('merges a mix slider drag, keeping the first label', () => {
    const mixed = (volume: number): Mix => ({
      ...DEFAULT_MIX,
      channels: { ...DEFAULT_MIX.channels, chords: { ...DEFAULT_MIX.channels.chords, volume } },
    })
    const h = step(
      fresh(),
      act({ type: 'song/mix', mix: mixed(0.8) }, 0),
      act({ type: 'song/mix', mix: mixed(0.6) }, 100),
      act({ type: 'song/mix', mix: mixed(0.4) }, 200),
    )
    expect(h.past).toHaveLength(1)
    expect(undoLabel(h)).toBe('Change Chords volume')
    expect(step(h, undo).present.song.mix).toEqual(DEFAULT_MIX)
  })

  it('merges note edits of the same track and keeps tracks apart', () => {
    const h0 = step(
      fresh(),
      act({ type: 'tracks/add', notes: [], sound: 'lead' }, 0),
      act({ type: 'tracks/add', notes: [], sound: 'lead' }, 10),
    )
    const [a, b] = h0.present.editor.draft.tracks
    const edit = (track: typeof a, length: number, at: number) =>
      act({ type: 'tracks/update', track: { ...track, notes: [{ step: 0, length, midi: 60 }] } }, at)
    const h = step(h0, edit(a, 1, 1000), edit(a, 2, 1100), edit(a, 3, 1200), edit(b, 1, 1300))
    expect(h.past).toHaveLength(h0.past.length + 2)
  })

  it('merges rename typing and repeat stepping per part', () => {
    const ids = { scene: 's1', part: 'p1' }
    const h0 = step(fresh(), act({ type: 'part/saveAsPart', name: 'Verse', ids }))
    const h = step(
      h0,
      act({ type: 'part/rename', partId: 'p1', name: 'Ve' }, 1000),
      act({ type: 'part/rename', partId: 'p1', name: 'Ver' }, 1100),
      act({ type: 'part/repeat', partId: 'p1', repeat: 2 }, 1200),
      act({ type: 'part/repeat', partId: 'p1', repeat: 3 }, 1300),
    )
    expect(h.past).toHaveLength(h0.past.length + 2)
  })
})

describe('part tempo history', () => {
  const withPart = () =>
    step(fresh(), act({ type: 'part/saveAsPart', name: 'Verse', ids: { scene: 's1', part: 'p1' } }))

  it('merges typing, labels the step and undoes it', () => {
    const h0 = withPart()
    const h = step(
      h0,
      act({ type: 'part/bpm', partId: 'p1', bpm: 1 }, 1000),
      act({ type: 'part/bpm', partId: 'p1', bpm: 12 }, 1100),
      act({ type: 'part/bpm', partId: 'p1', bpm: 120 }, 1200),
    )
    expect(h.past).toHaveLength(h0.past.length + 1)
    expect(undoLabel(h)).toBe('Change part tempo')
    expect(step(h, undo).present.song.parts[0].bpm).toBeUndefined()
  })

  it('records the reset as a step of its own', () => {
    const set = step(withPart(), act({ type: 'part/bpm', partId: 'p1', bpm: 120 }, 1000))
    const h = step(set, act({ type: 'part/bpm', partId: 'p1', bpm: null }, 1100))
    expect(h.past).toHaveLength(set.past.length + 1)
    expect(undoLabel(h)).toBe('Use song tempo')
    expect(step(h, undo).present.song.parts[0].bpm).toBe(120)
  })
})

describe('undo through the reducer', () => {
  it('restores a removed module with its settings and seeds', () => {
    const before = withBass()
    const bass = before.present.editor.draft.bass
    expect(bass?.bars.length).toBeGreaterThan(0)
    const removed = step(before, act({ type: 'module/remove', module: 'bass' }, 20_000))
    expect(removed.present.editor.draft.bass).toBeNull()
    expect(removed.notice?.text).toBe('Removed Bass')
    expect(undoLabel(removed)).toBe('Remove Bass')
    const back = step(removed, undo)
    expect(back.present.editor.draft.bass).toEqual(bass)
    expect(back.present).toBe(before.present)
  })

  it('restores a deleted part with its order and scene', () => {
    let h = fresh()
    const ids = ['a', 'b', 'c'].map((n) => ({ scene: `s-${n}`, part: `p-${n}` }))
    h = step(h, ...ids.map((x, i) => act({ type: 'part/new', name: `Part ${i + 1}`, ids: x }, i * 10_000)))
    const order = h.present.song.parts.map((p) => p.id)
    const scene = h.present.song.scenes['s-b']
    expect(order).toEqual(['p-a', 'p-b', 'p-c'])
    const removed = step(h, act({ type: 'part/remove', partId: 'p-b' }, 50_000))
    expect(removed.present.song.parts.map((p) => p.id)).toEqual(['p-a', 'p-c'])
    expect(removed.present.song.scenes['s-b']).toBeUndefined()
    expect(removed.notice?.text).toBe('Deleted Part 2')
    const back = step(removed, undo)
    expect(back.present.song.parts.map((p) => p.id)).toEqual(order)
    expect(back.present.song.scenes['s-b']).toEqual(scene)
  })

  it('restores a deleted track with its notes and its mix channel', () => {
    const s = editorFromScene(songWith([]), fullScene(counter('draft'), [1]))
    const bus = trackBus(1)
    const channel = { ...DEFAULT_MIX.channels.melody, volume: 0.3 }
    const mix: Mix = { ...DEFAULT_MIX, channels: { ...DEFAULT_MIX.channels, [bus]: channel } }
    const h0 = step(initHistory(s), act({ type: 'song/mix', mix }))
    const notes = h0.present.editor.draft.tracks[0].notes
    expect(notes.length).toBeGreaterThan(0)

    const removed = step(h0, act({ type: 'tracks/remove', id: 1 }, 10_000))
    expect(removed.present.editor.draft.tracks).toEqual([])
    const settled = step(removed, act({ type: 'song/mix', mix: DEFAULT_MIX }, 10_050))
    expect(settled.present.song.mix.channels[bus]).toBeUndefined()
    expect(settled.past).toHaveLength(removed.past.length)

    const back = step(settled, undo)
    expect(back.present.editor.draft.tracks[0].notes).toEqual(notes)
    expect(back.present.song.mix.channels[bus]).toEqual(channel)
  })

  it('restores the exact progression after a regenerate, and redo brings the new one back', () => {
    const before = fresh()
    const after = step(before, act({ type: 'progression/regenerate', seed: 42, groove: true }))
    expect(after.present.editor.draft.chords).not.toEqual(before.present.editor.draft.chords)
    expect(after.notice?.text).toBe('Regenerated the progression')
    expect(undoLabel(after)).toBe('Regenerate')

    const back = step(after, undo)
    expect(back.present.editor.draft.chords).toEqual(before.present.editor.draft.chords)
    expect(back.present.slotIds).toEqual(before.present.slotIds)

    const again = step(back, redo)
    expect(again.present).toEqual(after.present)
    expect(again.present).toEqual(reducer(before.present, { type: 'progression/regenerate', seed: 42, groove: true }))
  })

  it('shows a notice only for destructive actions and numbers them', () => {
    const h = step(fresh(), bpm(100), act({ type: 'progression/regenerate', seed: 1, groove: false }, 10_000))
    expect(h.notice).toEqual({ seq: 1, text: 'Regenerated the progression' })
    const next = step(h, act({ type: 'progression/choose', source: RANDOM, seed: 3, groove: false }, 20_000))
    expect(next.notice?.seq).toBe(2)
    expect(step(next, undo).notice).toBe(next.notice)
  })
})

describe('melody options', () => {
  const withMelody = () => step(fresh(), act({ type: 'module/add', module: 'melody' }))
  const rate = (h: History) => h.present.editor.draft.melody?.rate

  it('records one undo step per option, labelled by the option', () => {
    const h0 = withMelody()
    const h1 = step(h0, act({ type: 'melody/options', patch: { rate: 'swing' } }, 10_000))
    expect(rate(h1)).toBe('swing')
    expect(undoLabel(h1)).toBe('Change melody rhythm')
    const h2 = step(h1, act({ type: 'melody/options', patch: { sound: 'flute' } }, 10_010))
    expect(undoLabel(h2)).toBe('Change melody sound')
    expect(h2.past).toHaveLength(h1.past.length + 1)
  })

  it('undoes and redoes an option change', () => {
    const h0 = withMelody()
    const h1 = step(h0, act({ type: 'melody/options', patch: { rate: 'swing' } }, 10_000))
    const back = step(h1, undo)
    expect(back.present).toBe(h0.present)
    expect(redoLabel(back)).toBe('Change melody rhythm')
    expect(rate(step(back, redo))).toBe('swing')
  })

  it('labels a patch of several options generically and ignores a no-op', () => {
    const h0 = withMelody()
    const h1 = step(h0, act({ type: 'melody/options', patch: { penta: true, follow: 'chord' } }, 10_000))
    expect(undoLabel(h1)).toBe('Change melody options')
    expect(step(h1, act({ type: 'melody/options', patch: { penta: true } }, 20_000))).toBe(h1)
  })
})

describe('mix steps', () => {
  const edit = (h: History, change: (mix: Mix) => void, at = 0) => {
    const mix = structuredClone(h.present.song.mix)
    change(mix)
    return step(h, act({ type: 'song/mix', mix }, at))
  }
  const slot = (id: number, type: 'delay' | 'chorus' | 'filter', on = true) => ({ ...newSlot(type, id), on })
  const withFx = () => edit(fresh(), (m) => (m.channels.bass.fx = [slot(1, 'delay'), slot(2, 'chorus')]), -10_000)

  it('keys a drag of one scalar by the channel and what moved', () => {
    let h = fresh()
    for (const [i, v] of [0.9, 0.8, 0.7].entries()) h = edit(h, (m) => (m.channels.bass.volume = v), i * 50)
    expect(h.past).toHaveLength(1)
    expect(undoLabel(h)).toBe('Change Bass volume')
  })

  it('keeps two different scalars of one channel apart', () => {
    let h = edit(fresh(), (m) => (m.channels.bass.volume = 0.5), 0)
    h = edit(h, (m) => (m.channels.bass.pan = 0.5), 50)
    expect(h.past.map((p) => p.label)).toEqual(['Change Bass volume', 'Change Bass pan'])
  })

  it('merges the drag of one effect param and labels it by effect and param', () => {
    let h = withFx()
    h = edit(h, (m) => (m.channels.bass.fx[0].params = { ...m.channels.bass.fx[0].params, feedback: 0.5 } as never), 0)
    h = edit(
      h,
      (m) => (m.channels.bass.fx[0].params = { ...m.channels.bass.fx[0].params, feedback: 0.6 } as never),
      100,
    )
    expect(h.past).toHaveLength(2)
    expect(undoLabel(h)).toBe('Change Bass delay feedback')
    h = edit(h, (m) => (m.channels.bass.fx[1].params = { ...m.channels.bass.fx[1].params, depth: 0.1 } as never), 150)
    expect(h.past).toHaveLength(3)
    expect(undoLabel(h)).toBe('Change Bass chorus depth')
  })

  it('gives structural changes and mute a step each, never merged', () => {
    let h = fresh()
    h = edit(h, (m) => (m.channels.bass.fx = [slot(1, 'delay')]), 0)
    h = edit(h, (m) => m.channels.bass.fx.push(slot(2, 'chorus')), 10)
    h = edit(h, (m) => m.channels.bass.fx.reverse(), 20)
    h = edit(h, (m) => (m.channels.bass.fx[0].on = false), 30)
    h = edit(h, (m) => (m.channels.bass.fx[0].on = true), 40)
    h = edit(h, (m) => (m.channels.bass.fx[0] = slot(2, 'filter')), 50)
    h = edit(h, (m) => m.channels.bass.fx.pop(), 60)
    h = edit(h, (m) => (m.channels.bass.muted = true), 70)
    h = edit(h, (m) => (m.channels.bass.muted = false), 80)
    expect(h.past.map((p) => p.label).slice(-8)).toEqual([
      'Add Bass chorus',
      'Reorder Bass effects',
      'Bypass Bass chorus',
      'Enable Bass chorus',
      'Change Bass chorus to filter',
      'Remove Bass delay',
      'Mute Bass',
      'Unmute Bass',
    ])
    expect(h.past).toHaveLength(9)
  })

  it('labels a preset, which moves several params at once', () => {
    const h = edit(withFx(), (m) => {
      m.channels.bass.fx[0] = {
        ...m.channels.bass.fx[0],
        params: { division: '1/4', feedback: 0.6, tone: 2500, mix: 0.35 },
      } as never
    })
    expect(undoLabel(h)).toBe('Apply Bass delay preset')
  })

  it('treats a missing track channel as the default one and names it after the track', () => {
    const s = editorFromScene(songWith([]), fullScene(counter('draft'), [1]))
    const h = edit(initHistory(s), (m) => {
      m.channels[trackBus(1)] = { ...structuredClone(TRACK_CHANNEL), volume: 0.4 }
    })
    expect(undoLabel(h)).toBe('Change Piano roll 1 volume')
  })

  it('keys the master volume and gives its mute a step', () => {
    let h = edit(fresh(), (m) => (m.master = 0.5), 0)
    h = edit(h, (m) => (m.master = 0.4), 50)
    h = edit(h, (m) => (m.masterMuted = true), 60)
    expect(h.past.map((p) => p.label)).toEqual(['Change master volume', 'Mute master'])
  })

  it('falls back to one generic step when several things change at once', () => {
    const h = edit(fresh(), (m) => {
      m.channels.bass.volume = 0.2
      m.channels.drums.volume = 0.2
    })
    expect(undoLabel(h)).toBe('Change mix')
  })

  it('undoes an effect edit back to the exact mix', () => {
    const base = withFx()
    const h = edit(base, (m) => (m.channels.bass.fx[0].on = false))
    expect(step(h, undo).present.song.mix).toEqual(base.present.song.mix)
  })
})
