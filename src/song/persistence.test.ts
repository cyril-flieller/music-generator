import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_MIX, getMix, getSolo, resetMix, setChannel, setMaster, setSolo, trackBus } from '../audio'
import { FakeStorage } from '../test/fakeStorage'
import { saveDraft, saveSong } from '../test/legacyStorage'
import type { Action } from './actions'
import { decodeEntry, encodeEntry, parseImport, serializeLibrary } from './entry'
import { counter, fullScene, songWith } from './fixtures'
import type { LibraryStore } from './library'
import { createMemoryStore } from './memoryStore'
import { MIGRATED_ID, SAVE_DELAY_MS, createPersistence, type ErrorSource } from './persistence'
import { initEditor, reducer, type EditorState } from './reducer'
import { parseSong, serializeSong } from './serialization'
import { DRAFT_KEY, PENDING_KEY, SONG_KEY, STORE_VERSION } from './storage'
import type { Song } from './types'

const quota = () => new DOMException('The quota has been exceeded.', 'QuotaExceededError')

// The memory store, claiming to survive a reload like IndexedDB does.
const durable = (): LibraryStore => ({ ...createMemoryStore(), persistent: true })

// A store whose writes can be made to fail, the way a full disk does.
function flaky(inner: LibraryStore) {
  const control = { failWrites: null as DOMException | null }
  const guard =
    <A extends unknown[]>(write: (...args: A) => Promise<void>) =>
    (...args: A) =>
      control.failWrites ? Promise.reject(control.failWrites) : write(...args)
  const store: LibraryStore = {
    ...inner,
    put: guard(inner.put),
    putMany: guard(inner.putMany),
    remove: guard(inner.remove),
    setActive: guard(inner.setActive),
  }
  return { store, control }
}

interface Options {
  store?: LibraryStore
  legacy?: FakeStorage | null
  open?: () => Promise<LibraryStore>
  // The state follows a dispatch only when apply() is called, like the ref of a component that has not rendered yet.
  lag?: boolean
}

function setup(options: Options = {}) {
  const store = options.store ?? durable()
  const legacy = options.legacy === undefined ? new FakeStorage() : options.legacy
  let state: EditorState = initEditor(undefined, counter('init'))
  const queued: Action[] = []
  const actions: Action[] = []
  const dispatch = (a: Action) => {
    actions.push(a)
    if (options.lag) queued.push(a)
    else state = reducer(state, a)
  }
  const report = vi.fn<(source: ErrorSource, message: string | null) => void>()
  const changed = vi.fn()
  const persistence = createPersistence({
    getState: () => state,
    dispatch,
    report,
    changed,
    openStore: options.open ?? (async () => store),
    legacy: () => legacy,
    now: () => 1000,
    newId: counter('e'),
  })
  const put = vi.spyOn(store, 'put')
  return {
    store,
    legacy,
    persistence,
    library: persistence.library,
    report,
    changed,
    actions,
    put,
    get state() {
      return state
    },
    apply: () => {
      for (const a of queued.splice(0)) state = reducer(state, a)
    },
    edit: (a: Action) => dispatch(a),
    // What the library holds under an id, decoded.
    stored: async (id: string) => {
      const decoded = decodeEntry(await store.get(id))
      if (!decoded.ok) throw new Error(decoded.error)
      return decoded
    },
    names: async () => (await store.list()).map((e) => e.name),
  }
}

type Harness = ReturnType<typeof setup>

const trackMix = (id: number, volume: number) => {
  const mix = structuredClone(DEFAULT_MIX)
  mix.master = 0.3
  mix.channels[trackBus(id)] = { ...mix.channels.melody, volume }
  return mix
}

// A stored song of two parts, open on the second, and its draft.
async function seed(store: LibraryStore, id = 'saved', active = true) {
  const song = songWith([[1], [2]], counter(`s-${id}`))
  song.name = `Song ${id}`
  song.mix = { ...song.mix, master: 0.3 }
  const [first, second] = song.parts
  const draft = song.scenes[second.sceneId]
  const mix = { ...song.mix }
  await store.put(encodeEntry({ id, song, draft: { scene: draft, partId: second.id, mix }, updatedAt: 500 }), {
    activate: active,
  })
  return { song, draft, first, second, mix }
}

const loaded = async (h: Harness) => {
  await h.persistence.load()
  return h
}

beforeEach(() => {
  vi.useFakeTimers()
  resetMix()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetMix()
})

