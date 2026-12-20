import { DRUM_PATTERNS, nextHit, patternRows } from '../theory/drums'
import { RHYTHMS, defaultStyleRhythm, styleRhythmsFor } from '../theory/bassRhythms'
import { CHANGE_PATTERNS, CHORD_RHYTHMS } from '../theory/comping'
import { FEELS, diatonic, feelIn, feelOf, plainSlot, presetByName, settled, type Slot } from '../theory/presets'
import {
  RANDOM,
  anotherPreset,
  applyPreset,
  padBars,
  randomKey,
  randomKeyAndMode,
  randomProgression,
  randomStart,
  rerolled,
  reseed,
  swapSlots,
  type KeyedSlot,
  type Progression,
} from '../theory/progression'
import { pick, seededRng } from '../theory/random'
import { trackBus } from '../audio/fx'
import { CHORD_SOUNDS } from '../audio/instruments'
import type { Feel } from '../theory/presets'
import { chordsOf, sceneBassLine, sceneChords, sceneScale } from './derive'
import type { Action, PartIds } from './actions'
import { defaultTrackName } from './names'
import { deepEqual } from '../util/deepEqual'
import { varyDrone } from '../theory/drone/vary'
import { applyPreset as applyDronePreset } from './dronePresets'
import {
  DEFAULT_FEEL,
  defaultBass,
  defaultDrone,
  defaultDrums,
  defaultMelody,
  defaultScene,
  maxTrackId,
  uuid,
} from './scene'
import {
  clampBpm,
  cleanName,
  duplicatePart,
  movePart,
  newSong,
  removePart,
  renamePart,
  saveAsPart,
  setPartBpm,
  setRepeat,
  updatePart,
} from './song'
import { remapTracks } from './transposeTracks'
import { cyclePianoChoices, cycleShapeChoices } from './voicing'
import type { Editor, IdFn, ModuleId, PartId, Scene, SceneBass, SceneChords, Song } from './types'
import { parseNote } from '../theory/notes'
import { getMode, scaleNotes } from '../theory/scales'
import { fitsMeter, type Meter } from '../theory/time'

// The draft is a Scene, which stores its slots without ids. slotIds runs parallel to draft.chords.slots
// and gives each chord a stable React key through reorders. length is the number of chords, the one the
// generator aims for.
export interface EditorState {
  song: Song
  editor: Editor
  slotIds: number[]
  nextSlotId: number
  length: number
}

export function editorFromScene(song: Song, scene: Scene, partId: PartId | null = null): EditorState {
  return {
    song,
    editor: { draft: scene, partId },
    slotIds: scene.chords.slots.map((_, i) => i + 1),
    nextSlotId: scene.chords.slots.length + 1,
    length: scene.chords.slots.length,
  }
}

type Start = ReturnType<typeof randomStart>

export function initEditor(start: Start = randomStart(), newId: IdFn = uuid): EditorState {
  const feel: Feel = start.feel
  const base = defaultScene(newId)
  const { progression } = start
  const draft: Scene = {
    ...base,
    chords: {
      ...base.chords,
      key: start.key,
      mode: start.mode,
      source: progression.source,
      modified: progression.modified,
      slots: progression.slots.map(plainSlot),
      rhythm: feel.comp,
    },
  }
  const ids = progression.slots.map((s) => s.id)
  return {
    song: newSong(newId),
    editor: { draft, partId: null },
    slotIds: ids,
    nextSlotId: Math.max(0, ...ids) + 1,
    length: ids.length,
  }
}

const mapDraft = (s: EditorState, change: (draft: Scene) => Scene): EditorState => {
  const draft = change(s.editor.draft)
  return draft === s.editor.draft ? s : { ...s, editor: { ...s.editor, draft } }
}

type Section = 'chords' | 'bass' | 'drums' | 'melody' | 'drone'

const mapSection = <K extends Section>(
  s: EditorState,
  key: K,
  change: (section: NonNullable<Scene[K]>) => NonNullable<Scene[K]>,
) =>
  mapDraft(s, (d) => {
    const current = d[key] as NonNullable<Scene[K]> | null
    if (!current) return d
    const next = change(current)
    return next === current ? d : { ...d, [key]: next }
  })

const keyedProgression = (s: EditorState): Progression => {
  const { source, modified, slots } = s.editor.draft.chords
  return { source, modified, slots: slots.map((slot, i) => ({ ...slot, id: s.slotIds[i] })) }
}

