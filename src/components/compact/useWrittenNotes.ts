import { useEffect, useMemo, useState } from 'react'
import { since } from '../../hooks/useLiveHighlight'
import { useFrame } from '../../hooks/useFrame'
import type { HeardNote, MelodyTrack } from '../../hooks/usePlayback'
import { STEPS_PER_BEAT } from '../../theory/melody'
import type { Position } from '../../types'

// The notes of a written track the playhead has reached, in the shape of the notes a scheduler reports, so the strips of the
// bass and the melody can draw them. They build up as the playhead goes and clear when it wraps.
export function useWrittenNotes(track: MelodyTrack, position: Position | undefined, active: boolean): HeardNote[] {
  const written = useMemo(
    () =>
      track.notes
        .map((n) => ({
          midi: n.midi + track.transpose,
          loop: 0,
          beat: n.step / STEPS_PER_BEAT,
          beats: n.length / STEPS_PER_BEAT,
        }))
        .sort((a, b) => a.beat - b.beat || a.midi - b.midi),
    [track.notes, track.transpose],
  )
  const [reached, setReached] = useState(0)

  useFrame(
    () => {
      const p = position?.() ?? null
      if (p === null) return setReached(0)
      const next = written.findIndex((n) => !since(p, n.beat))
      setReached(next < 0 ? written.length : next)
    },
    active && position !== undefined,
  )

  useEffect(() => {
    if (!active) return
    return () => setReached(0)
  }, [active])

  return useMemo(() => (active ? written.slice(0, reached) : []), [active, written, reached])
}