describe('load', () => {
  it('replaces the song and the draft with the stored ones', async () => {
    const h = setup()
    const { song, draft, second } = await seed(h.store)
    await h.persistence.load()
    expect(h.state.song.id).toBe(song.id)
    expect(h.state.song.parts).toEqual(song.parts)
    expect(h.state.editor.draft).toEqual(draft)
    expect(h.state.editor.partId).toBe(second.id)
    expect(h.report).toHaveBeenCalledWith('load', null)
    expect(h.library.activeId()).toBe('saved')
  })

  it('opens the song the library points at, not the most recent one', async () => {
    const h = setup()
    await seed(h.store, 'older', false)
    await seed(h.store, 'newer', false)
    await h.store.put(encodeEntry({ id: 'newer', song: songWith([[]], counter('n')), draft: null, updatedAt: 900 }))
    await h.store.setActive('older')
    await h.persistence.load()
    expect(h.library.activeId()).toBe('older')
  })

  it('opens the most recent song when the pointer is gone', async () => {
    const h = setup()
    await seed(h.store, 'a', false)
    await h.store.put(encodeEntry({ id: 'b', song: songWith([[]], counter('b')), draft: null, updatedAt: 900 }))
    await h.persistence.load()
    expect(h.library.activeId()).toBe('b')
  })

  it('pushes the stored mix into the engine, track channels included', async () => {
    const h = setup()
    const { song } = await seed(h.store)
    await h.persistence.load()
    expect(getMix().master).toBe(0.3)
    expect(getMix().channels[trackBus(1)]).toEqual(song.mix.channels[trackBus(1)])
    expect(getMix().channels[trackBus(2)]).toEqual(song.mix.channels[trackBus(2)])
    expect(h.state.song.mix).toEqual(getMix())
  })

  it('clears the session solo', async () => {
    const h = setup()
    await seed(h.store)
    setSolo('bass', true)
    await h.persistence.load()
    expect(getSolo().size).toBe(0)
  })

  it('keeps the channels of the draft tracks that no song scene owns', async () => {
    const h = setup()
    const song = songWith([[1]], counter('s'))
    const draft = fullScene(counter('d'), [5])
    await h.store.put(
      encodeEntry({ id: 'x', song, draft: { scene: draft, partId: null, mix: trackMix(5, 0.8) }, updatedAt: 1 }),
      { activate: true },
    )
    await h.persistence.load()
    expect(getMix().channels[trackBus(5)]?.volume).toBe(0.8)
    expect(getMix().channels[trackBus(1)]).toBeDefined()
    expect(h.state.editor.partId).toBeNull()
  })

  it('shows the first part when the entry has no draft yet', async () => {
    const h = setup()
    const song = songWith([[1], [2]], counter('s'))
    await h.store.put(encodeEntry({ id: 'x', song, draft: null, updatedAt: 1 }), { activate: true })
    await h.persistence.load()
    expect(h.state.editor.partId).toBe(song.parts[0].id)
    expect(h.state.editor.draft).toEqual(song.scenes[song.parts[0].sceneId])
  })

  it('does nothing when the library is empty', async () => {
    const h = setup()
    const before = h.state
    await h.persistence.load()
    expect(h.state).toBe(before)
    expect(h.actions).toEqual([])
    expect(h.report).toHaveBeenCalledWith('load', null)
    expect(h.library.activeId()).toBeNull()
  })

  it('skips an entry that is corrupt, opens the next one and reports it', async () => {
    const h = setup()
    await seed(h.store, 'good', false)
    await h.store.put(
      { ...encodeEntry({ id: 'bad', song: songWith([[]]), draft: null, updatedAt: 900 }), song: 'nope' },
      { activate: true },
    )
    await h.persistence.load()
    expect(h.library.activeId()).toBe('good')
    expect(h.report).toHaveBeenCalledWith('load', expect.stringContaining('was ignored'))
  })

  it('keeps the state when every entry is corrupt', async () => {
    const h = setup()
    const before = h.state
    await h.store.put({ ...encodeEntry({ id: 'bad', song: songWith([[]]), draft: null, updatedAt: 1 }), song: 'nope' })
    await h.persistence.load()
    expect(h.state).toBe(before)
    expect(h.library.activeId()).toBeNull()
    expect(h.report).toHaveBeenCalledWith('load', expect.any(String))
  })

  it('rejects stored data from a newer version', async () => {
    const h = setup()
    const before = h.state
    await seed(h.store)
    const raw = (await h.store.get('saved')) as object
    await h.store.put({ ...raw, version: STORE_VERSION + 1 } as never)
    await h.persistence.load()
    expect(h.state).toBe(before)
    expect(h.report).toHaveBeenCalledWith('load', expect.stringContaining('newer version'))
  })

  it('still loads the song when only its draft is invalid', async () => {
    const h = setup()
    const { song } = await seed(h.store)
    const raw = (await h.store.get('saved')) as { draft: object }
    await h.store.put({ ...raw, draft: { ...raw.draft, scene: 'nope' } } as never)
    await h.persistence.load()
    expect(h.state.song.id).toBe(song.id)
    expect(h.state.editor.partId).toBe(song.parts[0].id)
    expect(h.report).toHaveBeenCalledWith('load', expect.stringContaining('draft'))
  })

  it('leaves a corrupt entry alone and saves the next edit as a new song', async () => {
    const h = setup()
    const bad = { ...encodeEntry({ id: 'bad', song: songWith([[]]), draft: null, updatedAt: 1 }), song: 'nope' }
    await h.store.put(bad, { activate: true })
    await h.persistence.load()
    await h.persistence.flush()
    expect(h.put).toHaveBeenCalledTimes(1)
    h.edit({ type: 'song/bpm', bpm: 100 })
    await h.persistence.flush()
    expect(await h.store.get('bad')).toEqual(bad)
    expect(await h.store.list()).toHaveLength(2)
  })

  it('falls back to memory when the browser storage cannot be opened', async () => {
    const h = setup({
      open: async () => {
        throw new DOMException('denied', 'SecurityError')
      },
    })
    await h.persistence.load()
    expect(h.report).toHaveBeenCalledWith('load', expect.stringMatching(/memory only.*Export/))
    expect(h.library.persistent()).toBe(false)
    h.edit({ type: 'song/bpm', bpm: 100 })
    expect(await h.persistence.flush()).toEqual({ ok: true })
    expect(await h.library.list()).toHaveLength(1)
    expect((await h.library.create()).ok).toBe(true)
    expect(await h.library.list()).toHaveLength(2)
  })

  it('asks the browser to keep the storage, and ignores a refusal', async () => {
    const persist = vi.fn().mockRejectedValue(new Error('no'))
    vi.stubGlobal('navigator', { storage: { persist } })
    const h = setup()
    await h.persistence.load()
    expect(persist).toHaveBeenCalledTimes(1)
    expect(h.report).toHaveBeenLastCalledWith('load', null)
  })
})