// Slot ids follow the position, like the progression helpers do: a slot takes over the id of the one it replaces.
function setProgression(s: EditorState, p: Progression, patch: Partial<SceneChords> = {}): EditorState {
  const known = s.slotIds.length
  const slotIds = p.slots.map((_, i) => s.slotIds[i] ?? s.nextSlotId + i - known)
  const next = mapSection(s, 'chords', (c) => ({
    ...c,
    ...patch,
    source: p.source,
    modified: p.modified,
    slots: p.slots.map(plainSlot),
  }))
  return { ...next, slotIds, nextSlotId: s.nextSlotId + Math.max(0, p.slots.length - known), length: p.slots.length }
}

function applyGroove(s: EditorState, source: string, groove: boolean): EditorState {
  if (!groove || source === RANDOM) return s
  return mapDraft(s, (d) => {
    const feel = feelIn(FEELS[feelOf(presetByName(source))], d.meter)
    return {
      ...d,
      chords: { ...d.chords, rhythm: feel.comp },
      bass: d.bass && styled(d.bass, feel.bassStyle, d.meter, feel.bassRhythm),
      drums: d.drums && { ...d.drums, pattern: feel.drums, edits: null },
    }
  })
}

// A module added next to a preset starts with the feel of that preset, a random progression has none.
function addModule(s: EditorState, module: ModuleId): EditorState {
  const { source } = s.editor.draft.chords
  const feel = source === RANDOM ? undefined : FEELS[feelOf(presetByName(source))]
  return mapDraft(s, (d) => {
    if (d[module]) return d
    switch (module) {
      case 'bass':
        return { ...d, bass: defaultBass(feel, d.meter) }
      case 'drums':
        return { ...d, drums: defaultDrums(feel, d.meter) }
      case 'melody':
        return { ...d, melody: defaultMelody() }
      case 'drone':
        return { ...d, drone: defaultDrone() }
    }
  })
}

const removeModule = (s: EditorState, module: ModuleId): EditorState =>
  mapDraft(s, (d) => (d[module] ? { ...d, [module]: null } : d))

const styled = (bass: SceneBass, style: SceneBass['style'], meter: Meter, rhythm: string = bass.rhythm): SceneBass => ({
  ...bass,
  style,
  rhythm,
  options: { ...bass.options, styleRhythm: defaultStyleRhythm(style, meter) },
})

// The ids that fit the new meter stay and the others take the rhythms of the meter. The feel of the preset decides
// which ones: its own when they fit, else those of the meter. Melody tracks and the bass seeds are untouched.
function inMeter(d: Scene, meter: Meter): Scene {
  if (d.meter === meter) return d
  const { source } = d.chords
  const feel = feelIn(source === RANDOM ? DEFAULT_FEEL : FEELS[feelOf(presetByName(source))], meter)
  const fits = (table: Record<string, { meters?: readonly Meter[] }>, id: string) =>
    id in table && fitsMeter(table[id], meter)
  const { chords, bass, drums } = d
  const own = styleRhythmsFor(bass?.style ?? 'pedal', meter).map((r) => r.id)
  const pattern = drums && (fits(DRUM_PATTERNS, drums.pattern) ? drums.pattern : feel.drums)
  return {
    ...d,
    meter,
    chords: {
      ...chords,
      rhythm: fits(CHORD_RHYTHMS, chords.rhythm) ? chords.rhythm : feel.comp,
      rhythmOverrides: chords.rhythmOverrides.map((id) => (id !== null && fits(CHORD_RHYTHMS, id) ? id : null)),
      changes: fits(CHANGE_PATTERNS, chords.changes) ? chords.changes : 'bar',
    },
    bass: bass && {
      ...bass,
      rhythm: fits(RHYTHMS, bass.rhythm) ? bass.rhythm : feel.bassRhythm,
      options: {
        ...bass.options,
        styleRhythm:
          own.length === 0 || own.includes(bass.options.styleRhythm ?? '') ? bass.options.styleRhythm : own[0],
      },
    },
    drums: drums && {
      ...drums,
      pattern: pattern!,
      edits:
        pattern === drums.pattern && drums.edits?.kick.length === DRUM_PATTERNS[pattern].steps ? drums.edits : null,
    },
  }
}

