import { clearSolo, getMix, setMix, subscribeMix, type Mix } from '../audio'
import type { Action } from './actions'
import { deepEqual } from '../util/deepEqual'
import {
  decodeEntry,
  draftBody,
  encodeEntry,
  parseImport,
  serializeLibrary,
  songBody,
  type DecodedEntry,
  type LibrarySummary,
  type EntryRecord,
  type StoredDraft,
} from './entry'
import { openIdbStore } from './idbStore'
import { errorText, storageFailure, type LibraryStore } from './library'
import { createMemoryStore } from './memoryStore'
import { initEditor, type EditorState } from './reducer'
import { uuid } from './scene'
import { serializeSong } from './serialization'
import { cleanName, newSong } from './song'
import { PENDING_KEY, clearLegacy, defaultStorage, loadDraft, loadSong, type StorageLike } from './storage'
import type { IdFn, PartId, Scene, Song } from './types'

export const SAVE_DELAY_MS = 800

// The entry the song of the old single-song storage becomes. Its fixed id keeps the migration from running twice.
export const MIGRATED_ID = 'migrated-from-local-storage'

export type ErrorSource = 'load' | 'save'

export type SaveResult = { ok: true } | { ok: false; error: string }

export type Outcome<T = void> = { ok: true; value: T } | { ok: false; error: string }

export interface ExportedSong {
  blob: Blob
  filename: string
}

export interface MixEngine {
  getMix: () => Mix
  setMix: (mix: Mix) => void
  subscribeMix: (listener: () => void) => () => void
  clearSolo?: () => void
}

export interface PersistenceDeps {
  getState: () => EditorState
  dispatch: (action: Action) => void
  report: (source: ErrorSource, message: string | null) => void
  // Called when the library changed: a save, an added, renamed or removed song.
  changed?: () => void
  openStore?: () => Promise<LibraryStore>
  // localStorage: holds the old single song to migrate, and the write a closing page could not finish.
  legacy?: () => StorageLike | null
  engine?: MixEngine
  delay?: number
  now?: () => number
  newId?: IdFn
}

interface Snapshot {
  song: string | null
  draft: string | null
}

const NOTHING: Snapshot = { song: null, draft: null }
const OK: SaveResult = { ok: true }
const same = (a: Snapshot, b: Snapshot) => a.song === b.song && a.draft === b.draft
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error })
const done = <T>(value: T): Outcome<T> => ({ ok: true, value })

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

function requestPersistence() {
  try {
    void Promise.resolve(globalThis.navigator?.storage?.persist?.()).catch(() => {})
  } catch {
    // Asking is best effort.
  }
}

