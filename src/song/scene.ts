import { trackBus } from '../audio/fx'
import type { MelodyTrack } from '../audio/transport'
import { defaultStyleRhythm } from '../theory/bassRhythms'
import { FEELS, feelOf, presetByName, presetChords, type Feel } from '../theory/presets'
import { INITIAL_PRESET } from '../theory/progression'
import { timelineOf } from '../theory/timeline'
import { deepEqual } from '../util/deepEqual'
import {
  GENERATOR_VERSION,
  type Editor,
  type IdFn,
  type Scene,
  type SceneBass,
  type SceneDrums,
  type SceneMelody,
  type Song,
} from './types'

export const uuid: IdFn = () => crypto.randomUUID()

const DEFAULT_FEEL: Feel = FEELS[feelOf(presetByName(INITIAL_PRESET))]

export const defaultBass = (feel: Feel = DEFAULT_FEEL): SceneBass => ({
  style: feel.bassStyle,
  rhythm: feel.bassRhythm,
  options: { jazz: false, fill: false, styleRhythm: defaultStyleRhythm(feel.bassStyle) },
  tuningId: 'standard',
  sound: 'finger',
  bars: [],
})

export const defaultDrums = (feel: Feel = DEFAULT_FEEL): SceneDrums => ({
  pattern: feel.drums,
  kit: 'acoustic',
  edits: null,
})

export const defaultMelody = (): SceneMelody => ({
  sound: 'lead',
  rate: 'eighths',
  penta: false,
  follow: 'key',
  neckMode: 'scale',
  position: 0,
  stringSets: [2],
  triadView: 'current',
  arp: 'line',
  context: true,
})

export function defaultScene(newId: IdFn = uuid): Scene {
  return {
    id: newId(),
    gen: GENERATOR_VERSION,
    chords: {
      key: 'C',
      mode: 'major-0',
      source: INITIAL_PRESET,
      modified: false,
      slots: presetChords(presetByName(INITIAL_PRESET)).map((c) => ({ ...c, locked: false })),
      rhythm: DEFAULT_FEEL.comp,
      rhythmOverrides: [],
      phrase: 'same',
      changes: 'bar',
      sound: 'keys',
      tuningId: 'standard',
      pianoChoices: {},
      shapeChoices: {},
    },
    bass: null,
    drums: null,
    melody: null,
    tracks: [],
  }
}

// A draft that was never saved is dirty as soon as it differs from a fresh default scene.
export function isDirty(editor: Editor, song: Song): boolean {
  if (editor.partId === null)
    return !deepEqual(
      editor.draft,
      defaultScene(() => editor.draft.id),
    )
  const part = song.parts.find((p) => p.id === editor.partId)
  const scene = part ? song.scenes[part.sceneId] : undefined
  return !scene || !deepEqual(editor.draft, scene)
}

export function sceneBeats(scene: Scene): number {
  return timelineOf(scene.chords.slots.length, scene.chords.changes).total
}

export const maxTrackId = (scenes: Iterable<Scene>): number =>
  Math.max(0, ...[...scenes].flatMap((s) => s.tracks.map((t) => t.id)))

// Deep copy with a new scene id and new track ids taken from song.nextTrackId. The mix channels of the
// original tracks are copied onto the new track buses. The copy is not added to song.scenes.
export function cloneScene(scene: Scene, song: Song, newId: IdFn = uuid): { scene: Scene; song: Song } {
  let nextTrackId = song.nextTrackId
  const channels = { ...song.mix.channels }
  const tracks = scene.tracks.map((track): MelodyTrack => {
    const id = nextTrackId++
    const channel = song.mix.channels[trackBus(track.id)]
    if (channel) channels[trackBus(id)] = structuredClone(channel)
    return { ...structuredClone(track), id }
  })
  const copy: Scene = { ...structuredClone(scene), id: newId(), tracks }
  return { scene: copy, song: { ...song, nextTrackId, mix: { ...song.mix, channels } } }
}