// The dice rerolls everything: key, mode, chords and the chord sound. A length change only redraws the chords.
// The tracks hold absolute notes, so they move with the key and the mode of the chords.
function followKey(before: EditorState, after: EditorState): EditorState {
  const from = before.editor.draft.chords
  const to = after.editor.draft.chords
  if (from.key === to.key && from.mode === to.mode) return after
  const tracks = remapTracks(after.editor.draft.tracks, from, to)
  return tracks === after.editor.draft.tracks ? after : mapDraft(after, (d) => ({ ...d, tracks }))
}

const mapTonality = (s: EditorState, change: (c: SceneChords) => SceneChords) =>
  followKey(s, mapSection(s, 'chords', change))

function regenerate(s: EditorState, length: number, dice: boolean, seed: number, groove: boolean): EditorState {
  const rng = seededRng(seed)
  const c = s.editor.draft.chords
  const target = dice ? randomKeyAndMode(rng) : { key: c.key, mode: c.mode }
  const scale = dice ? scaleNotes(parseNote(target.key), getMode(target.mode)) : sceneScale(c)
  const previous = keyedProgression(s)
  const next =
    c.source === RANDOM
      ? randomProgression(previous.slots, length, scale, rng)
      : anotherPreset(target.mode, length, scale, previous, rng)
  const sound = dice ? pick(Object.keys(CHORD_SOUNDS), rng) : c.sound
  const moved = setProgression({ ...s, length }, next, { ...target, sound })
  return applyGroove(moved, next.source, groove)
}

function choose(s: EditorState, source: string, seed: number, groove: boolean): EditorState {
  const { source: current, modified } = s.editor.draft.chords
  if (source !== RANDOM && source === current && !modified) return s
  const previous = keyedProgression(s)
  const next =
    source === RANDOM
      ? randomProgression(previous.slots, s.length, sceneScale(s.editor.draft.chords), seededRng(seed))
      : applyPreset(presetByName(source), previous.slots)
  return applyGroove(setProgression(s, next), next.source, groove)
}

function editSlots(s: EditorState, change: (slots: KeyedSlot[], random: boolean) => KeyedSlot[]): EditorState {
  const p = keyedProgression(s)
  return setProgression(s, { ...p, modified: p.source !== RANDOM, slots: change(p.slots, p.source === RANDOM) })
}

const editSlot = (s: EditorState, i: number, change: (slot: KeyedSlot, random: boolean) => KeyedSlot) =>
  editSlots(s, (slots, random) => slots.map((slot, j) => (j === i ? change(slot, random) : slot)))

// A level of 1 is the one of a slot without a dynamic, so it is not stored.
function withDynamic({ dynamic: _dynamic, ...slot }: Slot, level: number | null): Slot {
  const dynamic = level === null ? 1 : Math.round(Math.min(1, Math.max(0, level)) * 100) / 100
  return dynamic < 1 ? { ...slot, dynamic } : slot
}

function withTie({ tie: _tie, ...slot }: Slot, tie: boolean): Slot {
  return tie ? { ...slot, tie } : slot
}

function swap(s: EditorState, from: number, to: number): EditorState {
  const { slots, rhythmOverrides, source } = s.editor.draft.chords
  if (from === to || from < 0 || to < 0 || from >= slots.length || to >= slots.length) return s
  const overrides = [...rhythmOverrides]
  ;[overrides[from], overrides[to]] = [overrides[to] ?? null, overrides[from] ?? null]
  const moved = mapSection(s, 'chords', (c) => ({
    ...c,
    modified: source !== RANDOM,
    slots: swapSlots(
      c.slots.map((slot, i) => ({ ...slot, id: s.slotIds[i] })),
      from,
      to,
    ).map(plainSlot),
    rhythmOverrides: overrides,
  }))
  const slotIds = [...s.slotIds]
  ;[slotIds[from], slotIds[to]] = [slotIds[to], slotIds[from]]
  return { ...moved, slotIds }
}

function reseedBars(s: EditorState, seed: number, which: (i: number) => boolean): EditorState {
  const { chords: c, bass } = s.editor.draft
  const scale = sceneScale(c)
  const chords = chordsOf(c.slots, scale)
  if (!bass) return s
  const barOf = (seeds: number[], bar: number) =>
    JSON.stringify(sceneBassLine(chords, scale, bass, (i) => seeds[i] ?? i + 1, s.editor.draft.meter)[bar])
  return mapSection(s, 'bass', (b) => ({
    ...b,
    bars: reseed(b.bars, chords.length, (i) => which(i), barOf, seededRng(seed)),
  }))
}

