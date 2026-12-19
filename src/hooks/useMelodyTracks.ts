import { useCallback } from 'react'
import type { MelodyTrack } from '../audio/transport'
import type { MelodyNote } from '../theory/melody'
import type { SongEditor } from './useSongEditor'

export function useMelodyTracks({ draft, dispatch }: SongEditor) {
  const add = useCallback(
    (notes: MelodyNote[], sound: string) => dispatch({ type: 'tracks/add', notes, sound }),
    [dispatch],
  )
  const update = useCallback((track: MelodyTrack) => dispatch({ type: 'tracks/update', track }), [dispatch])
  const remove = useCallback((id: number) => dispatch({ type: 'tracks/remove', id }), [dispatch])
  return { tracks: draft.tracks, add, update, remove }
}

export type MelodyTracks = ReturnType<typeof useMelodyTracks>
