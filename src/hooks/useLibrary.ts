import { useCallback, useEffect, useState } from 'react'
import type { Demo } from '../demos'
import type { LibrarySummary } from '../song/entry'
import type { Outcome, Persistence } from '../song/persistence'
import { cleanName } from '../song/song'
import { exportSong } from '../util/exportSong'

export interface Usage {
  used: number
  quota: number
}

export type LibraryMessage = { kind: 'error' | 'info'; text: string }

interface Options {
  library: Persistence['library']
  // Changes when the library does.
  revision: number
  ready: boolean
  // Reading the list costs a little, so it only happens while the library is on screen.
  visible: boolean
  // Called before the open song changes.
  stop: () => void
}

async function estimateUsage(): Promise<Usage | null> {
  try {
    const estimate = await globalThis.navigator?.storage?.estimate?.()
    return estimate?.usage !== undefined && estimate.quota ? { used: estimate.usage, quota: estimate.quota } : null
  } catch {
    return null
  }
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

// The songs kept in this browser: the list, and what happens when one is opened, added, renamed or removed.
export function useLibrary({ library, revision, ready, visible, stop }: Options) {
  const [entries, setEntries] = useState<LibrarySummary[]>([])
  const [persistent, setPersistent] = useState(true)
  const [usage, setUsage] = useState<Usage | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<LibraryMessage | null>(null)

  useEffect(() => {
    if (!ready || !visible) return
    let current = true
    void (async () => {
      try {
        const [list, used] = await Promise.all([library.list(), estimateUsage()])
        if (!current) return
        setEntries(list)
        setPersistent(library.persistent())
        setUsage(used)
      } catch (e) {
        if (current)
          setMessage({ kind: 'error', text: `Could not read the library (${e instanceof Error ? e.message : e}).` })
      }
    })()
    return () => {
      current = false
    }
  }, [library, revision, ready, visible])

  const run = useCallback(
    async <T>(op: () => Promise<Outcome<T>>, { switching = false } = {}): Promise<Outcome<T>> => {
      setBusy(true)
      setMessage(null)
      if (switching) stop()
      try {
        const result = await op()
        if (!result.ok) setMessage({ kind: 'error', text: result.error })
        return result
      } finally {
        setBusy(false)
      }
    },
    [stop],
  )

  const open = useCallback((id: string) => run(() => library.open(id), { switching: true }), [run, library])
  const create = useCallback(() => run(() => library.create(), { switching: true }), [run, library])

  // A demo is a template: opening one adds a copy to the library and never touches another song.
  const openDemo = useCallback(
    (demo: Demo) =>
      run(() => library.addSong({ ...demo.build(), name: cleanName(`${demo.name} (copy)`, demo.name) }), {
        switching: true,
      }),
    [run, library],
  )

  const duplicate = useCallback((id: string) => run(() => library.duplicate(id)), [run, library])
  const rename = useCallback((id: string, name: string) => run(() => library.rename(id, name)), [run, library])
  const remove = useCallback(
    (id: string) => run(() => library.remove(id), { switching: id === library.activeId() }),
    [run, library],
  )

  const importFile = useCallback(
    async (file: File) => {
      const result = await run(async () => library.addFile(await file.text()), { switching: true })
      if (!result.ok) return
      const { added, skipped } = result.value
      const first = `Added ${plural(added, 'song')} to the library.`
      setMessage({
        kind: 'info',
        text: skipped.length > 0 ? `${first} Skipped ${skipped.length}: ${skipped.join(' ')}` : first,
      })
    },
    [run, library],
  )

  const exportAll = useCallback(async () => {
    const result = await run(() => library.exportAll())
    if (!result.ok) return
    exportSong(result.value.file)
    const { skipped } = result.value
    if (skipped > 0) {
      setMessage({
        kind: 'error',
        text: `${plural(skipped, 'song')} could not be read and ${skipped === 1 ? 'was' : 'were'} left out of the file.`,
      })
    }
  }, [run, library])

  // Read at render, not kept: the editor shows the open song as soon as it changes, and the list is read a little later.
  // An id kept from that read would pair the name of the new song with the row of the old one.
  const activeId = library.activeId()

  return {
    entries,
    activeId,
    persistent,
    usage,
    busy,
    message,
    dismissMessage: () => setMessage(null),
    open,
    create,
    openDemo,
    duplicate,
    rename,
    remove,
    importFile,
    exportAll,
  }
}

export type Library = ReturnType<typeof useLibrary>
