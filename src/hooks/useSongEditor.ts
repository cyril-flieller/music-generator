import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { disposeTrack, stopAll, trackBus } from '../audio'
import { newPartIds, type Action } from '../song/actions'
import { deriveScene } from '../song/derive'
import { historyReducer, initHistory, redoLabel, undoLabel } from '../song/history'
import { partInfos } from '../song/partInfo'
import { reconcileBuses, type TrackAudio } from '../song/reconcile'
import { initEditor } from '../song/reducer'
import { isDirty } from '../song/scene'
import { partBpm } from '../song/song'
import { MODULES, type ModuleId, type PartId } from '../song/types'

const trackAudio: TrackAudio = {
  silence: (id) => stopAll([trackBus(id)]),
  dispose: disposeTrack,
}

export function useSongEditor() {
  const [history, dispatchHistory] = useReducer(historyReducer, undefined, () => initHistory(initEditor()))
  const state = history.present
  const previous = useRef(state)
  const dispatch = useCallback((action: Action) => dispatchHistory({ type: 'act', action, at: Date.now() }), [])
  const undo = useCallback(() => dispatchHistory({ type: 'undo' }), [])
  const redo = useCallback(() => dispatchHistory({ type: 'redo' }), [])

  useEffect(() => {
    reconcileBuses(previous.current, state, trackAudio)
    previous.current = state
  }, [state])

  const draft = state.editor.draft
  const [held, setHeld] = useState(() => deriveScene(draft))
  const derived = deriveScene(draft, held)
  if (derived !== held) setHeld(derived)
  const modules = MODULES.filter((m) => draft[m] !== null)
  const { song, editor } = state
  const { parts: songParts, scenes } = song
  const parts = useMemo(() => partInfos({ parts: songParts, scenes }), [songParts, scenes])
  const dirty = useMemo(() => isDirty(editor, song), [editor, song])
  // The scene page plays at the tempo of the part it holds, and a scene that is not a part yet at the one of the song.
  const linked = song.parts.find((p) => p.id === editor.partId)
  const tempo = linked ? partBpm(linked, song) : song.bpm
  const ownTempo = linked?.bpm ?? null

  // The commands that create a part return its id.
  const commands = useMemo(
    () => ({
      saveAsPart: (name: string, afterPartId?: PartId | null): PartId => {
        const ids = newPartIds()
        dispatch({ type: 'part/saveAsPart', name, afterPartId, ids })
        return ids.part
      },
      saveAsNewPart: (name?: string): PartId => {
        const ids = newPartIds()
        dispatch({ type: 'part/saveAsNew', name, ids })
        return ids.part
      },
      newPart: (name: string, afterPartId?: PartId | null): PartId => {
        const ids = newPartIds()
        dispatch({ type: 'part/new', name, afterPartId, ids })
        return ids.part
      },
      duplicatePart: (partId: PartId): PartId => {
        const ids = newPartIds()
        dispatch({ type: 'part/duplicate', partId, ids })
        return ids.part
      },
      updatePart: () => dispatch({ type: 'part/update' }),
      revertPart: () => dispatch({ type: 'part/revert' }),
      loadPart: (partId: PartId) => dispatch({ type: 'part/load', partId }),
      removePart: (partId: PartId) => dispatch({ type: 'part/remove', partId }),
      movePart: (partId: PartId, toIndex: number) => dispatch({ type: 'part/move', partId, toIndex }),
      renamePart: (partId: PartId, name: string) => dispatch({ type: 'part/rename', partId, name }),
      renameSong: (name: string) => dispatch({ type: 'song/name', name }),
      setRepeat: (partId: PartId, repeat: number) => dispatch({ type: 'part/repeat', partId, repeat }),
      setPartBpm: (partId: PartId, bpm: number | null) => dispatch({ type: 'part/bpm', partId, bpm }),
    }),
    [dispatch],
  )

  return {
    state,
    song,
    draft,
    derived,
    dispatch,
    modules,
    parts,
    partId: editor.partId,
    tempo,
    ownTempo,
    dirty,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    lastLabel: undoLabel(history),
    redoLabel: redoLabel(history),
    notice: history.notice,
    // Changes whenever the top of the undo stack does.
    undoStep: history.past.at(-1) ?? null,
    ...commands,
    setTempo: (bpm: number) =>
      dispatch(editor.partId ? { type: 'part/bpm', partId: editor.partId, bpm } : { type: 'song/bpm', bpm }),
    resetTempo: () => {
      if (editor.partId) dispatch({ type: 'part/bpm', partId: editor.partId, bpm: null })
    },
    addModule: (module: ModuleId) => dispatch({ type: 'module/add', module }),
    removeModule: (module: ModuleId) => dispatch({ type: 'module/remove', module }),
  }
}

export type SongEditor = ReturnType<typeof useSongEditor>