describe('migration from the single song of localStorage', () => {
  const seedLegacy = (legacy: FakeStorage) => {
    const song = songWith([[1], [2]], counter('old'))
    song.name = 'Old song'
    const draft = song.scenes[song.parts[1].sceneId]
    saveSong(song, legacy, 321)
    saveDraft({ draft, partId: song.parts[1].id }, song.mix, legacy, 321)
    return { song, draft }
  }

  it('makes it the first entry, opens it and removes the old keys once it is written', async () => {
    const h = setup()
    const { song, draft } = seedLegacy(h.legacy!)
    await h.persistence.load()
    expect(await h.store.list()).toEqual([{ id: MIGRATED_ID, name: 'Old song', updatedAt: 321 }])
    expect(await h.store.getActive()).toBe(MIGRATED_ID)
    expect(h.state.song.id).toBe(song.id)
    expect(h.state.editor.draft).toEqual(draft)
    expect(h.state.editor.partId).toBe(song.parts[1].id)
    expect(h.legacy!.data.has(SONG_KEY)).toBe(false)
    expect(h.legacy!.data.has(DRAFT_KEY)).toBe(false)
  })

  it('keeps the old keys when the entry cannot be written, and still shows the song', async () => {
    const { store, control } = flaky(durable())
    const h = setup({ store })
    const { song } = seedLegacy(h.legacy!)
    control.failWrites = quota()
    await h.persistence.load()
    expect(h.legacy!.data.has(SONG_KEY)).toBe(true)
    expect(h.legacy!.data.has(DRAFT_KEY)).toBe(true)
    expect(h.state.song.id).toBe(song.id)
    expect(h.report).toHaveBeenCalledWith('load', expect.stringContaining('full'))

    control.failWrites = null
    h.edit({ type: 'song/bpm', bpm: 100 })
    await h.persistence.flush()
    expect(h.library.activeId()).toBe(MIGRATED_ID)
    expect((await h.stored(MIGRATED_ID)).song.bpm).toBe(100)
  })

  it('does not import the same song twice when the old keys could not be removed', async () => {
    const h = setup()
    seedLegacy(h.legacy!)
    h.legacy!.removeItem = () => {
      throw new Error('denied')
    }
    await h.persistence.load()
    h.edit({ type: 'song/bpm', bpm: 100 })
    await h.persistence.flush()
    const next = setup({ store: h.store, legacy: h.legacy })
    await next.persistence.load()
    expect(await h.store.list()).toHaveLength(1)
    expect(next.state.song.bpm).toBe(100)
  })

  it('keeps the library it finds and opens the song it already points at', async () => {
    const h = setup()
    await seed(h.store, 'mine')
    seedLegacy(h.legacy!)
    await h.persistence.load()
    expect(await h.store.list()).toHaveLength(2)
    expect(h.library.activeId()).toBe('mine')
    expect(h.legacy!.data.size).toBe(0)
  })

  it('keeps the old keys when the browser storage is only memory', async () => {
    const h = setup({
      open: async () => {
        throw new Error('no indexedDB')
      },
    })
    const { song } = seedLegacy(h.legacy!)
    await h.persistence.load()
    expect(h.state.song.id).toBe(song.id)
    expect(h.legacy!.data.has(SONG_KEY)).toBe(true)
  })

  it('reports an old song that cannot be read and leaves it where it is', async () => {
    const h = setup()
    h.legacy!.data.set(SONG_KEY, '{oops')
    const before = h.state
    await h.persistence.load()
    expect(h.state).toBe(before)
    expect(h.legacy!.data.get(SONG_KEY)).toBe('{oops')
    expect(await h.store.list()).toEqual([])
    expect(h.report).toHaveBeenCalledWith('load', expect.stringContaining('corrupted'))
  })

  it('does nothing without a localStorage', async () => {
    const h = setup({ legacy: null })
    await h.persistence.load()
    expect(h.report).toHaveBeenCalledWith('load', null)
  })
})

describe('melody options', () => {
  it('survive a save and a load, in the draft and in the saved part', async () => {
    const h = await loaded(setup())
    h.edit({ type: 'module/add', module: 'melody' })
    h.edit({ type: 'melody/options', patch: { rate: 'swing', sound: 'flute', stringSets: [1, 3] } })
    h.edit({ type: 'part/saveAsPart', name: 'A', ids: { scene: 'scene-a', part: 'part-a' } })
    h.edit({ type: 'melody/options', patch: { penta: true } })
    await h.persistence.flush()

    const next = setup({ store: h.store })
    await next.persistence.load()
    expect(next.state.editor.draft.melody).toMatchObject({
      rate: 'swing',
      sound: 'flute',
      stringSets: [1, 3],
      penta: true,
    })
    expect(next.state.song.scenes['scene-a'].melody).toMatchObject({ rate: 'swing', penta: false })
  })
})

