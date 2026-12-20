import {
  MAX_FX,
  TRACK_CHANNEL,
  sanitizeParams,
  trackBus,
  type Channel,
  type FixedBus,
  type FxParams,
  type FxSlot,
  type FxType,
} from '../audio/fx'
import type { MelodyTrack } from '../audio/transport'
import { defaultStyleRhythm } from '../theory/bassRhythms'
import type { BassStyle } from '../theory/bassTypes'
import { CHORD_TYPES, type Alter, type ChordType, type Quality, type Seventh } from '../theory/chords'
import { settled } from '../theory/presets'
import { parseNote } from '../theory/notes'
import type { MelodyNote } from '../theory/melody'
import { RANDOM } from '../theory/progression'
import { DEFAULT_METER, type Meter } from '../theory/time'
import { presetByName } from '../song/dronePresets'
import { defaultScene, uuid } from '../song/scene'
import { newSong } from '../song/song'
import type { IdFn, Scene, Song } from '../song/types'

// A note is written pitch:steps, a rest r:steps, with 4 steps to the beat: "E5:4 B4:2 C5:2 r:4".
export function line(text: string, start = 0): MelodyNote[] {
  const notes: MelodyNote[] = []
  let step = start
  for (const token of text.trim().split(/\s+/)) {
    const [pitch, steps] = token.split(':')
    const length = Number(steps)
    if (!Number.isInteger(length) || length < 1) throw new Error(`Bad note length: ${token}`)
    if (pitch !== 'r') notes.push({ step, length, midi: midiOf(pitch) })
    step += length
  }
  return notes
}

