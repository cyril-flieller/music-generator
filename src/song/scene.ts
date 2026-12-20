import { trackBus } from '../audio/fx'
import type { MelodyTrack } from '../audio/transport'
import { defaultStyleRhythm } from '../theory/bassRhythms'
import { FEELS, feelIn, feelOf, presetByName, presetChords, type Feel } from '../theory/presets'
import { INITIAL_PRESET } from '../theory/progression'
import { DEFAULT_METER, type Meter } from '../theory/time'
import { timelineOf } from '../theory/timeline'
import { deepEqual } from '../util/deepEqual'
import {
  GENERATOR_VERSION,
  type Editor,
  type IdFn,
  type Scene,
  type SceneBass,
  type SceneDrone,
  type SceneDrums,
  type SceneMelody,
  type Song,
} from './types'

export const uuid: IdFn = () => crypto.randomUUID()

export const DEFAULT_FEEL: Feel = FEELS[feelOf(presetByName(INITIAL_PRESET))]

export const defaultBass = (feel: Feel = DEFAULT_FEEL, meter?: Meter): SceneBass => ({
  style: feel.bassStyle,
  rhythm: feelIn(feel, meter).bassRhythm,
  options: { jazz: false, fill: false, styleRhythm: defaultStyleRhythm(feel.bassStyle, meter) },
  tuningId: 'standard',
  sound: 'finger',
  bars: [],
})

export const defaultDrums = (feel: Feel = DEFAULT_FEEL, meter?: Meter): SceneDrums => ({
  pattern: feelIn(feel, meter).drums,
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

// The Slow tide patch. Corners are Calm, Glass, Swarm and Storm.
export const defaultDrone = (): SceneDrone => ({
  preset: 'Slow tide',
  corners: {
    swLevel: [62, 24, 88, 70],
    swVoices: [20, 14, 88, 60],
    swDetune: [14, 8, 46, 78],
    swShape: [12, 22, 72, 92],
    hLevel: [54, 86, 30, 48],
    hTilt: [26, 78, 44, 62],
    hStretch: [0, 34, 6, 72],
    gLevel: [18, 52, 34, 92],
    gSize: [88, 54, 70, 16],
    gDensity: [30, 46, 58, 94],
    gScatter: [4, 50, 16, 82],
    aLevel: [30, 14, 22, 66],
    aColor: [24, 82, 48, 66],
    aFlutter: [16, 8, 36, 84],
    cutoff: [42, 84, 58, 70],
    res: [12, 34, 26, 64],
    drive: [6, 4, 38, 82],
    width: [44, 74, 88, 62],
  },
  offsets: {},
  puck: [0.36, 0.42],
  path: { mode: 'orbit', bars: 8, size: 46, drawn: null },
  partials: [96, 62, 80, 34, 58, 22, 44, 30, 16, 26, 8, 20, 12, 5, 10, 6],
  layers: { swarm: true, harmonics: true, grain: true, air: true, filter: true },
  locks: { swarm: false, harmonics: false, grain: false, air: false, filter: false, notes: false, motion: false },
  notes: { follow: 'shared', voices: [true, true, true, true], octave: 0, glide: 1, fadeIn: 4, fadeOut: 8 },
  filter: 'lowpass',
  grain: { source: 'harmonics', track: null },
  mods: {
    waves: [
      { shape: 'sine', sync: true, bars: 4, seconds: 8, skew: 50 },
      { shape: 'triangle', sync: false, bars: 2, seconds: 9, skew: 78 },
    ],
    drift: { sync: false, bars: 8, seconds: 20, smooth: 80 },
    follow: { source: 'kick', rise: 10, fall: 600 },
  },
  routes: [{}, {}, {}, {}],
})

export function defaultScene(newId: IdFn = uuid): Scene {
  return {
    id: newId(),
    gen: GENERATOR_VERSION,
    meter: DEFAULT_METER,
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
    drone: null,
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
  return timelineOf(scene.chords.slots.length, scene.chords.changes, scene.meter).total
}

export const maxTrackId = (scenes: Iterable<Scene>): number =>
  Math.max(0, ...[...scenes].flatMap((s) => s.tracks.map((t) => t.id)))

// Deep copy with a new scene id and new track ids taken from song.nextTrackId. The mix channels of the
// original tracks are copied onto the new track buses. The copy is not added to song.scenes.
export function cloneScene(scene: Scene, song: Song, newId: IdFn = uuid): { scene: Scene; song: Song } {
  let nextTrackId = song.nextTrackId
  const channels = { ...song.mix.channels }
  const ids = new Map<number, number>()
  const tracks = scene.tracks.map((track): MelodyTrack => {
    const id = nextTrackId++
    ids.set(track.id, id)
    const channel = song.mix.channels[trackBus(track.id)]
    if (channel) channels[trackBus(id)] = structuredClone(channel)
    return { ...structuredClone(track), id }
  })
  const copy: Scene = { ...structuredClone(scene), id: newId(), tracks }
  if (copy.drone?.grain.track != null) {
    const track = ids.get(copy.drone.grain.track) ?? null
    copy.drone.grain = track === null ? { source: 'harmonics', track } : { ...copy.drone.grain, track }
  }
  return { scene: copy, song: { ...song, nextTrackId, mix: { ...song.mix, channels } } }
}