describe('autosave', () => {
  it('does not save what was just loaded', async () => {
    const h = setup()
    await seed(h.store)
    h.put.mockClear()
    await h.persistence.load()
    h.persistence.schedule()
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS * 2)
    expect(h.put).not.toHaveBeenCalled()
  })

  it('does not save the untouched initial state', async () => {
    const h = await loaded(setup())
    h.persistence.schedule()
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS * 2)
    expect(h.put).not.toHaveBeenCalled()
    expect(await h.store.list()).toEqual([])
  })

  it('creates the entry of the first song on its first edit and opens it', async () => {
    const h = await loaded(setup())
    h.edit({ type: 'song/bpm', bpm: 100 })
    await h.persistence.flush()
    expect(h.put).toHaveBeenCalledWith(expect.objectContaining({ id: h.library.activeId() }), { activate: true })
    expect((await h.stored(h.library.activeId()!)).song.bpm).toBe(100)
    expect(await h.store.getActive()).toBe(h.library.activeId())
  })

  it('waits for the debounce delay and saves once for a burst of edits', async () => {
    const h = await loaded(setup())
    for (const bpm of [100, 110, 120]) {
      h.edit({ type: 'song/bpm', bpm })
      h.persistence.schedule()
      await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS - 100)
    }
    expect(h.put).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(100)
    expect(h.put).toHaveBeenCalledTimes(1)
    expect((await h.stored(h.library.activeId()!)).song.bpm).toBe(120)
  })

  it('saves the song and the draft with the current mix in one entry', async () => {
    const h = await loaded(setup())
    h.edit({ type: 'song/mix', mix: trackMix(1, 0.6) })
    h.persistence.schedule()
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
    const entry = await h.stored(h.library.activeId()!)
    expect(entry.song.mix.master).toBe(0.3)
    expect(entry.draft?.mix.master).toBe(0.3)
  })

  it('only writes the open song', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'other', false)
    const before = await h.store.get('other')
    h.edit({ type: 'song/bpm', bpm: 100 })
    await h.persistence.flush()
    expect(await h.store.get('other')).toEqual(before)
    expect(await h.store.list()).toHaveLength(2)
  })

  it('skips the write when nothing changed since the last save', async () => {
    const h = await loaded(setup())
    h.edit({ type: 'song/bpm', bpm: 100 })
    await h.persistence.flush()
    h.put.mockClear()
    await h.persistence.flush()
    expect(h.put).not.toHaveBeenCalled()
  })

  it('does not write twice for a save that is still in flight', async () => {
    const h = await loaded(setup())
    h.edit({ type: 'song/bpm', bpm: 100 })
    const first = h.persistence.flush()
    const second = h.persistence.flush()
    await Promise.all([first, second])
    expect(h.put).toHaveBeenCalledTimes(1)
  })

  it('tells the list when a save went through', async () => {
    const h = await loaded(setup())
    h.changed.mockClear()
    h.edit({ type: 'song/bpm', bpm: 100 })
    await h.persistence.flush()
    expect(h.changed).toHaveBeenCalledTimes(1)
  })

  it('saves right away when the page is hidden', async () => {
    const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' })
    vi.stubGlobal('document', doc)
    const h = setup()
    const stop = h.persistence.start()
    await h.persistence.load()
    h.edit({ type: 'song/bpm', bpm: 100 })
    h.persistence.schedule()
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(h.put).not.toHaveBeenCalled()
    doc.visibilityState = 'hidden'
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(h.put).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(0)
    expect((await h.stored(h.library.activeId()!)).song.bpm).toBe(100)
    stop()
  })

  it('saves right away on pagehide', async () => {
    const win = new EventTarget()
    vi.stubGlobal('addEventListener', win.addEventListener.bind(win))
    vi.stubGlobal('removeEventListener', win.removeEventListener.bind(win))
    const h = setup()
    const stop = h.persistence.start()
    await h.persistence.load()
    h.edit({ type: 'song/bpm', bpm: 70 })
    win.dispatchEvent(new Event('pagehide'))
    expect(h.put).toHaveBeenCalledTimes(1)
    await h.persistence.flush()
    stop()
    h.edit({ type: 'song/bpm', bpm: 71 })
    win.dispatchEvent(new Event('pagehide'))
    expect(h.put).toHaveBeenCalledTimes(1)
  })

  it('saves what is pending when it stops', async () => {
    const h = setup()
    const stop = h.persistence.start()
    await h.persistence.load()
    h.edit({ type: 'song/bpm', bpm: 95 })
    h.persistence.schedule()
    stop()
    expect(h.put).toHaveBeenCalledTimes(1)
    await h.persistence.flush()
    expect((await h.stored(h.library.activeId()!)).song.bpm).toBe(95)
  })

  it('reports a full storage, keeps the state and retries on the next save', async () => {
    const { store, control } = flaky(durable())
    const h = await loaded(setup({ store }))
    control.failWrites = quota()
    h.edit({ type: 'song/bpm', bpm: 100 })
    h.persistence.schedule()
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
    expect(h.report).toHaveBeenLastCalledWith('save', expect.stringMatching(/full.*export/i))
    expect(h.state.song.bpm).toBe(100)

    control.failWrites = null
    h.persistence.schedule()
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
    expect(h.report).toHaveBeenLastCalledWith('save', null)
    expect((await h.stored(h.library.activeId()!)).song.bpm).toBe(100)
  })

  it('reports any other write failure with what to do', async () => {
    const { store, control } = flaky(durable())
    const h = await loaded(setup({ store }))
    control.failWrites = new DOMException('Database closed', 'InvalidStateError')
    h.edit({ type: 'song/bpm', bpm: 100 })
    expect(await h.persistence.flush()).toEqual({ ok: false, error: expect.stringContaining('Database closed') })
    expect(h.report).toHaveBeenLastCalledWith('save', expect.stringContaining('Export'))
  })

  it('does not save before the library is loaded', async () => {
    const h = setup()
    h.edit({ type: 'song/bpm', bpm: 100 })
    expect(await h.persistence.flush()).toEqual({ ok: true })
    expect(h.put).not.toHaveBeenCalled()
  })
})

