import type { PlaybackInputs } from '../audio/transport'
import { CHORD_RHYTHMS, RHYTHM_PHRASES } from '../theory/comping'
import { droneVoicing } from '../theory/drone/voicing'
import { fitsMeter } from '../theory/time'
import { deriveScene, type DerivedScene } from './derive'
import { defaultBass, defaultDrums } from './scene'
import type { Scene } from './types'

export type ResolvedScene = PlaybackInputs & { chordRhythms: string[]; changes: string }

// Everything the transport needs to play a scene, except the live parts (loop, the layer flags, the callbacks
// and the improv layer): loop is false and the rest is left out. The chords always play the piano voicing.
export function resolveScene(scene: Scene, bpm: number, derived: DerivedScene = deriveScene(scene)): ResolvedScene {
  const { chords: c } = scene
  const { chords, piano } = derived
  const phrase = RHYTHM_PHRASES[c.phrase] ?? RHYTHM_PHRASES.same
  // A phrase only reaches for the rhythms that fit the meter, the rest of its steps play the one of the scene.
  const phrased = (i: number) => {
    const id = phrase.rhythm(i, chords.length, c.rhythm)
    return fitsMeter(CHORD_RHYTHMS[id] ?? CHORD_RHYTHMS.sustain, scene.meter) ? id : c.rhythm
  }
  const chordRhythms = chords.map((_, i) => c.rhythmOverrides[i] ?? phrased(i))

  return {
    chordRhythm: c.rhythm,
    chordRhythms,
    chordLevels: chords.map((_, i) => c.slots[i]?.dynamic),
    chordTies: chords.map((_, i) => c.slots[i]?.tie === true),
    changes: c.changes,
    meter: scene.meter,
    chords,
    bass: derived.bass,
    bpm,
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