const idFn = (ids: PartIds): IdFn => {
  const queue = [ids.scene, ids.part]
  return () => queue.shift() ?? uuid()
}

const sceneOf = (song: Song, partId: PartId): Scene | undefined => {
  const part = song.parts.find((p) => p.id === partId)
  return part && song.scenes[part.sceneId]
}

const withSong = (s: EditorState, song: Song): EditorState => (song === s.song ? s : { ...s, song })

const linkedPart = (s: EditorState) => s.song.parts.find((p) => p.id === s.editor.partId)

// The saved copy becomes the draft, so the editor is clean the moment it is linked. The slot ids stay.
function linkTo(s: EditorState, song: Song, partId: PartId): EditorState {
  const scene = sceneOf(song, partId)
  return scene ? { ...s, song, editor: { draft: scene, partId } } : { ...s, song }
}

function saveDraftAsPart(s: EditorState, name: string, after: PartId | null | undefined, ids: PartIds): EditorState {
  const saved = saveAsPart(s.song, s.editor.draft, name, after, idFn(ids))
  return linkTo(s, saved.song, saved.part.id)
}

function updateLinked(s: EditorState): EditorState {
  const part = linkedPart(s)
  return part ? linkTo(s, updatePart(s.song, part.id, s.editor.draft), part.id) : s
}

const revertLinked = (s: EditorState): EditorState => (s.editor.partId === null ? s : loadPart(s, s.editor.partId))

function loadPart(s: EditorState, partId: PartId): EditorState {
  const scene = sceneOf(s.song, partId)
  return scene ? editorFromScene(s.song, scene, partId) : s
}

// Removing the linked part leaves the draft in place, unlinked, with the mix of its own tracks.
function removeFromSong(s: EditorState, partId: PartId): EditorState {
  const removed = removePart(s.song, partId)
  if (removed === s.song) return s
  if (s.editor.partId !== partId) return { ...s, song: removed }
  const channels = { ...removed.mix.channels }
  for (const { id } of s.editor.draft.tracks) {
    const channel = s.song.mix.channels[trackBus(id)]
    if (channel) channels[trackBus(id)] = channel
  }
  return { ...s, song: { ...removed, mix: { ...removed.mix, channels } }, editor: { ...s.editor, partId: null } }
}

function addBlankPart(s: EditorState, name: string, after: PartId | null | undefined, ids: PartIds): EditorState {
  const blank = defaultScene(() => ids.scene)
  return { ...s, song: saveAsPart(s.song, blank, name, after, idFn(ids)).song }
}

function duplicateInSong(s: EditorState, partId: PartId, ids: PartIds): EditorState {
  const copy = duplicatePart(s.song, partId, idFn(ids))
  return copy ? { ...s, song: copy.song } : s
}