describe('a page that goes away', () => {
  const leave = () => {
    const win = new EventTarget()
    vi.stubGlobal('addEventListener', win.addEventListener.bind(win))
    vi.stubGlobal('removeEventListener', win.removeEventListener.bind(win))
    return () => win.dispatchEvent(new Event('pagehide'))
  }

  it('parks the write that is not confirmed in localStorage and drops it once the library has it', async () => {
    const pagehide = leave()
    const h = setup()
    const stop = h.persistence.start()
    await h.persistence.load()
    h.edit({ type: 'song/bpm', bpm: 70 })
    pagehide()
    const parked = JSON.parse(h.legacy!.data.get(PENDING_KEY)!)
    expect(parked).toMatchObject({ id: h.library.activeId(), song: { bpm: 70 } })
    await h.persistence.flush()
    expect(h.legacy!.data.has(PENDING_KEY)).toBe(false)
    stop()
  })

  it('parks what is in flight too, since the browser may drop it', async () => {
    const pagehide = leave()
    const h = setup()
    const stop = h.persistence.start()
    await h.persistence.load()
    h.edit({ type: 'song/bpm', bpm: 70 })
    void h.persistence.flush()
    pagehide()
    expect(h.legacy!.data.has(PENDING_KEY)).toBe(true)
    await h.persistence.flush()
    stop()
  })

  it('parks nothing when everything is saved, or when the library is only memory', async () => {
    const pagehide = leave()
    const saved = setup()
    const stop = saved.persistence.start()
    await saved.persistence.load()
    saved.edit({ type: 'song/bpm', bpm: 70 })
    await saved.persistence.flush()
    pagehide()
    expect(saved.legacy!.data.has(PENDING_KEY)).toBe(false)
    stop()

    const memory = setup({
      open: async () => {
        throw new Error('no indexedDB')
      },
    })
    const stopMemory = memory.persistence.start()
    await memory.persistence.load()
    memory.edit({ type: 'song/bpm', bpm: 71 })
    pagehide()
    expect(memory.legacy!.data.has(PENDING_KEY)).toBe(false)
    stopMemory()
  })

  it('moves a parked write into the library on the next load and opens it', async () => {
    const pagehide = leave()
    const first = setup()
    const stop = first.persistence.start()
    await first.persistence.load()
    first.edit({ type: 'song/bpm', bpm: 70 })
    pagehide()
    const parked = first.legacy!.data.get(PENDING_KEY)!
    stop()

    const next = setup()
    next.legacy!.data.set(PENDING_KEY, parked)
    await next.persistence.load()
    expect(next.state.song.bpm).toBe(70)
    expect(await next.store.list()).toHaveLength(1)
    expect(next.legacy!.data.has(PENDING_KEY)).toBe(false)
  })

  it('keeps the library entry when it is newer than the parked one', async () => {
    const h = setup()
    const song = songWith([[]], counter('p'))
    const entry = (bpm: number, updatedAt: number) =>
      encodeEntry({ id: 'x', song: { ...song, bpm }, draft: null, updatedAt })
    await h.store.put(entry(100, 2000), { activate: true })
    h.legacy!.data.set(PENDING_KEY, JSON.stringify(entry(60, 1000)))
    await h.persistence.load()
    expect(h.state.song.bpm).toBe(100)
    expect(h.legacy!.data.has(PENDING_KEY)).toBe(false)
  })

  it('drops a parked write that cannot be read', async () => {
    const h = setup()
    h.legacy!.data.set(PENDING_KEY, '{oops')
    await h.persistence.load()
    expect(h.legacy!.data.has(PENDING_KEY)).toBe(false)
    expect(await h.store.list()).toEqual([])
  })

  it('keeps a parked write that could not be moved, and says so', async () => {
    const { store, control } = flaky(durable())
    const h = setup({ store })
    const song = songWith([[]], counter('p'))
    h.legacy!.data.set(PENDING_KEY, JSON.stringify(encodeEntry({ id: 'x', song, draft: null, updatedAt: 1 })))
    control.failWrites = quota()
    await h.persistence.load()
    expect(h.legacy!.data.has(PENDING_KEY)).toBe(true)
    expect(h.report).toHaveBeenCalledWith('load', expect.stringContaining('old storage'))
  })

  it('leaves a parked write alone when the library is only memory', async () => {
    const h = setup({
      open: async () => {
        throw new Error('no indexedDB')
      },
    })
    h.legacy!.data.set(PENDING_KEY, '{}')
    await h.persistence.load()
    expect(h.legacy!.data.get(PENDING_KEY)).toBe('{}')
  })
})

describe('mix sync', () => {
  it('copies engine mix changes into the song', () => {
    const h = setup()
    const stop = h.persistence.start()
    setMaster({ master: 0.2 })
    setChannel('bass', { volume: 0.4 })
    setChannel(trackBus(2), { pan: 0.9 })
    expect(h.state.song.mix).toEqual(getMix())
    expect(h.state.song.mix.channels[trackBus(2)]?.pan).toBe(0.9)
    stop()
  })

  it('stops following the engine once stopped', () => {
    const h = setup()
    h.persistence.start()()
    setMaster({ master: 0.2 })
    expect(h.state.song.mix.master).toBe(1)
  })

  it('does not dispatch a mix change while loading', async () => {
    const h = setup()
    const stop = h.persistence.start()
    await seed(h.store)
    await h.persistence.load()
    expect(h.actions.map((a) => a.type)).toEqual(['workspace/load'])
    stop()
  })

  it('pushes the loaded song mix to the engine and keeps both equal', async () => {
    const h = setup()
    const stop = h.persistence.start()
    await seed(h.store)
    await h.persistence.load()
    expect(h.state.song.mix).toEqual(getMix())
    setMaster({ master: 0.9 })
    expect(h.state.song.mix.master).toBe(0.9)
    stop()
  })
})