export function createPersistence({
  getState,
  dispatch,
  report,
  changed = () => {},
  openStore = openIdbStore,
  legacy = defaultStorage,
  engine = { getMix, setMix, subscribeMix, clearSolo },
  delay = SAVE_DELAY_MS,
  now = Date.now,
  newId = uuid,
}: PersistenceDeps) {
  let store: LibraryStore | null = null
  let activeId: string | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  // While above zero the engine mix does not feed the song and nothing is saved.
  let busy = 0
  let saved = NOTHING
  let sent = NOTHING
  let lastWrite: Promise<SaveResult> = Promise.resolve(OK)
  // The song the state held before the last install. The state is read through a ref that lags a render behind a dispatch,
  // and saving it in that window would write the old song into the new entry.
  let stale: Song | null = null
  let queue: Promise<unknown> = Promise.resolve()
  let seenMix = getState().song.mix

  const cancel = () => {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }

  function read() {
    const state = getState()
    if (stale !== null) {
      if (state.song === stale) return null
      stale = null
    }
    const snap: Snapshot = { song: songBody(state.song), draft: draftBody(state.editor, state.song.mix) }
    return { state, snap }
  }

  const recordOf = (state: EditorState, id: string) =>
    encodeEntry({
      id,
      song: state.song,
      draft: { scene: state.editor.draft, partId: state.editor.partId, mix: state.song.mix },
      updatedAt: now(),
    })

  const dropPending = () => {
    try {
      legacy()?.removeItem(PENDING_KEY)
    } catch {
      // A copy left behind is older than the next write, and recovery keeps the newer entry.
    }
  }

  // A browser may drop an IndexedDB write when the page goes away, which a reload does. What is not confirmed yet
  // is also parked in localStorage, which writes synchronously, and the next load moves it into the library.
  function park() {
    const area = legacy()
    if (!area || busy > 0 || !store?.persistent) return
    const current = read()
    if (!current || same(current.snap, saved)) return
    try {
      area.setItem(PENDING_KEY, JSON.stringify(recordOf(current.state, (activeId ??= newId()))))
    } catch {
      // Too big for localStorage: the IndexedDB write is all there is.
    }
  }

  function flush(): Promise<SaveResult> {
    cancel()
    const target = store
    const current = busy > 0 || !target ? null : read()
    if (!target || !current || same(current.snap, sent)) return lastWrite
    const { state, snap } = current
    const record = recordOf(state, (activeId ??= newId()))
    sent = snap
    lastWrite = target.put(record, { activate: true }).then(
      (): SaveResult => {
        saved = snap
        if (sent === snap) dropPending()
        report('save', null)
        changed()
        return OK
      },
      (e): SaveResult => {
        if (sent === snap) sent = saved
        const error = storageFailure(e)
        report('save', error)
        return fail(error)
      },
    )
    return lastWrite
  }

  function schedule() {
    cancel()
    if (busy > 0) return
    timer = setTimeout(() => void flush(), delay)
  }

  // Saves and checks that nothing changed meanwhile, so a switch never leaves edits behind.
  async function settle(): Promise<SaveResult> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const result = await flush()
      if (!result.ok) return result
      const current = read()
      if (!current || same(current.snap, saved)) return OK
    }
    return fail('The song kept changing while it was being saved. Try again.')
  }

  // Puts a song and its draft in the workspace and the engine. Returns what the state is going to hold.
  function install(song: Song, stored: StoredDraft | null): Snapshot {
    const first = song.parts[0]
    const firstScene = first ? song.scenes[first.sceneId] : undefined
    const scene: Scene = stored?.scene ?? firstScene ?? initEditor().editor.draft
    const partId: PartId | null = stored
      ? song.parts.some((p) => p.id === stored.partId)
        ? stored.partId
        : null
      : firstScene && first
        ? first.id
        : null
    const mix = stored ? { ...stored.mix, channels: { ...song.mix.channels, ...stored.mix.channels } } : song.mix
    busy++
    try {
      engine.clearSolo?.()
      engine.setMix(mix)
      const next: Song = { ...song, mix: engine.getMix() }
      stale = getState().song
      dispatch({ type: 'workspace/load', song: next, draft: scene, partId })
      return { song: songBody(next), draft: draftBody({ draft: scene, partId }, next.mix) }
    } finally {
      busy--
    }
  }

  // What was just installed counts as saved, except for an entry that has no draft yet: its first save writes one.
  function settleInstalled(id: string | null, snap: Snapshot, withDraft: boolean) {
    activeId = id
    saved = sent = withDraft ? snap : { ...snap, draft: null }
  }

  async function readEntry(target: LibraryStore, id: string): Promise<DecodedEntry> {
    let raw: unknown
    try {
      raw = await target.get(id)
    } catch (e) {
      return { ok: false, error: `Could not read browser storage (${errorText(e)}).` }
    }
    return raw === null ? { ok: false, error: 'This song is no longer in the library.' } : decodeEntry(raw)
  }

  // Moves what a closing page parked in localStorage into the library, unless the library already has something newer.
  async function recover(target: LibraryStore, problems: string[]) {
    const area = legacy()
    if (!area || !target.persistent) return
    let text: string | null
    try {
      text = area.getItem(PENDING_KEY)
    } catch {
      return
    }
    if (text === null) return
    let record: EntryRecord | null = null
    try {
      const raw: unknown = JSON.parse(text)
      if (decodeEntry(raw).ok) record = raw as EntryRecord
    } catch {
      // Not JSON, so not something to recover.
    }
    if (record) {
      try {
        const stored = await target.get(record.id)
        const current = stored === null ? null : decodeEntry(stored)
        if (!current?.ok || current.updatedAt <= record.updatedAt) await target.put(record, { activate: true })
      } catch (e) {
        problems.push(`${storageFailure(e)} Your last changes stay in the old storage.`)
        return
      }
    }
    dropPending()
  }

  // Moves the song of the old single-song storage into the library. Returns it when that failed, to show it anyway.
  async function migrate(target: LibraryStore, problems: string[]) {
    const old = legacy()
    if (!old) return null
    const song = loadSong(old)
    const draft = loadDraft(old)
    for (const result of [song, draft]) if (result.status === 'invalid') problems.push(result.error)
    if (song.status !== 'ok') return null
    const stored = draft.status === 'ok' ? draft.value : null
    try {
      if ((await target.get(MIGRATED_ID)) === null) {
        const activate = (await target.getActive()) === null
        const record = encodeEntry({
          id: MIGRATED_ID,
          song: song.value,
          draft: stored,
          updatedAt: song.savedAt || now(),
        })
        await target.put(record, { activate })
      }
    } catch (e) {
      problems.push(`${storageFailure(e)} The song stays in the old storage.`)
      return { song: song.value, draft: stored }
    }
    if (target.persistent) clearLegacy(old)
    return null
  }

  async function load(): Promise<void> {
    busy++
    cancel()
    try {
      const problems: string[] = []
      let target: LibraryStore
      try {
        target = await openStore()
      } catch (e) {
        target = createMemoryStore()
        problems.push(
          `Browser storage is not available (${errorText(e)}), so your songs are kept in memory only and are lost when the tab closes. Export them to keep them.`,
        )
      }
      if (target.persistent) requestPersistence()
      let fallback: Awaited<ReturnType<typeof migrate>> = null
      try {
        await recover(target, problems)
        fallback = await migrate(target, problems)
      } catch (e) {
        problems.push(`Could not read the old browser storage (${errorText(e)}).`)
      }
      if (fallback) {
        settleInstalled(MIGRATED_ID, install(fallback.song, fallback.draft), false)
      } else {
        const pointer = await target.getActive().catch(() => null)
        if (!(await openReadable(target, problems, pointer))) {
          const current = getState()
          const snap = { song: songBody(current.song), draft: draftBody(current.editor, current.song.mix) }
          settleInstalled(null, snap, true)
        }
      }
      store = target
      report('load', problems.length > 0 ? problems.join(' ') : null)
      changed()
    } finally {
      busy--
    }
  }

  // Opens the preferred song, or else the most recent one that reads. False when there is none.
  async function openReadable(target: LibraryStore, problems: string[], preferred: string | null) {
    let ids: string[] = []
    try {
      ids = (await target.list()).map((e) => e.id)
    } catch (e) {
      problems.push(`Could not read browser storage (${errorText(e)}).`)
    }
    if (preferred !== null && ids.includes(preferred)) ids = [preferred, ...ids.filter((id) => id !== preferred)]
    for (const id of ids) {
      const entry = await readEntry(target, id)
      if (!entry.ok) {
        problems.push(entry.error)
        continue
      }
      if (entry.draftError) problems.push(entry.draftError)
      settleInstalled(id, install(entry.song, entry.draft), true)
      return true
    }
    return false
  }

  // The other way round: a reducer that edits song.mix (a part copied with its track channels) is pushed into the engine.
  function syncMix(mix: Mix) {
    if (mix === seenMix) return
    seenMix = mix
    if (busy === 0 && !deepEqual(mix, engine.getMix())) engine.setMix(mix)
  }

  const exclusive = <T>(run: (target: LibraryStore) => Promise<Outcome<T>>): Promise<Outcome<T>> => {
    const next = queue.then(() => (store ? run(store) : fail('The library is still loading.')))
    queue = next.catch(() => undefined)
    return next
  }

  const markActive = (target: LibraryStore, id: string | null) =>
    target.setActive(id).catch((e) => report('save', storageFailure(e)))

  function open(id: string) {
    return exclusive<void>(async (target) => {
      if (id === activeId) return done(undefined)
      const entry = await readEntry(target, id)
      if (!entry.ok) return entry
      const flushed = await settle()
      if (!flushed.ok) return flushed
      settleInstalled(id, install(entry.song, entry.draft), true)
      if (entry.draftError) report('load', entry.draftError)
      await markActive(target, id)
      changed()
      return done(undefined)
    })
  }

  // Adds songs as new entries. A single song can open right away, the workspace saves the song it leaves first.
  async function add(target: LibraryStore, songs: Song[], openFirst: boolean): Promise<Outcome<void>> {
    const records = songs.map((song) => encodeEntry({ id: newId(), song, draft: null, updatedAt: now() }))
    try {
      if (openFirst) {
        const before = await settle()
        if (!before.ok) return before
      }
      await target.putMany(records)
      if (openFirst) {
        const after = await settle()
        if (!after.ok) return after
      }
    } catch (e) {
      return fail(storageFailure(e))
    }
    if (openFirst) {
      settleInstalled(records[0].id, install(songs[0], null), false)
      await markActive(target, records[0].id)
    }
    changed()
    return done(undefined)
  }

  const addSong = (song: Song) => exclusive<void>((target) => add(target, [song], true))

  const create = () => addSong(newSong(newId))

  function addFile(text: string) {
    return exclusive<{ added: number; skipped: string[] }>(async (target) => {
      const parsed = parseImport(text)
      if (!parsed.ok) return parsed
      const added = await add(target, parsed.songs, parsed.songs.length === 1)
      return added.ok ? done({ added: parsed.songs.length, skipped: parsed.skipped }) : added
    })
  }

  function duplicate(id: string) {
    return exclusive<void>(async (target) => {
      if (id === activeId) {
        const flushed = await settle()
        if (!flushed.ok) return flushed
      }
      const entry = await readEntry(target, id)
      if (!entry.ok) return entry
      const song: Song = { ...entry.song, id: newId(), name: cleanName(`${entry.song.name} (copy)`, entry.song.name) }
      try {
        await target.put(encodeEntry({ id: newId(), song, draft: entry.draft, updatedAt: now() }))
      } catch (e) {
        return fail(storageFailure(e))
      }
      changed()
      return done(undefined)
    })
  }

  function rename(id: string, name: string) {
    return exclusive<void>(async (target) => {
      if (id === activeId) {
        dispatch({ type: 'song/name', name })
        return done(undefined)
      }
      const entry = await readEntry(target, id)
      if (!entry.ok) return entry
      const song: Song = { ...entry.song, name: cleanName(name, entry.song.name) }
      try {
        await target.put(encodeEntry({ id, song, draft: entry.draft, updatedAt: entry.updatedAt }))
      } catch (e) {
        return fail(storageFailure(e))
      }
      changed()
      return done(undefined)
    })
  }

  function remove(id: string) {
    return exclusive<void>(async (target) => {
      const wasActive = id === activeId
      if (wasActive) {
        busy++
        cancel()
      }
      try {
        try {
          await target.remove(id)
        } catch (e) {
          return fail(storageFailure(e))
        }
        if (wasActive) await replaceRemoved(target)
      } finally {
        if (wasActive) busy--
      }
      changed()
      return done(undefined)
    })
  }

  // The removed song was the open one: the next most recent takes its place, or a blank workspace when it was the last.
  async function replaceRemoved(target: LibraryStore) {
    const problems: string[] = []
    if (await openReadable(target, problems, null)) {
      await markActive(target, activeId)
    } else {
      settleInstalled(null, install(newSong(newId), null), true)
      await markActive(target, null)
    }
    if (problems.length > 0) report('load', problems.join(' '))
  }

  function exportAll() {
    return exclusive<{ file: ExportedSong; skipped: number }>(async (target) => {
      const flushed = await settle()
      if (!flushed.ok) return flushed
      let raws: unknown[]
      try {
        raws = await target.all()
      } catch (e) {
        return fail(`Could not read browser storage (${errorText(e)}).`)
      }
      const entries = raws.map(decodeEntry)
      const songs = entries.flatMap((e) => (e.ok ? [e] : []))
      songs.sort((a, b) => b.updatedAt - a.updatedAt)
      const file = {
        blob: new Blob([serializeLibrary(songs.map((e) => e.song))], { type: 'application/json' }),
        filename: 'music-generator-library.json',
      }
      return done({ file, skipped: entries.length - songs.length })
    })
  }

  async function list(): Promise<LibrarySummary[]> {
    return store ? store.list() : []
  }

  function exportSong(): ExportedSong {
    const { song } = getState()
    return {
      blob: new Blob([serializeSong(song)], { type: 'application/json' }),
      filename: `${slug(song.name) || 'song'}.json`,
    }
  }

  // Subscribes to the engine mix and the page lifecycle. Returns the cleanup, which saves what is pending.
  function start() {
    const off = engine.subscribeMix(() => {
      if (busy === 0) dispatch({ type: 'song/mix', mix: engine.getMix() })
    })
    const leave = () => {
      park()
      void flush()
    }
    const hidden = () => {
      if (globalThis.document?.visibilityState === 'hidden') leave()
    }
    globalThis.document?.addEventListener('visibilitychange', hidden)
    globalThis.addEventListener?.('pagehide', leave)
    return () => {
      off()
      globalThis.document?.removeEventListener('visibilitychange', hidden)
      globalThis.removeEventListener?.('pagehide', leave)
      if (timer !== null) void flush()
    }
  }

  return {
    start,
    load,
    schedule,
    flush,
    syncMix,
    exportSong,
    library: {
      list,
      open,
      create,
      addSong,
      addFile,
      duplicate,
      rename,
      remove,
      exportAll,
      activeId: () => activeId,
      persistent: () => store?.persistent ?? true,
    },
  }
}

export type Persistence = ReturnType<typeof createPersistence>
