import { useEffect, useState } from 'react'
import type { HeardNote } from '../../hooks/usePlayback'
import type { Signal } from '../../util/signal'
import { showNote } from './stripLayout'

// The notes of the pass being played, from the stream of notes the scheduler signals. It listens whether or not the strip
// is shown, so the first note of a run is kept even when it sounds before the strip is switched on, and it empties when the
// strip is switched off.
export function useHeardNotes(sounding: Pick<Signal<HeardNote | null>, 'get' | 'subscribe'>, active: boolean) {
  const [notes, setNotes] = useState<HeardNote[]>([])

  useEffect(
    () =>
      sounding.subscribe(() => {
        const note = sounding.get()
        if (note) setNotes((shown) => showNote(shown, note))
      }),
    [sounding],
  )

  useEffect(() => {
    if (!active) return
    return () => setNotes([])
  }, [active])

  return notes
}