describe('syncMix', () => {
  it('pushes a mix edited by the reducer into the engine', () => {
    const h = setup()
    h.persistence.start()
    const mix = trackMix(4, 0.7)
    h.persistence.syncMix(mix)
    expect(getMix().channels[trackBus(4)]?.volume).toBe(0.7)
    expect(getMix().master).toBe(0.3)
  })

  it('leaves the engine alone for the mix the state started with', () => {
    const h = setup()
    setMaster({ master: 0.2 })
    h.persistence.syncMix(h.state.song.mix)
    expect(getMix().master).toBe(0.2)
  })

  it('does not echo a mix the engine already has', () => {
    const h = setup()
    h.persistence.start()
    setMaster({ master: 0.2 })
    const before = h.actions.length
    h.persistence.syncMix(structuredClone(getMix()))
    expect(h.actions.length).toBe(before)
  })

  it('settles after a part copy: the reducer mix wins and the state follows the engine', () => {
    const h = setup()
    h.persistence.start()
    h.edit({ type: 'song/mix', mix: trackMix(4, 0.7) })
    h.persistence.syncMix(h.state.song.mix)
    expect(getMix()).toEqual(h.state.song.mix)
  })
})

describe('export', () => {
  it('serializes the current song under a file name taken from its name', async () => {
    const h = setup()
    h.edit({ type: 'song/bpm', bpm: 123 })
    const { blob, filename } = h.persistence.exportSong()
    expect(filename).toBe('untitled-song.json')
    expect(blob.type).toBe('application/json')
    const parsed = parseSong(await blob.text())
    expect(parsed.ok && parsed.song.bpm).toBe(123)
  })
})

describe('switching songs', () => {
  it('saves the edits of the open song first, then shows the other one', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'other', false)
    h.edit({ type: 'song/bpm', bpm: 111 })
    const mine = h.library.activeId()
    expect(mine).toBeNull()
    const result = await h.library.open('other')
    expect(result).toEqual({ ok: true, value: undefined })
    expect(h.library.activeId()).toBe('other')
    expect(h.state.song.name).toBe('Song other')
    expect(getMix().master).toBe(0.3)
    const list = await h.store.list()
    expect(list).toHaveLength(2)
    const saved = list.find((e) => e.id !== 'other')!
    expect((await h.stored(saved.id)).song.bpm).toBe(111)
    expect(await h.store.getActive()).toBe('other')
  })

  it('comes back to the edits that were saved on the way out', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'other', false)
    h.edit({ type: 'song/bpm', bpm: 111 })
    await h.persistence.flush()
    const mine = h.library.activeId()!
    await h.library.open('other')
    await h.library.open(mine)
    expect(h.state.song.bpm).toBe(111)
  })

  it('keeps the unsaved scene of a song when leaving it', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'other', false)
    h.edit({ type: 'module/add', module: 'drone' })
    const draft = h.state.editor.draft
    await h.library.open('other')
    const mine = (await h.store.list()).find((e) => e.id !== 'other')!
    await h.library.open(mine.id)
    expect(h.state.editor.draft).toEqual(draft)
  })

  it('aborts with an error when saving the open song fails', async () => {
    const { store, control } = flaky(durable())
    const h = await loaded(setup({ store }))
    await seed(store, 'other', false)
    h.edit({ type: 'song/bpm', bpm: 111 })
    const before = h.state
    control.failWrites = quota()
    const result = await h.library.open('other')
    expect(result).toEqual({ ok: false, error: expect.stringContaining('full') })
    expect(h.state).toBe(before)
    expect(h.library.activeId()).not.toBe('other')
    expect(h.report).toHaveBeenLastCalledWith('save', expect.stringContaining('full'))
  })

  it('does nothing for the song that is already open', async () => {
    const h = await loaded(setup())
    await seed(h.store)
    await h.persistence.load()
    h.actions.length = 0
    expect((await h.library.open('saved')).ok).toBe(true)
    expect(h.actions).toEqual([])
  })

  it('reports a song that is gone or unreadable and keeps the state', async () => {
    const h = await loaded(setup())
    const before = h.state
    expect(await h.library.open('nope')).toEqual({ ok: false, error: expect.stringContaining('no longer') })
    await h.store.put({ ...encodeEntry({ id: 'bad', song: songWith([[]]), draft: null, updatedAt: 1 }), song: 1 })
    expect((await h.library.open('bad')).ok).toBe(false)
    expect(h.state).toBe(before)
  })

  it('does not write the old song into the new entry while the state has not caught up', async () => {
    const h = setup({ lag: true })
    await h.persistence.load()
    await seed(h.store, 'other', false)
    h.edit({ type: 'song/bpm', bpm: 111 })
    h.apply()
    await h.library.open('other')
    const before = JSON.stringify(await h.store.get('other'))
    h.put.mockClear()
    await h.persistence.flush()
    expect(h.put).not.toHaveBeenCalled()
    h.apply()
    expect(h.state.song.name).toBe('Song other')
    await h.persistence.flush()
    expect(h.put).not.toHaveBeenCalled()
    expect(JSON.stringify(await h.store.get('other'))).toBe(before)
  })

  it('clears the session solo', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'other', false)
    setSolo('bass', true)
    await h.library.open('other')
    expect(getSolo().size).toBe(0)
  })

  it('refuses while the library is still loading', async () => {
    const h = setup()
    expect(await h.library.open('x')).toEqual({ ok: false, error: expect.stringContaining('loading') })
  })
})

