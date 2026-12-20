import { describe, expect, it } from 'vitest'
import { RHYTHMS, styleRhythmsFor } from '../theory/bassRhythms'
import { CHANGE_PATTERNS, CHORD_RHYTHMS } from '../theory/comping'
import { DRUM_PATTERNS, patternRows } from '../theory/drums'
import { FEELS, feelOf, presetByName } from '../theory/presets'
import { applyPreset } from '../theory/progression'
import { fitsMeter, type Meter } from '../theory/time'
import type { Action } from './actions'
import { describeAction } from './describe'
import { counter, pianoRoll } from './fixtures'
import { historyReducer, initHistory, undoLabel } from './history'
import { initEditor, reducer, type EditorState } from './reducer'

const PRESET = 'Pop axis add9'

function start(): EditorState {
  const progression = applyPreset(presetByName(PRESET), [])
  const slots = progression.slots.map((s, i) => ({ ...s, id: i + 1 }))
  const feel = FEELS[feelOf(presetByName(PRESET))]
  const s = initEditor({ key: 'C', mode: 'major-0', progression: { ...progression, slots }, feel }, counter())
  const withBass = reducer(s, { type: 'module/add', module: 'bass' })
  return reducer(withBass, { type: 'module/add', module: 'drums' })
}

const act = (s: EditorState, ...actions: Action[]) => actions.reduce(reducer, s)
const toMeter = (s: EditorState, meter: Meter) => act(s, { type: 'scene/meter', meter })
const draft = (s: EditorState) => s.editor.draft

function expectFit(s: EditorState) {
  const { meter, chords, bass, drums } = draft(s)
  expect(fitsMeter(CHORD_RHYTHMS[chords.rhythm], meter)).toBe(true)
  for (const id of chords.rhythmOverrides) if (id !== null) expect(fitsMeter(CHORD_RHYTHMS[id], meter)).toBe(true)
  expect(fitsMeter(CHANGE_PATTERNS[chords.changes], meter)).toBe(true)
  expect(fitsMeter(RHYTHMS[bass!.rhythm], meter)).toBe(true)
  const own = styleRhythmsFor(bass!.style, meter).map((r) => r.id)
  if (own.length > 0) expect(own).toContain(bass!.options.styleRhythm)
  expect(fitsMeter(DRUM_PATTERNS[drums!.pattern], meter)).toBe(true)
}

describe('scene/meter', () => {
  it('moves the scene to the meter and leaves it alone when it is already there', () => {
    const s = start()
    expect(draft(s).meter).toBe('4/4')
    expect(toMeter(s, '4/4')).toBe(s)
    expect(draft(toMeter(s, '6/8')).meter).toBe('6/8')
  })

  it.each(['3/4', '6/8'] as const)('swaps every id that does not fit %s for one that does', (meter) => {
    const s = act(
      start(),
      { type: 'chords/changes', changes: 'half' },
      { type: 'chords/rhythmAt', index: 1, rhythm: 'strum' },
      { type: 'chords/rhythmAt', index: 2, rhythm: 'sustain' },
      { type: 'bass/style', style: 'funk' },
    )
    const next = toMeter(s, meter)
    expectFit(next)
    expect(draft(next).chords.rhythmOverrides.slice(0, 3)).toEqual([null, null, 'sustain'])
    expect(draft(next).chords.changes).toBe(meter === '3/4' ? 'bar' : 'half')
  })

  it('takes the rhythms of the feel of the preset in the new meter', () => {
    const next = toMeter(start(), '6/8')
    expect(draft(next).chords.rhythm).toBe('pulse68')
    expect(draft(next).bass!.rhythm).toBe('bass68')
    expect(draft(next).drums!.pattern).toBe('sixEight')
  })

  it('keeps what fits: sustain and a held bass stay, the patterns of both meters stay', () => {
    const s = act(start(), { type: 'chords/rhythm', rhythm: 'sustain' }, { type: 'bass/rhythm', rhythm: 'whole' })
    const next = toMeter(s, '6/8')
    expect(draft(next).chords.rhythm).toBe('sustain')
    expect(draft(next).bass!.rhythm).toBe('whole')
    const walking = act(s, { type: 'bass/style', style: 'walking' })
    expect(draft(toMeter(walking, '3/4')).bass!.options.styleRhythm).toBe(draft(walking).bass!.options.styleRhythm)
  })

  it('keeps the chords, the bass seeds and the melody tracks as they are', () => {
    const s = act(start(), { type: 'bass/regenerateBar', bar: 1, seed: 77 }, { type: 'bass/toggleLock', bar: 1 })
    const withTrack = act(s, { type: 'tracks/add', notes: pianoRoll(1).notes, sound: 'lead' })
    const next = toMeter(withTrack, '3/4')
    expect(draft(next).chords.slots).toEqual(draft(withTrack).chords.slots)
    expect(draft(next).bass!.bars).toEqual(draft(withTrack).bass!.bars)
    expect(draft(next).tracks).toEqual(draft(withTrack).tracks)
    expect(draft(next).tracks[0].notes.length).toBeGreaterThan(0)
  })

  it('drops the drum edits of a pattern that gives way to the one of the meter', () => {
    const edited = act(start(), { type: 'drums/toggle', voice: 'kick', step: 3 })
    expect(draft(edited).drums!.edits).not.toBeNull()
    expect(draft(toMeter(edited, '6/8')).drums!.edits).toBeNull()

    const waltz = act(toMeter(start(), '3/4'), { type: 'drums/pattern', pattern: 'waltz' })
    const waltzEdited = act(waltz, { type: 'drums/toggle', voice: 'kick', step: 4 })
    expect(draft(waltzEdited).drums!.edits).not.toBeNull()
    expect(draft(toMeter(waltzEdited, '4/4')).drums!.edits).toBeNull()
    expect(draft(toMeter(waltzEdited, '4/4')).drums!.pattern).not.toBe('waltz')
  })

  it('edits the drums on the grid of the new meter afterwards', () => {
    const next = act(toMeter(start(), '6/8'), { type: 'drums/toggle', voice: 'kick', step: 2 })
    const rows = draft(next).drums!.edits!
    expect(rows.kick).toHaveLength(DRUM_PATTERNS.sixEight.steps)
    expect(rows.kick[2]).not.toBe('.')
    expect(rows.snare).toEqual(patternRows(DRUM_PATTERNS.sixEight, '6/8').snare)
  })

  it('works on a scene without bass and drums', () => {
    const progression = applyPreset(presetByName(PRESET), [])
    const slots = progression.slots.map((x, i) => ({ ...x, id: i + 1 }))
    const bare = initEditor(
      { key: 'C', mode: 'major-0', progression: { ...progression, slots }, feel: FEELS.pop },
      counter(),
    )
    const next = toMeter(bare, '3/4')
    expect(draft(next).bass).toBeNull()
    expect(draft(next).drums).toBeNull()
    expect(fitsMeter(CHORD_RHYTHMS[draft(next).chords.rhythm], '3/4')).toBe(true)
  })

  it('falls back to the default feel when the progression is random', () => {
    const random = act(start(), { type: 'progression/choose', source: 'random', seed: 3, groove: false })
    expectFit(toMeter(random, '6/8'))
  })

  it('is one undo step with its own label', () => {
    expect(describeAction({ type: 'scene/meter', meter: '3/4' }, start())).toEqual({
      kind: 'record',
      label: 'Change time signature',
    })
    const h = historyReducer(initHistory(start()), {
      type: 'act',
      action: { type: 'scene/meter', meter: '6/8' },
      at: 0,
    })
    expect(undoLabel(h)).toBe('Change time signature')
    const back = historyReducer(h, { type: 'undo' })
    expect(draft(back.present).meter).toBe('4/4')
    expect(draft(back.present).chords.rhythm).toBe(draft(start()).chords.rhythm)
  })
})