export function reducer(s: EditorState, a: Action): EditorState {
  switch (a.type) {
    case 'progression/key':
      return mapTonality(s, (c) => ({ ...c, key: a.key }))
    case 'progression/mode':
      return mapTonality(s, (c) => ({ ...c, mode: a.mode }))
    case 'progression/regenerate':
      return followKey(s, regenerate(s, s.length, true, a.seed, a.groove))
    case 'progression/newKey':
      return mapTonality(s, (c) => ({ ...c, key: randomKey(c.mode, seededRng(a.seed), c.key) }))
    case 'progression/length':
      return regenerate(s, a.length, false, a.seed, a.groove)
    case 'progression/choose':
      return choose(s, a.source, a.seed, a.groove)
    case 'progression/reroll': {
      const scale = sceneScale(s.editor.draft.chords)
      const rng = seededRng(a.seed)
      return editSlot(s, a.index, (slot, random) => rerolled(slot, random, scale, rng))
    }
    case 'progression/vary': {
      const scale = sceneScale(s.editor.draft.chords)
      const rng = seededRng(a.seed)
      return editSlots(s, (slots, random) => slots.map((slot) => rerolled(slot, random, scale, rng)))
    }
    case 'progression/toggleLock':
      return mapSection(s, 'chords', (c) => ({
        ...c,
        slots: c.slots.map((slot, j) => (j === a.index ? { ...slot, locked: !slot.locked } : slot)),
      }))
    case 'progression/swap':
      return swap(s, a.from, a.to)
    case 'progression/setType':
      return editSlot(s, a.index, (slot) => settled({ ...slot, type: a.chordType }))
    case 'progression/setDegree':
      return editSlot(s, a.index, (slot) => ({ ...(slot.locked ? slot : diatonic(slot)), degree: a.degree }))

    case 'progression/setQuality':
      return editSlot(s, a.index, ({ quality: _quality, ...slot }) =>
        settled({ ...slot, ...(a.quality ? { quality: a.quality } : {}) }),
      )
    case 'progression/setAlter':
      return editSlot(s, a.index, ({ alter: _alter, ...slot }) =>
        settled({ ...slot, ...(a.alter ? { alter: a.alter } : {}) }),
      )
    case 'progression/setSeventh':
      return editSlot(s, a.index, ({ seventh: _seventh, ...slot }) =>
        settled({ ...slot, ...(a.seventh ? { seventh: a.seventh } : {}) }),
      )
    case 'scene/meter':
      return mapDraft(s, (d) => inMeter(d, a.meter))

    case 'chords/sound':
      return mapSection(s, 'chords', (c) => ({ ...c, sound: a.sound }))
    case 'chords/rhythm':
      return mapSection(s, 'chords', (c) => ({ ...c, rhythm: a.rhythm }))
    case 'chords/rhythmAt':
      return mapSection(s, 'chords', (c) => {
        const rhythmOverrides = [...c.rhythmOverrides]
        rhythmOverrides[a.index] = a.rhythm
        return { ...c, rhythmOverrides }
      })
    case 'chords/dynamicAt':
      return mapSection(s, 'chords', (c) => ({
        ...c,
        slots: c.slots.map((slot, j) => (j === a.index ? withDynamic(slot, a.dynamic) : slot)),
      }))
    case 'chords/tieAt':
      return mapSection(s, 'chords', (c) => ({
        ...c,
        slots: c.slots.map((slot, j) => (j === a.index ? withTie(slot, a.tie) : slot)),
      }))
    case 'chords/changes':
      return mapSection(s, 'chords', (c) => ({ ...c, changes: a.changes }))
    case 'chords/phrase':
      return mapSection(s, 'chords', (c) => ({ ...c, phrase: a.phrase }))
    case 'chords/tuning':
      return mapSection(s, 'chords', (c) => ({ ...c, tuningId: a.tuningId }))
    case 'chords/cyclePiano': {
      const c = s.editor.draft.chords
      const next = cyclePianoChoices(sceneChords(c), c.pianoChoices, a.index, a.dir)
      return next ? mapSection(s, 'chords', (x) => ({ ...x, pianoChoices: next })) : s
    }
    case 'chords/cycleShape': {
      const c = s.editor.draft.chords
      const next = cycleShapeChoices(sceneChords(c), c.tuningId, c.shapeChoices, a.index, a.dir)
      return next ? mapSection(s, 'chords', (x) => ({ ...x, shapeChoices: next })) : s
    }

    case 'bass/style':
      return mapSection(s, 'bass', (b) => styled(b, a.style, s.editor.draft.meter))
    case 'bass/rhythm':
      return mapSection(s, 'bass', (b) => ({ ...b, rhythm: a.rhythm }))
    case 'bass/options': {
      const { tuning: _tuning, ...options } = a.options
      return mapSection(s, 'bass', (b) => ({ ...b, options }))
    }
    case 'bass/tuning':
      return mapSection(s, 'bass', (b) => ({ ...b, tuningId: a.tuningId }))
    case 'bass/sound':
      return mapSection(s, 'bass', (b) => ({ ...b, sound: a.sound }))
    case 'bass/regenerate':
      return reseedBars(s, a.seed, () => true)
    case 'bass/regenerateBar':
      return reseedBars(s, a.seed, (i) => i === a.bar)
    case 'bass/toggleLock': {
      const length = s.editor.draft.chords.slots.length
      return mapSection(s, 'bass', (b) => ({
        ...b,
        bars: padBars(b.bars, length).map((x, i) => (i === a.bar ? { ...x, locked: !x.locked } : x)),
      }))
    }

    case 'drums/pattern':
      return mapSection(s, 'drums', (d) => ({ ...d, pattern: a.pattern, edits: null }))
    case 'drums/kit':
      return mapSection(s, 'drums', (d) => ({ ...d, kit: a.kit }))
    case 'drums/toggle':
      return mapSection(s, 'drums', (d) => {
        const rows = d.edits ?? patternRows(DRUM_PATTERNS[d.pattern], s.editor.draft.meter)
        return {
          ...d,
          edits: { ...rows, [a.voice]: rows[a.voice].map((h, k) => (k === a.step ? nextHit(h) : h)) },
        }
      })
    case 'drums/reset':
      return mapSection(s, 'drums', (d) => (d.edits === null ? d : { ...d, edits: null }))

    case 'melody/options':
      return mapSection(s, 'melody', (m) => {
        const next = { ...m, ...a.patch }
        return deepEqual(next, m) ? m : next
      })

    case 'drone/patch':
      return mapSection(s, 'drone', (d) => {
        const next = { ...d, ...a.patch }
        return deepEqual(next, d) ? d : next
      })
    case 'drone/vary':
      return mapSection(s, 'drone', (d) => varyDrone(d, a.seed))
    case 'drone/preset':
      return mapSection(s, 'drone', (d) => applyDronePreset(d, a.name))
    case 'drone/offset':
      return mapSection(s, 'drone', (d) => {
        const value = Math.round(Math.min(100, Math.max(-100, a.offset)))
        if ((d.offsets[a.param] ?? 0) === value) return d
        const offsets = { ...d.offsets }
        if (value === 0) delete offsets[a.param]
        else offsets[a.param] = value
        return { ...d, offsets }
      })

    case 'module/add':
      return addModule(s, a.module)
    case 'module/remove':
      return removeModule(s, a.module)

    case 'tracks/add': {
      const id = s.song.nextTrackId
      const track = {
        kind: 'pianoRoll' as const,
        id,
        name: defaultTrackName(id),
        notes: a.notes,
        sound: a.sound,
        on: true,
        transpose: 0,
      }
      const added = mapDraft(s, (d) => ({ ...d, tracks: [...d.tracks, track] }))
      return { ...added, song: { ...added.song, nextTrackId: id + 1 } }
    }
    case 'tracks/update':
      return mapDraft(s, (d) => ({ ...d, tracks: d.tracks.map((t) => (t.id === a.track.id ? a.track : t)) }))
    case 'tracks/remove':
      return mapDraft(s, (d) => ({
        ...d,
        tracks: d.tracks.filter((t) => t.id !== a.id),
        drone: d.drone?.grain.track === a.id ? { ...d.drone, grain: { source: 'harmonics', track: null } } : d.drone,
      }))

    case 'song/bpm':
      return { ...s, song: { ...s.song, bpm: clampBpm(a.bpm) } }
    case 'song/name': {
      const name = cleanName(a.name, s.song.name)
      return name === s.song.name ? s : { ...s, song: { ...s.song, name } }
    }
    case 'song/mix':
      return deepEqual(s.song.mix, a.mix) ? s : { ...s, song: { ...s.song, mix: a.mix } }
    case 'workspace/load': {
      const draft = a.draft ?? s.editor.draft
      const song = { ...a.song, nextTrackId: Math.max(a.song.nextTrackId, maxTrackId([draft]) + 1) }
      const partId = a.partId !== null && song.parts.some((p) => p.id === a.partId) ? a.partId : null
      return editorFromScene(song, draft, partId)
    }
    case 'part/saveAsPart':
      return saveDraftAsPart(s, a.name, a.afterPartId, a.ids)
    case 'part/saveAsNew': {
      const source = linkedPart(s)
      const name = a.name ?? (source ? `${source.name} copy` : '')
      return saveDraftAsPart(s, name, source?.id, a.ids)
    }
    case 'part/new':
      return addBlankPart(s, a.name, a.afterPartId, a.ids)
    case 'part/update':
      return updateLinked(s)
    case 'part/revert':
      return revertLinked(s)
    case 'part/load':
      return loadPart(s, a.partId)
    case 'part/duplicate':
      return duplicateInSong(s, a.partId, a.ids)
    case 'part/remove':
      return removeFromSong(s, a.partId)
    case 'part/move':
      return withSong(s, movePart(s.song, a.partId, a.toIndex))
    case 'part/rename':
      return withSong(s, renamePart(s.song, a.partId, a.name))
    case 'part/repeat':
      return withSong(s, setRepeat(s.song, a.partId, a.repeat))
    case 'part/bpm':
      return withSong(s, setPartBpm(s.song, a.partId, a.bpm))
    case 'scene/load': {
      const song = { ...s.song, nextTrackId: Math.max(s.song.nextTrackId, maxTrackId([a.scene]) + 1) }
      return editorFromScene(song, a.scene, a.partId ?? null)
    }
  }
}
