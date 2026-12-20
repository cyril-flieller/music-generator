import { useState } from 'react'
import type { Demo } from '../demos'
import { serializeSong } from '../song/serialization'
import type { PartId } from '../song/types'
import type { SongEditor } from './useSongEditor'

export type Page = 'scene' | 'song'
type Guard = { kind: 'leave' | 'replace' | 'import'; run: () => void }

interface Options {
  editor: SongEditor
  setPage: (page: Page) => void
  stop: () => void
  leaveFocus: () => void
  onImport: (text: string) => void
}

// Moving between the scene and the song, and the questions asked first when that would lose work.
export function useSongPages({ editor, setPage, stop, leaveFocus, onImport }: Options) {
  const [guard, setGuard] = useState<Guard | null>(null)

  const go = (next: Page) => {
    stop()
    leaveFocus()
    setPage(next)
    window.scrollTo(0, 0)
  }

  // The scene page is where the draft lives: leaving it with unsaved changes asks first.
  const back = () => {
    if (editor.dirty) setGuard({ kind: 'leave', run: () => go('song') })
    else go('song')
  }

  // Opening another part replaces the draft, which only hurts when it is a scene that was never saved.
  const openPart = (load: () => void) => {
    const run = () => {
      load()
      go('scene')
    }
    if (editor.dirty && editor.partId === null) setGuard({ kind: 'replace', run })
    else run()
  }

  const replaceSong = (text: () => Promise<string> | string) => {
    const run = async () => {
      stop()
      onImport(await text())
    }
    if (editor.dirty || editor.parts.length > 0) setGuard({ kind: 'import', run: () => void run() })
    else void run()
  }

  return {
    guard,
    dismissGuard: () => setGuard(null),
    go,
    back,
    importSong: (file: File) => replaceSong(() => file.text()),
    loadDemo: (demo: Demo) => replaceSong(() => serializeSong(demo.build())),
    editPart: (id: PartId) => (id === editor.partId ? go('scene') : openPart(() => editor.loadPart(id))),
    newPart: () => openPart(() => editor.loadPart(editor.newPart(`Part ${editor.parts.length + 1}`))),
  }
}
