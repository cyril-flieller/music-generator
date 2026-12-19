import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch } from 'react'
import type { Action } from '../song/actions'
import { createPersistence, type ErrorSource } from '../song/persistence'
import type { EditorState } from '../song/reducer'
import { useLatest } from './useLatest'

interface Failure {
  source: ErrorSource
  message: string
}

// Loads the stored workspace once, then keeps it saved. The engine mix and the song mix follow each other:
// a mix change in the engine lands in song.mix, and a load pushes the stored mix into the engine.
export function usePersistence(state: EditorState, dispatch: Dispatch<Action>) {
  const [failure, setFailure] = useState<Failure | null>(null)
  const latest = useLatest(state)
  const loaded = useRef(false)

  const persistence = useMemo(
    () =>
      createPersistence({
        getState: () => latest.current,
        dispatch,
        report: (source, message) =>
          setFailure((prev) => (message ? { source, message } : prev?.source === source ? null : prev)),
      }),
    [dispatch, latest],
  )

  useEffect(() => persistence.start(), [persistence])

  useEffect(() => {
    if (loaded.current) return
    loaded.current = true
    persistence.load()
  }, [persistence])

  useEffect(() => {
    persistence.syncMix(state.song.mix)
  }, [state.song.mix, persistence])

  useEffect(() => {
    persistence.schedule()
  }, [state, persistence])

  const dismissError = useCallback(() => setFailure(null), [])

  return {
    error: failure?.message ?? null,
    dismissError,
    exportSong: persistence.exportSong,
    importSong: persistence.importSong,
  }
}
