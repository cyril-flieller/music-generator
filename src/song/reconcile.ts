import type { Editor, Song } from './types'

export interface TrackAudio {
  silence: (id: number) => void
  dispose: (id: number) => void
}

type Snapshot = { song: Song; editor: Editor }

const trackIds = ({ song, editor }: Snapshot) => [
  ...editor.draft.tracks.map((t) => t.id),
  ...Object.values(song.scenes).flatMap((s) => s.tracks.map((t) => t.id)),
]

// Brings the track buses in line with a state change: a track switched off stops sounding, and a track
// that neither the draft nor any scene references any more loses its strip.
export function reconcileBuses(prev: Snapshot, next: Snapshot, audio: TrackAudio) {
  if (prev.editor === next.editor && prev.song === next.song) return
  const before = new Map(prev.editor.draft.tracks.map((t) => [t.id, t]))
  for (const track of next.editor.draft.tracks) {
    if (!track.on && before.get(track.id)?.on) audio.silence(track.id)
  }
  const live = new Set(trackIds(next))
  for (const id of new Set(trackIds(prev))) {
    if (!live.has(id)) audio.dispose(id)
  }
}
