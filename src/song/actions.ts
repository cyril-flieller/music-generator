import type { Mix } from '../audio/fx'
import type { MelodyTrack } from '../audio/transport'
import type { BassOptions, BassStyle } from '../theory/bassTypes'
import type { Alter, ChordType, Quality, Seventh } from '../theory/chords'
import type { DrumVoice } from '../theory/drums'
import type { DroneParam } from '../theory/droneTypes'
import type { MelodyNote } from '../theory/melody'
import type { Meter } from '../theory/time'
import { uuid } from './scene'
import type { ModuleId, PartId, Scene, SceneDrone, SceneMelody, Song } from './types'

// Random actions carry a seed so the reducer stays pure and replays the same way every time.
export const randomSeed = () => Math.floor(Math.random() * 2 ** 31)

// With groove set, a progression that lands on a preset carries the feel of that preset over to
// the bass, the drums and the chord rhythm.
interface Seeded {
  seed: number
  groove: boolean
}

export type ProgressionAction =
  | { type: 'progression/key'; key: string }
  | { type: 'progression/mode'; mode: string }
  | ({ type: 'progression/regenerate' } & Seeded)
  | { type: 'progression/newKey'; seed: number }
  | ({ type: 'progression/length'; length: number } & Seeded)
  | ({ type: 'progression/choose'; source: string } & Seeded)
  | { type: 'progression/reroll'; index: number; seed: number }
  | { type: 'progression/vary'; seed: number }
  | { type: 'progression/toggleLock'; index: number }
  | { type: 'progression/swap'; from: number; to: number }
  | { type: 'progression/setType'; index: number; chordType: ChordType }
  | { type: 'progression/setDegree'; index: number; degree: number }
  | { type: 'progression/setQuality'; index: number; quality: Quality | null }
  | { type: 'progression/setAlter'; index: number; alter: Alter | null }
  | { type: 'progression/setSeventh'; index: number; seventh: Seventh | null }

export type ChordsAction =
  | { type: 'chords/sound'; sound: string }
  | { type: 'chords/rhythm'; rhythm: string }
  | { type: 'chords/rhythmAt'; index: number; rhythm: string | null }
  | { type: 'chords/dynamicAt'; index: number; dynamic: number | null }
  | { type: 'chords/tieAt'; index: number; tie: boolean }
  | { type: 'chords/changes'; changes: string }
  | { type: 'chords/phrase'; phrase: string }
  | { type: 'chords/tuning'; tuningId: string }
  | { type: 'chords/cyclePiano'; index: number; dir: 1 | -1 }
  | { type: 'chords/cycleShape'; index: number; dir: 1 | -1 }

export type BassAction =
  | { type: 'bass/style'; style: BassStyle }
  | { type: 'bass/rhythm'; rhythm: string }
  | { type: 'bass/options'; options: BassOptions }
  | { type: 'bass/tuning'; tuningId: string }
  | { type: 'bass/sound'; sound: string }
  | { type: 'bass/regenerate'; seed: number }
  | { type: 'bass/regenerateBar'; bar: number; seed: number }
  | { type: 'bass/toggleLock'; bar: number }

export type DrumsAction =
  | { type: 'drums/pattern'; pattern: string }
  | { type: 'drums/kit'; kit: string }
  | { type: 'drums/toggle'; voice: DrumVoice; step: number }
  | { type: 'drums/reset' }

export type MelodyAction = { type: 'melody/options'; patch: Partial<SceneMelody> }

// A slider stores its distance from the pad mix as an offset, so the pad keeps working after a retouch.
export type DroneAction =
  | { type: 'drone/patch'; patch: Partial<Omit<SceneDrone, 'offsets'>> }
  | { type: 'drone/offset'; param: DroneParam; offset: number }
  | { type: 'drone/preset'; name: string }
  | { type: 'drone/vary'; seed: number }

// The scene moves to another meter. What does not fit it falls back to the rhythms of the meter.
export type MeterAction = { type: 'scene/meter'; meter: Meter }

export type ModuleAction = { type: 'module/add'; module: ModuleId } | { type: 'module/remove'; module: ModuleId }

export type TracksAction =
  | { type: 'tracks/add'; notes: MelodyNote[]; sound: string }
  | { type: 'tracks/update'; track: MelodyTrack }
  | { type: 'tracks/remove'; id: number }

// workspace/load swaps the whole song in. A null draft keeps the current one.
export type SongAction =
  | { type: 'song/bpm'; bpm: number }
  | { type: 'song/name'; name: string }
  | { type: 'song/mix'; mix: Mix }
  | { type: 'scene/load'; scene: Scene; partId?: PartId | null }
  | { type: 'workspace/load'; song: Song; draft: Scene | null; partId: PartId | null }

// Ids the reducer cannot draw itself without losing its purity. The caller knows the id of the new part.
export interface PartIds {
  scene: string
  part: string
}

export const newPartIds = (): PartIds => ({ scene: uuid(), part: uuid() })

// saveAsPart and saveAsNew copy the draft into a new part and link the editor to it. saveAsNew inserts it
// after the linked part and names it after that part unless told otherwise. new adds a blank chords-only part
// and leaves the editor alone. update, revert and remove act on the linked part and do nothing without one.
export type PartAction =
  | { type: 'part/saveAsPart'; name: string; afterPartId?: PartId | null; ids: PartIds }
  | { type: 'part/saveAsNew'; name?: string; ids: PartIds }
  | { type: 'part/new'; name: string; afterPartId?: PartId | null; ids: PartIds }
  | { type: 'part/update' }
  | { type: 'part/revert' }
  | { type: 'part/load'; partId: PartId }
  | { type: 'part/duplicate'; partId: PartId; ids: PartIds }
  | { type: 'part/remove'; partId: PartId }
  | { type: 'part/move'; partId: PartId; toIndex: number }
  | { type: 'part/rename'; partId: PartId; name: string }
  | { type: 'part/repeat'; partId: PartId; repeat: number }
  // A null bpm gives the part back the tempo of the song.
  | { type: 'part/bpm'; partId: PartId; bpm: number | null }

export type Action =
  | ProgressionAction
  | ChordsAction
  | MeterAction
  | BassAction
  | DrumsAction
  | MelodyAction
  | DroneAction
  | ModuleAction
  | TracksAction
  | SongAction
  | PartAction