function midiOf(pitch: string): number {
  const match = /^([A-G][#b]?)(-?\d)$/.exec(pitch)
  if (!match) throw new Error(`Bad pitch: ${pitch}`)
  const note = parseNote(match[1])
  // The octave follows the letter, so B#3 is C4 and Cb4 is B3.
  return (Number(match[2]) + 1) * 12 + NATURAL_PC[note.letter] + note.acc
}

const NATURAL_PC = [0, 2, 4, 5, 7, 9, 11]

// Shifts every note of a line by a number of steps, for a phrase that starts later in the scene.
export const at = (notes: MelodyNote[], steps: number): MelodyNote[] =>
  notes.map((n) => ({ ...n, step: n.step + steps }))

// Twice as fast: the same line in half the steps. Every length has to be even.
export const doubleTime = (notes: MelodyNote[]): MelodyNote[] =>
  notes.map((n) => {
    if (n.step % 2 !== 0 || n.length % 2 !== 0) throw new Error(`Odd step in a double-time line: ${n.step}`)
    return { ...n, step: n.step / 2, length: n.length / 2 }
  })

// An effect and the params it changes from their defaults: { type: 'reverb', space: 'hall', level: 0.3 }.
export type FxEntry = { [T in FxType]: { type: T } & Partial<FxParams[T]> }[FxType]

// A channel as the demos write it. The effects replace the ones of the channel, none at all is an empty list.
export type ChannelSpec = Partial<Omit<Channel, 'fx'>> & { fx?: FxEntry[] }

export interface MixSpec {
  master?: number
  channels?: Partial<Record<FixedBus, ChannelSpec>>
}

export interface TrackSpec {
  name: string
  sound: string
  notes: MelodyNote[]
  transpose?: number
  channel?: ChannelSpec
}

export interface SceneSpec {
  key: string
  mode: string
  meter?: Meter
  // Degrees from 1 with an optional chord type, as in the presets: "1 5:7 6 4". See slotsOf for the chords outside the key.
  chords: string
  changes?: string
  rhythm: string
  sound: string
  bass?: { style: BassStyle; rhythm: string; sound: string }
  drums?: { pattern: string; kit: string }
  drone?: string
  tracks?: TrackSpec[]
}

export interface PartSpec {
  name: string
  repeat?: number
  // The tempo of the part, when it differs from the one of the song.
  bpm?: number
  scene: SceneSpec
}

const QUALITY_WORDS: Record<string, Quality> = { maj: 'major', min: 'minor', dim: 'dim', aug: 'aug' }
const SEVENTH_WORDS: Record<string, Seventh> = { dom7: 'dominant', maj7: 'major', dim7: 'minor' }

// A chord is a degree from 1, with a b or a # in front to move its root, then parts after colons in any order:
//   a quality: maj, min, dim or aug, the triad it is built on instead of the one of the key
//   a type: triad, sus2, sus4, 6, add9, 7, 7sus4 or 9
//   a seventh: dom7, maj7 or dim7, which is a 7 chord when no type is named
// "5:7" is the 7 of the key on the fifth, "4:maj" a major triad on the fourth, "b7:maj" Bb in C, "#4:dim" F#dim in C,
// "5:maj:7" a dominant seventh on the fifth in a minor key, "b7:maj:maj7" a Bbmaj7.
export function slotsOf(chords: string): Scene['chords']['slots'] {
  return chords.split(' ').map((token) => {
    const [head, ...parts] = token.split(':')
    const alter: Alter | undefined = head.startsWith('b') ? -1 : head.startsWith('#') ? 1 : undefined
    const slot: Scene['chords']['slots'][number] = {
      degree: Number(alter ? head.slice(1) : head) - 1,
      type: 'triad',
      locked: false,
      ...(alter ? { alter } : {}),
    }
    for (const part of parts) {
      if (part in QUALITY_WORDS) slot.quality = QUALITY_WORDS[part]
      else if (part in SEVENTH_WORDS) slot.seventh = SEVENTH_WORDS[part]
      else if (CHORD_TYPES.includes(part as ChordType)) slot.type = part as ChordType
      else throw new Error(`Unknown chord part "${part}" in "${token}"`)
    }
    if (slot.seventh && slot.type === 'triad') slot.type = '7'
    return settled(slot)
  })
}

function slotsOfFx(entries: FxEntry[]): FxSlot[] {
  if (entries.length > MAX_FX) throw new Error(`More than ${MAX_FX} effects on a channel`)
  if (entries.filter((e) => e.type === 'reverb').length > 1) throw new Error('Two reverbs on a channel')
  return entries.map(
    ({ type, ...params }, i) => ({ id: i + 1, on: true, type, params: sanitizeParams(type, params) }) as FxSlot,
  )
}

function channelOf(base: Channel, { fx, ...rest }: ChannelSpec): Channel {
  const channel = { ...structuredClone(base), ...rest }
  return fx ? { ...channel, fx: slotsOfFx(fx) } : channel
}

export interface DemoOptions {
  mix?: MixSpec
  newId?: IdFn
}

// Builds a whole song out of its parts. Each part gets a scene of its own, its tracks numbered in order.
export function demoSong(name: string, bpm: number, parts: PartSpec[], { mix, newId = uuid }: DemoOptions = {}): Song {
  const song = newSong(newId, name)
  const channels = { ...song.mix.channels }
  for (const bus of Object.keys(mix?.channels ?? {}) as FixedBus[]) {
    channels[bus] = channelOf(channels[bus], mix?.channels?.[bus] ?? {})
  }
  const scenes: Scene[] = []
  let nextTrackId = 1
  for (const { scene: spec } of parts) {
    const base = defaultScene(newId)
    const tracks = (spec.tracks ?? []).map((t): MelodyTrack => {
      const id = nextTrackId++
      channels[trackBus(id)] = channelOf(TRACK_CHANNEL, t.channel ?? {})
      return {
        kind: 'pianoRoll',
        id,
        name: t.name,
        notes: t.notes,
        sound: t.sound,
        on: true,
        transpose: t.transpose ?? 0,
      }
    })
    const drone = spec.drone ? presetByName(spec.drone)?.patch() : undefined
    if (spec.drone && !drone) throw new Error(`Unknown drone preset: ${spec.drone}`)
    scenes.push({
      ...base,
      meter: spec.meter ?? DEFAULT_METER,
      chords: {
        ...base.chords,
        key: spec.key,
        mode: spec.mode,
        source: RANDOM,
        modified: false,
        slots: slotsOf(spec.chords),
        rhythm: spec.rhythm,
        changes: spec.changes ?? 'bar',
        sound: spec.sound,
      },
      bass: spec.bass
        ? {
            style: spec.bass.style,
            rhythm: spec.bass.rhythm,
            options: { jazz: false, fill: false, styleRhythm: defaultStyleRhythm(spec.bass.style) },
            tuningId: 'standard',
            sound: spec.bass.sound,
            bars: [],
          }
        : null,
      drums: spec.drums ? { ...spec.drums, edits: null } : null,
      drone: drone ?? null,
      tracks,
    })
  }
  return {
    ...song,
    bpm,
    nextTrackId,
    mix: { ...song.mix, master: mix?.master ?? song.mix.master, channels },
    scenes: Object.fromEntries(scenes.map((s) => [s.id, s])),
    parts: parts.map((p, i) => ({
      id: newId(),
      name: p.name,
      sceneId: scenes[i].id,
      repeat: p.repeat ?? 1,
      ...(p.bpm === undefined ? {} : { bpm: p.bpm }),
    })),
  }
}