describe('progression/setQuality', () => {
  const minor = () => {
    const progression = applyPreset(presetByName('Pop axis add9'), [])
    const slots = progression.slots.map((x, i) => ({ ...x, id: i + 1 }))
    return initEditor({ key: 'A', mode: 'major-5', progression: { ...progression, slots }, feel: FEELS.pop }, counter())
  }
  const slotOf = (s: EditorState, i: number) => draft(s).chords.slots[i]

  it('sets the quality, keeps a type it takes and marks the preset modified', () => {
    const s = act(minor(), { type: 'progression/setType', index: 1, chordType: '7' })
    const next = act(s, { type: 'progression/setQuality', index: 1, quality: 'major' })
    expect(slotOf(next, 1)).toMatchObject({ type: '7', quality: 'major' })
    const dim = act(next, { type: 'progression/setQuality', index: 1, quality: 'dim' })
    expect(slotOf(dim, 1)).toMatchObject({ type: '7', quality: 'dim' })
    const sus = act(minor(), { type: 'progression/setType', index: 1, chordType: 'sus4' })
    expect(slotOf(act(sus, { type: 'progression/setQuality', index: 1, quality: 'aug' }), 1)).toMatchObject({
      type: 'triad',
      quality: 'aug',
    })
    expect(draft(next).chords.modified).toBe(true)
  })

  it('puts the chord back on the key with null', () => {
    const s = act(minor(), { type: 'progression/setQuality', index: 1, quality: 'minor' })
    const back = act(s, { type: 'progression/setQuality', index: 1, quality: null })
    expect('quality' in slotOf(back, 1)).toBe(false)
  })

  it('applies to a locked slot, like the other chord edits', () => {
    const s = act(
      minor(),
      { type: 'progression/toggleLock', index: 0 },
      { type: 'progression/setQuality', index: 0, quality: 'major' },
    )
    expect(slotOf(s, 0)).toMatchObject({ locked: true, quality: 'major' })
  })

  it('is one undo step with its own label', () => {
    const treatment = describeAction({ type: 'progression/setQuality', index: 0, quality: 'major' }, minor())
    expect(treatment).toEqual({ kind: 'record', label: 'Change chord quality' })
    const h = historyReducer(initHistory(minor()), {
      type: 'act',
      action: { type: 'progression/setQuality', index: 0, quality: 'major' },
      at: 0,
    })
    expect(undoLabel(h)).toBe('Change chord quality')
  })
})
