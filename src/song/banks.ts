import { DRUM_KITS } from '../audio/drums'
import type { Mix } from '../audio/fx'
import { MEASURED_SPACES } from '../audio/fxNodes'
import { BASS_SOUNDS, CHORD_SOUNDS, MELODY_SOUNDS } from '../audio/instruments'
import type { PlaybackInputs } from '../audio/transport'
import type { Scene, Song } from './types'

const sampleOf = (catalog: typeof CHORD_SOUNDS, id: string | undefined) => (id ? catalog[id]?.sample : undefined)

const drumBank = (kit: string | undefined) => (kit ? DRUM_KITS[kit]?.sample?.bank : undefined)

// The sample banks the sounds of a scene use: chords, bass, the melody line, the piano roll tracks and the drum kit.
export function banksOfScene(
  scene: Pick<Scene, 'chords' | 'bass' | 'melody' | 'tracks'> & Partial<Pick<Scene, 'drums'>>,
): string[] {
  const found = [
    drumBank(scene.drums?.kit),
    sampleOf(CHORD_SOUNDS, scene.chords.sound),
    sampleOf(BASS_SOUNDS, scene.bass?.sound),
    sampleOf(MELODY_SOUNDS, scene.melody?.sound),
    ...scene.tracks.map((t) => sampleOf(MELODY_SOUNDS, t.sound)),
  ]
  return found.filter((id): id is string => id !== undefined)
}

// The measured impulses of the reverb spaces the channels of a mix use, which only a song that has such a reverb loads.
export function banksOfMix(mix: Pick<Mix, 'channels'>): string[] {
  const found = Object.values(mix.channels).flatMap((channel) =>
    (channel?.fx ?? []).map((slot) =>
      slot.on && slot.type === 'reverb' ? MEASURED_SPACES[slot.params.space] : undefined,
    ),
  )
  return found.filter((id): id is string => id !== undefined)
}

export const banksOfSong = (song: Song): string[] => [
  ...new Set([...Object.values(song.scenes).flatMap(banksOfScene), ...banksOfMix(song.mix)]),
]

export function banksOfInputs(
  inputs: Pick<PlaybackInputs, 'chordSound' | 'bassSound' | 'melodies'> &
    Partial<Pick<PlaybackInputs, 'drumKit' | 'withDrums'>>,
): string[] {
  const found = [
    inputs.withDrums ? drumBank(inputs.drumKit) : undefined,
    sampleOf(CHORD_SOUNDS, inputs.chordSound),
    sampleOf(BASS_SOUNDS, inputs.bassSound),
    ...(inputs.melodies ?? []).map((t) => sampleOf(MELODY_SOUNDS, t.sound)),
  ]
  return [...new Set(found.filter((id): id is string => id !== undefined))]
}
