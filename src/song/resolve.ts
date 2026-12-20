import type { PlaybackInputs } from '../audio/transport'
import { RHYTHM_PHRASES } from '../theory/comping'
import { droneVoicing } from '../theory/drone/voicing'
import { deriveScene, type DerivedScene } from './derive'
import { defaultBass, defaultDrums } from './scene'
import type { Scene, Song } from './types'

export type ResolvedScene = PlaybackInputs & { chordRhythms: string[]; changes: string }

// Everything the transport needs to play a scene, except the live parts (loop, the layer flags, the callbacks
// and the improv layer): loop is false and the rest is left out. The chords always play the piano voicing.
export function resolveScene(
  scene: Scene,
  song: Pick<Song, 'bpm'>,
  derived: DerivedScene = deriveScene(scene),
): ResolvedScene {
  const { chords: c } = scene
  const { chords, piano } = derived
  const phrase = RHYTHM_PHRASES[c.phrase] ?? RHYTHM_PHRASES.same
  const chordRhythms = chords.map((_, i) => c.rhythmOverrides[i] ?? phrase.rhythm(i, chords.length, c.rhythm))

  return {
    chordRhythm: c.rhythm,
    chordRhythms,
    changes: c.changes,
    meter: scene.meter,
    chords,
    bass: derived.bass,
    bpm: song.bpm,
    withBass: scene.bass !== null,
    chordSound: c.sound,
    bassSound: (scene.bass ?? defaultBass()).sound,
    voicingFor: (i) => ({ midi: piano[i] }),
    loop: false,
    drumRows: derived.drumRows,
    drumKit: (scene.drums ?? defaultDrums()).kit,
    withDrums: scene.drums !== null,
    melodies: scene.tracks,
    drone: scene.drone && {
      patch: scene.drone,
      voicings: droneVoicing(scene.drone.notes.follow, derived.scale, chords, scene.drone.notes.octave),
    },
  }
}
