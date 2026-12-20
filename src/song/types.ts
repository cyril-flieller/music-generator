import type { Mix } from '../audio/fx'
import type { MelodyTrack } from '../audio/transport'
import type { BassOptions, BassStyle } from '../theory/bassTypes'
import type { DrumVoice, Hit } from '../theory/drums'
import type { Follow, NeckMode, TriadView } from '../theory/improvNeck'
import type { SceneDrone } from '../theory/droneTypes'
import type { Slot } from '../theory/presets'
import type { BassBar } from '../theory/progression'
import type { Meter } from '../theory/time'

export const SONG_FORMAT = 'music-generator-song'
export const SONG_VERSION = 5
export const GENERATOR_VERSION = 1

export const MIN_BPM = 50
export const MAX_BPM = 180
export const MIN_REPEAT = 1
export const MAX_REPEAT = 64

export const MAX_PARTS = 64
export const MAX_SLOTS = 16
export const MAX_TRACKS = 16
export const MAX_NOTES = 4096
export const MAX_NAME = 80
export const MAX_FILE_CHARS = 5_000_000

export type SceneId = string
export type PartId = string

// Same shape as the private Choices type of useVoicings, keyed by chord index.
export type VoicingChoices = Record<number, { key: string; index: number }>

export interface SceneChords {
  key: string
  mode: string
  source: string
  modified: boolean
  slots: Slot[]
  rhythm: string
  rhythmOverrides: (string | null)[]
  phrase: string
  changes: string
  sound: string
  tuningId: string
  pianoChoices: VoicingChoices
  shapeChoices: VoicingChoices
}

export interface SceneBass {
  style: BassStyle
  rhythm: string
  options: Omit<BassOptions, 'tuning' | 'meter'>
  tuningId: string
  sound: string
  bars: BassBar[]
}

export interface SceneDrums {
  pattern: string
  kit: string
  edits: Record<DrumVoice, Hit[]> | null
}

export interface SceneMelody {
  sound: string
  rate: string
  penta: boolean
  follow: Follow
  neckMode: NeckMode
  position: number
  stringSets: number[]
  triadView: TriadView
  arp: string
  context: boolean
}

export type { SceneDrone }

export const MODULES = ['bass', 'drums', 'melody', 'drone'] as const
export type ModuleId = (typeof MODULES)[number]

export interface Scene {
  id: SceneId
  gen: number
  meter: Meter
  chords: SceneChords
  bass: SceneBass | null
  drums: SceneDrums | null
  melody: SceneMelody | null
  drone: SceneDrone | null
  tracks: MelodyTrack[]
}

export interface Part {
  id: PartId
  name: string
  sceneId: SceneId
  repeat: number
  bpm?: number
}

export interface Song {
  format: typeof SONG_FORMAT
  version: typeof SONG_VERSION
  id: string
  name: string
  bpm: number
  mix: Mix
  nextTrackId: number
  scenes: Record<SceneId, Scene>
  parts: Part[]
}

export interface Editor {
  draft: Scene
  partId: PartId | null
}

export type IdFn = () => string