describe('adding songs', () => {
  const demo = () => {
    const song = songWith([[1], [2]], counter('demo'))
    song.name = 'Demo (copy)'
    return song
  }

  it('adds a song as a new entry, opens it and leaves the others untouched', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'mine')
    await h.persistence.load()
    const before = JSON.stringify(await h.store.get('mine'))
    expect((await h.library.addSong(demo())).ok).toBe(true)
    expect(await h.names()).toEqual(expect.arrayContaining(['Song mine', 'Demo (copy)']))
    expect(h.state.song.name).toBe('Demo (copy)')
    expect(h.state.editor.partId).toBe(h.state.song.parts[0].id)
    expect(h.library.activeId()).not.toBe('mine')
    expect(JSON.stringify(await h.store.get('mine'))).toBe(before)
    expect(await h.store.getActive()).toBe(h.library.activeId())
  })

  it('gives a second copy of the same demo its own entry', async () => {
    const h = await loaded(setup())
    await h.library.addSong(demo())
    const first = h.library.activeId()
    h.edit({ type: 'song/bpm', bpm: 150 })
    await h.library.addSong(demo())
    expect(h.library.activeId()).not.toBe(first)
    expect(h.state.song.bpm).toBe(demo().bpm)
    expect(await h.names()).toEqual(['Demo (copy)', 'Demo (copy)'])
    expect((await h.stored(first!)).song.bpm).toBe(150)
  })

  it('saves the song it leaves, edits included', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'mine')
    await h.persistence.load()
    h.edit({ type: 'song/bpm', bpm: 66 })
    await h.library.addSong(demo())
    expect((await h.stored('mine')).song.bpm).toBe(66)
  })

  it('aborts and keeps the song when it cannot be saved first', async () => {
    const { store, control } = flaky(durable())
    const h = await loaded(setup({ store }))
    h.edit({ type: 'song/bpm', bpm: 66 })
    const before = h.state
    control.failWrites = quota()
    expect((await h.library.addSong(demo())).ok).toBe(false)
    expect(h.state).toBe(before)
    control.failWrites = null
    expect(await store.list()).toEqual([])
  })

  it('reports a full storage when the entry itself does not fit', async () => {
    const { store, control } = flaky(durable())
    const h = await loaded(setup({ store }))
    control.failWrites = quota()
    const result = await h.library.addSong(demo())
    expect(result).toEqual({ ok: false, error: expect.stringContaining('full') })
    expect(h.state.song.name).toBe('Untitled song')
  })

  it('writes the scene of the new entry soon after it opens', async () => {
    const h = await loaded(setup())
    await h.library.addSong(demo())
    expect((await h.stored(h.library.activeId()!)).draft).toBeNull()
    await h.persistence.flush()
    expect((await h.stored(h.library.activeId()!)).draft?.partId).toBe(h.state.song.parts[0].id)
  })

  it('creates a blank song with a fresh scene', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'mine')
    await h.persistence.load()
    expect((await h.library.create()).ok).toBe(true)
    expect(h.state.song.name).toBe('Untitled song')
    expect(h.state.song.parts).toEqual([])
    expect(h.state.editor.partId).toBeNull()
    expect(await h.store.list()).toHaveLength(2)
  })
})

describe('duplicate and rename', () => {
  it('duplicates the open song with its unsaved edits under a new name', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'mine')
    await h.persistence.load()
    h.edit({ type: 'song/bpm', bpm: 77 })
    const result = await h.library.duplicate('mine')
    expect(result.ok).toBe(true)
    const copy = (await h.store.list()).find((e) => e.id !== 'mine')!
    expect(copy.name).toBe('Song mine (copy)')
    const entry = await h.stored(copy.id)
    expect(entry.song.bpm).toBe(77)
    expect(entry.draft).not.toBeNull()
    expect(entry.song.id).not.toBe(h.state.song.id)
    expect(h.library.activeId()).toBe('mine')
  })

  it('duplicates a song that is not open', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'other', false)
    await h.library.duplicate('other')
    expect(await h.names()).toEqual(expect.arrayContaining(['Song other', 'Song other (copy)']))
  })

  it('renames a song that is not open and keeps its date', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'other', false)
    await h.library.rename('other', '  Better name ')
    expect(await h.store.list()).toEqual([{ id: 'other', name: 'Better name', updatedAt: 500 }])
    expect((await h.stored('other')).draft).not.toBeNull()
  })

  it('keeps the name when the new one is blank', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'other', false)
    await h.library.rename('other', '   ')
    expect(await h.names()).toEqual(['Song other'])
  })

  it('renames the open song through the editor, so it is saved with the rest', async () => {
    const h = await loaded(setup())
    await seed(h.store)
    await h.persistence.load()
    await h.library.rename('saved', 'Renamed')
    expect(h.state.song.name).toBe('Renamed')
    await h.persistence.flush()
    expect(await h.names()).toEqual(['Renamed'])
  })

  it('reports a rename or a duplicate that cannot be written', async () => {
    const { store, control } = flaky(durable())
    const h = await loaded(setup({ store }))
    await seed(store, 'other', false)
    control.failWrites = quota()
    expect((await h.library.rename('other', 'X')).ok).toBe(false)
    expect((await h.library.duplicate('other')).ok).toBe(false)
    expect(await h.names()).toEqual(['Song other'])
  })
})

