import type { PlaybackInputs, Segment } from '../audio/transport'
import { resolveScene } from './resolve'
import { partBpm } from './song'
import type { Scene, Song } from './types'

// A part is resolved once for a scene object and a tempo (the part's own, or the song's). Nothing else of the song reaches the playback inputs, so a
// mixer edit, a rename or a change to another part gives back the very same inputs.
export function createSongCompiler() {
  const resolved = new WeakMap<Scene, Map<number, PlaybackInputs>>()
  return (song: Song): Segment[] =>
    song.parts.flatMap((part) => {
      const scene = song.scenes[part.sceneId]
      if (!scene) return []
      const bpm = partBpm(part, song)
      let byBpm = resolved.get(scene)
      if (!byBpm) resolved.set(scene, (byBpm = new Map()))
      let inputs = byBpm.get(bpm)
      if (!inputs) byBpm.set(bpm, (inputs = resolveScene(scene, bpm)))
      return [{ partId: part.id, inputs, repeat: part.repeat }]
    })
}

export const sameSegments = (a: Segment[], b: Segment[]) =>
  a.length === b.length &&
  a.every((s, i) => s.partId === b[i].partId && s.repeat === b[i].repeat && s.inputs === b[i].inputs)
