import { trackBus } from '../audio/fx'
import type { MelodyTrack } from '../audio/transport'
import { defaultBass, defaultDrums, defaultMelody, defaultScene } from './scene'
import { newSong } from './song'
import type { IdFn, Scene, Song } from './types'

export const counter = (prefix = 'id'): IdFn => {
  let n = 0
  return () => `${prefix}-${++n}`
}

export const pianoRoll = (id: number): MelodyTrack => ({
  kind: 'pianoRoll',
  id,
  name: `Piano roll ${id}`,
  notes: [
    { step: 0, length: 4, midi: 60 },
    { step: 4, length: 2, midi: 64 },
  ],
  sound: 'lead',
  on: true,
  transpose: 0,
})

export const fullScene = (newId: IdFn, trackIds: number[] = []): Scene => ({
  ...defaultScene(newId),
  bass: defaultBass(),
  drums: defaultDrums(),
  melody: defaultMelody(),
  tracks: trackIds.map(pianoRoll),
})

// A song with one part per entry of `tracks`, each scene holding tracks with exactly those ids.
export function songWith(tracks: number[][], newId: IdFn = counter()): Song {
  const song = newSong(newId)
  const channels = { ...song.mix.channels }
  for (const id of tracks.flat())
    channels[trackBus(id)] = { ...structuredClone(channels.melody), volume: 0.5 + id / 100 }
  const scenes = tracks.map((ids) => fullScene(newId, ids))
  return {
    ...song,
    nextTrackId: Math.max(0, ...tracks.flat()) + 1,
    mix: { ...song.mix, channels },
    scenes: Object.fromEntries(scenes.map((s) => [s.id, s])),
    parts: scenes.map((s, i) => ({ id: newId(), name: `Part ${i + 1}`, sceneId: s.id, repeat: 1 })),
  }
}