describe('remove', () => {
  it('removes a song that is not open', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'other', false)
    await seed(h.store, 'mine')
    await h.persistence.load()
    expect((await h.library.remove('other')).ok).toBe(true)
    expect((await h.store.list()).map((e) => e.id)).toEqual(['mine'])
    expect(h.library.activeId()).toBe('mine')
  })

  it('opens the next song when the open one is removed, and does not save the removed one back', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'next', false)
    await seed(h.store, 'mine')
    await h.persistence.load()
    h.edit({ type: 'song/bpm', bpm: 77 })
    h.persistence.schedule()
    await h.library.remove('mine')
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS * 2)
    expect((await h.store.list()).map((e) => e.id)).toEqual(['next'])
    expect(h.library.activeId()).toBe('next')
    expect(h.state.song.name).toBe('Song next')
    expect(await h.store.getActive()).toBe('next')
  })

  it('leaves a blank workspace when the last song is removed', async () => {
    const h = await loaded(setup())
    await seed(h.store)
    await h.persistence.load()
    await h.library.remove('saved')
    expect(await h.store.list()).toEqual([])
    expect(h.library.activeId()).toBeNull()
    expect(h.state.song.name).toBe('Untitled song')
    expect(h.state.song.parts).toEqual([])
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS * 2)
    expect(await h.store.list()).toEqual([])
    h.edit({ type: 'song/bpm', bpm: 90 + 1 })
    await h.persistence.flush()
    expect(await h.store.list()).toHaveLength(1)
  })

  it('keeps everything when the removal fails', async () => {
    const { store, control } = flaky(durable())
    const h = await loaded(setup({ store }))
    await seed(store)
    await h.persistence.load()
    control.failWrites = quota()
    expect((await h.library.remove('saved')).ok).toBe(false)
    control.failWrites = null
    expect(await store.list()).toHaveLength(1)
    expect(h.library.activeId()).toBe('saved')
    h.edit({ type: 'song/bpm', bpm: 91 })
    await h.persistence.flush()
    expect((await h.stored('saved')).song.bpm).toBe(91)
  })
})

describe('import and export of the library', () => {
  const song = (name: string) => ({ ...songWith([[1]], counter(name)), name })

  it('adds a single song file and opens it, replacing nothing', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'mine')
    await h.persistence.load()
    const result = await h.library.addFile(serializeSong(song('Imported')))
    expect(result).toEqual({ ok: true, value: { added: 1, skipped: [] } })
    expect(h.state.song.name).toBe('Imported')
    expect(await h.names()).toEqual(expect.arrayContaining(['Song mine', 'Imported']))
  })

  it('adds every song of a library file and stays on the open song', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'mine')
    await h.persistence.load()
    const result = await h.library.addFile(serializeLibrary([song('One'), song('Two')]))
    expect(result).toEqual({ ok: true, value: { added: 2, skipped: [] } })
    expect(h.library.activeId()).toBe('mine')
    expect(await h.names()).toHaveLength(3)
  })

  it('adds the valid songs of a library file and tells which were skipped', async () => {
    const h = await loaded(setup())
    const text = JSON.stringify({ format: 'music-generator-library', version: 1, songs: [{ nope: 1 }, song('Fine')] })
    const result = await h.library.addFile(text)
    expect(result).toEqual({ ok: true, value: { added: 1, skipped: [expect.stringContaining('Song 1')] } })
  })

  it('rejects a file that is not a song and keeps the state', async () => {
    const h = await loaded(setup())
    const before = h.state
    expect(await h.library.addFile('{"nope"')).toEqual({ ok: false, error: expect.stringContaining('JSON') })
    expect(h.state).toBe(before)
    expect(await h.store.list()).toEqual([])
  })

  it('exports every song, the open one with its unsaved edits', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'other', false)
    await seed(h.store, 'mine')
    await h.persistence.load()
    h.edit({ type: 'song/bpm', bpm: 123 })
    const result = await h.library.exportAll()
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.file.filename).toBe('music-generator-library.json')
    expect(result.value.skipped).toBe(0)
    const parsed = parseImport(await result.value.file.blob.text())
    expect(parsed.ok && parsed.songs.map((s) => [s.name, s.bpm])).toEqual([
      ['Song mine', 123],
      ['Song other', expect.any(Number)],
    ])
  })

  it('leaves out the songs that cannot be read and says how many', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'fine')
    await h.store.put({ ...encodeEntry({ id: 'bad', song: songWith([[]]), draft: null, updatedAt: 1 }), song: 1 })
    await h.persistence.load()
    const result = await h.library.exportAll()
    expect(result.ok && result.value.skipped).toBe(1)
  })

  it('exports a library that imports back as the same songs', async () => {
    const h = await loaded(setup())
    await seed(h.store, 'a', false)
    await seed(h.store, 'b')
    await h.persistence.load()
    const exported = await h.library.exportAll()
    if (!exported.ok) throw new Error(exported.error)
    const next = await loaded(setup())
    const result = await next.library.addFile(await exported.value.file.blob.text())
    expect(result).toMatchObject({ ok: true, value: { added: 2 } })
    expect((await next.names()).sort()).toEqual(['Song a', 'Song b'])
  })
})

describe('library list', () => {
  it('is empty until the library is loaded', async () => {
    const h = setup()
    expect(await h.library.list()).toEqual([])
    expect(h.library.persistent()).toBe(true)
  })

  it('tells the list when a song was added, renamed or removed', async () => {
    const h = await loaded(setup())
    h.changed.mockClear()
    await h.library.create()
    await h.library.duplicate(h.library.activeId()!)
    await h.library.remove((await h.store.list())[0].id)
    expect(h.changed.mock.calls.length).toBeGreaterThanOrEqual(3)
  })
})

// Keeps the serialized fixtures honest: a song is the same object after a trip through the library.
describe('round trip', () => {
  it('shows the song that was saved, mix and draft included', async () => {
    const h = await loaded(setup())
    const song: Song = songWith([[1], [2]], counter('rt'))
    await h.library.addSong(song)
    h.edit({ type: 'song/bpm', bpm: 101 })
    await h.persistence.flush()
    const next = setup({ store: h.store })
    await next.persistence.load()
    expect(next.state.song.bpm).toBe(101)
    expect(next.state.song.parts).toEqual(song.parts)
  })
})
