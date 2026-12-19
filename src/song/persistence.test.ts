import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_MIX, getMix, getSolo, resetMix, setChannel, setMaster, setSolo, trackBus } from '../audio'
import { FakeStorage } from '../test/fakeStorage'
import type { Action } from './actions'
import { SAVE_DELAY_MS, createPersistence, type ErrorSource } from './persistence'
import { initEditor, reducer, type EditorState } from './reducer'
import { counter, fullScene, songWith } from './fixtures'
import { parseSong, serializeSong } from './serialization'
import { DRAFT_KEY, SONG_KEY, STORE_VERSION, saveDraft, saveSong } from './storage'

const randomStart = () => undefined

function setup() {
  const storage = new FakeStorage()
  let state: EditorState = initEditor(randomStart(), counter('init'))
  const actions: Action[] = []
  const dispatch = (a: Action) => {
    actions.push(a)
    state = reducer(state, a)
  }
  const report = vi.fn<(source: ErrorSource, message: string | null) => void>()
  const persistence = createPersistence({
    getState: () => state,
    dispatch,
    report,
    storage: () => storage,
    now: () => 1000,
  })
  const setItem = vi.spyOn(storage, 'setItem')
  return {
    storage,
    persistence,
    report,
    actions,
    setItem,
    get state() {
      return state
    },
    edit: (a: Action) => dispatch(a),
  }
}

const trackMix = (id: number, volume: number) => {
  const mix = structuredClone(DEFAULT_MIX)
  mix.master = 0.3
  mix.channels[trackBus(id)] = { ...mix.channels.melody, volume }
  return mix
}

// A stored workspace: a two part song and a draft linked to the second part.
function seed(storage: FakeStorage) {
  const song = songWith([[1], [2]], counter('s'))
  song.mix = { ...song.mix, master: 0.3 }
  const [first, second] = song.parts
  const draft = song.scenes[second.sceneId]
  const mix = { ...song.mix }
  saveSong(song, storage)
  saveDraft({ draft, partId: second.id }, mix, storage)
  return { song, draft, first, second, mix }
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
  it('replaces the song and the draft with the stored ones', () => {
    const h = setup()
    const { song, draft, second } = seed(h.storage)
    h.persistence.load()
    expect(h.state.song.id).toBe(song.id)
    expect(h.state.song.parts).toEqual(song.parts)
    expect(h.state.editor.draft).toEqual(draft)
    expect(h.state.editor.partId).toBe(second.id)
    expect(h.report).toHaveBeenCalledWith('load', null)
  })

  it('pushes the stored mix into the engine, track channels included', () => {
    const h = setup()
    const { song } = seed(h.storage)
    h.persistence.load()
    expect(getMix().master).toBe(0.3)
    expect(getMix().channels[trackBus(1)]).toEqual(song.mix.channels[trackBus(1)])
    expect(getMix().channels[trackBus(2)]).toEqual(song.mix.channels[trackBus(2)])
    expect(h.state.song.mix).toEqual(getMix())
  })

  it('clears the session solo', () => {
    const h = setup()
    seed(h.storage)
    setSolo('bass', true)
    h.persistence.load()
    expect(getSolo().size).toBe(0)
  })

  it('keeps the channels of the draft tracks that no song scene owns', () => {
    const h = setup()
    const song = songWith([[1]], counter('s'))
    const draft = fullScene(counter('d'), [5])
    saveSong(song, h.storage)
    saveDraft({ draft, partId: null }, trackMix(5, 0.8), h.storage)
    h.persistence.load()
    expect(getMix().channels[trackBus(5)]?.volume).toBe(0.8)
    expect(getMix().channels[trackBus(1)]).toBeDefined()
    expect(h.state.editor.partId).toBeNull()
  })

  it('does nothing when the storage is empty', () => {
    const h = setup()
    const before = h.state
    h.persistence.load()
    expect(h.state).toBe(before)
    expect(h.actions).toEqual([])
    expect(h.report).toHaveBeenCalledWith('load', null)
  })

  it('ignores corrupt data, keeps the state and reports it', () => {
    const h = setup()
    const before = h.state
    h.storage.data.set(SONG_KEY, '{oops')
    h.storage.data.set(DRAFT_KEY, '[]')
    h.persistence.load()
    expect(h.state).toBe(before)
    expect(h.report).toHaveBeenCalledWith('load', expect.stringContaining('corrupted'))
  })

  it('rejects stored data from a newer version', () => {
    const h = setup()
    const before = h.state
    seed(h.storage)
    for (const key of [SONG_KEY, DRAFT_KEY]) {
      const raw = JSON.parse(h.storage.data.get(key)!)
      h.storage.data.set(key, JSON.stringify({ ...raw, version: STORE_VERSION + 1 }))
    }
    h.persistence.load()
    expect(h.state).toBe(before)
    expect(h.report).toHaveBeenCalledWith('load', expect.stringContaining('newer version'))
  })

  it('still loads the draft when only the song is invalid', () => {
    const h = setup()
    const { draft } = seed(h.storage)
    h.storage.data.set(SONG_KEY, 'nope')
    h.persistence.load()
    expect(h.state.editor.draft).toEqual(draft)
    expect(h.state.editor.partId).toBeNull()
    expect(h.report).toHaveBeenCalledWith('load', expect.any(String))
  })

  it('does not overwrite stored data that was ignored until something changes', () => {
    const h = setup()
    h.storage.data.set(SONG_KEY, '{oops')
    h.persistence.load()
    h.persistence.schedule()
    vi.advanceTimersByTime(SAVE_DELAY_MS * 2)
    expect(h.setItem).not.toHaveBeenCalled()
    h.edit({ type: 'song/bpm', bpm: 100 })
    h.persistence.schedule()
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect(JSON.parse(h.storage.data.get(SONG_KEY)!).song.bpm).toBe(100)
  })
})

describe('melody options', () => {
  it('survive a save and a load, in the draft and in the saved part', () => {
    const h = setup()
    h.persistence.load()
    h.edit({ type: 'module/add', module: 'melody' })
    h.edit({ type: 'melody/options', patch: { rate: 'swing', sound: 'flute', stringSets: [1, 3] } })
    h.edit({ type: 'part/saveAsPart', name: 'A', ids: { scene: 'scene-a', part: 'part-a' } })
    h.edit({ type: 'melody/options', patch: { penta: true } })
    h.persistence.flush()

    const next = setup()
    for (const [key, value] of h.storage.data) next.storage.data.set(key, value)
    next.persistence.load()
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
  it('does not save what was just loaded', () => {
    const h = setup()
    seed(h.storage)
    h.setItem.mockClear()
    h.persistence.load()
    h.persistence.schedule()
    vi.advanceTimersByTime(SAVE_DELAY_MS * 2)
    expect(h.setItem).not.toHaveBeenCalled()
  })

  it('does not save the untouched initial state', () => {
    const h = setup()
    h.persistence.load()
    h.persistence.schedule()
    vi.advanceTimersByTime(SAVE_DELAY_MS * 2)
    expect(h.setItem).not.toHaveBeenCalled()
  })

  it('waits for the debounce delay and saves once for a burst of edits', () => {
    const h = setup()
    h.persistence.load()
    for (const bpm of [100, 110, 120]) {
      h.edit({ type: 'song/bpm', bpm })
      h.persistence.schedule()
      vi.advanceTimersByTime(SAVE_DELAY_MS - 100)
    }
    expect(h.setItem).not.toHaveBeenCalled()
    vi.advanceTimersByTime(100)
    expect(h.setItem.mock.calls.filter(([key]) => key === SONG_KEY)).toHaveLength(1)
    expect(JSON.parse(h.storage.data.get(SONG_KEY)!).song.bpm).toBe(120)
  })

  it('saves the song and the draft with the current mix', () => {
    const h = setup()
    h.persistence.load()
    h.edit({ type: 'song/mix', mix: trackMix(1, 0.6) })
    h.persistence.schedule()
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect(JSON.parse(h.storage.data.get(SONG_KEY)!).song.mix.master).toBe(0.3)
    expect(JSON.parse(h.storage.data.get(DRAFT_KEY)!).mix.master).toBe(0.3)
  })

  it('skips the write when nothing changed since the last save', () => {
    const h = setup()
    h.persistence.load()
    h.edit({ type: 'song/bpm', bpm: 100 })
    h.persistence.flush()
    h.setItem.mockClear()
    h.persistence.flush()
    expect(h.setItem).not.toHaveBeenCalled()
  })

  it('drops the pending save of an import and saves the imported song instead', () => {
    const h = setup()
    h.persistence.load()
    h.edit({ type: 'song/bpm', bpm: 100 })
    h.persistence.schedule()
    h.persistence.importSong(serializeSong(songWith([[]], counter('i'))))
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect(h.setItem).not.toHaveBeenCalled()
    h.persistence.schedule()
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    const written = JSON.parse(h.storage.data.get(SONG_KEY)!).song
    expect(written.id).toBe(h.state.song.id)
  })

  it('saves right away when the page is hidden', () => {
    const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' })
    vi.stubGlobal('document', doc)
    const h = setup()
    const stop = h.persistence.start()
    h.persistence.load()
    h.edit({ type: 'song/bpm', bpm: 100 })
    h.persistence.schedule()
    doc.visibilityState = 'visible'
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(h.setItem).not.toHaveBeenCalled()
    doc.visibilityState = 'hidden'
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(JSON.parse(h.storage.data.get(SONG_KEY)!).song.bpm).toBe(100)
    stop()
  })

  it('saves right away on pagehide', () => {
    const win = new EventTarget()
    vi.stubGlobal('addEventListener', win.addEventListener.bind(win))
    vi.stubGlobal('removeEventListener', win.removeEventListener.bind(win))
    const h = setup()
    const stop = h.persistence.start()
    h.persistence.load()
    h.edit({ type: 'song/bpm', bpm: 70 })
    win.dispatchEvent(new Event('pagehide'))
    expect(JSON.parse(h.storage.data.get(SONG_KEY)!).song.bpm).toBe(70)
    stop()
    h.edit({ type: 'song/bpm', bpm: 71 })
    win.dispatchEvent(new Event('pagehide'))
    expect(JSON.parse(h.storage.data.get(SONG_KEY)!).song.bpm).toBe(70)
  })

  it('saves what is pending when it stops', () => {
    const h = setup()
    const stop = h.persistence.start()
    h.persistence.load()
    h.edit({ type: 'song/bpm', bpm: 90 + 5 })
    h.persistence.schedule()
    stop()
    expect(JSON.parse(h.storage.data.get(SONG_KEY)!).song.bpm).toBe(95)
  })

  it('reports a quota error, keeps the state and retries on the next save', () => {
    const h = setup()
    h.persistence.load()
    h.storage.failWrites = new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    h.edit({ type: 'song/bpm', bpm: 100 })
    h.persistence.schedule()
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect(h.report).toHaveBeenLastCalledWith('save', expect.stringContaining('quota'))
    expect(h.state.song.bpm).toBe(100)

    h.storage.failWrites = null
    h.persistence.schedule()
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect(h.report).toHaveBeenLastCalledWith('save', null)
    expect(JSON.parse(h.storage.data.get(SONG_KEY)!).song.bpm).toBe(100)
  })

  it('reports an unavailable storage on the first save', () => {
    const h = setup()
    const persistence = createPersistence({
      getState: () => h.state,
      dispatch: () => {},
      report: h.report,
      storage: () => null,
    })
    persistence.load()
    h.edit({ type: 'song/bpm', bpm: 100 })
    persistence.flush()
    expect(h.report).toHaveBeenLastCalledWith('save', expect.stringContaining('not available'))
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

  it('does not dispatch a mix change while loading', () => {
    const h = setup()
    const stop = h.persistence.start()
    seed(h.storage)
    h.persistence.load()
    expect(h.actions.map((a) => a.type)).toEqual(['workspace/load'])
    stop()
  })

  it('pushes the loaded song mix to the engine and keeps both equal', () => {
    const h = setup()
    const stop = h.persistence.start()
    seed(h.storage)
    h.persistence.load()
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

describe('import', () => {
  const file = () => {
    const song = songWith([[1], [2]], counter('f'))
    song.name = 'Imported'
    song.mix = { ...song.mix, master: 0.45 }
    return { song, text: serializeSong(song) }
  }

  it('clears the session solo', () => {
    const h = setup()
    setSolo('bass', true)
    h.persistence.importSong(file().text)
    expect(getSolo().size).toBe(0)
  })

  it('replaces the state, links the first part and sets the engine mix', () => {
    const h = setup()
    const { song, text } = file()
    const result = h.persistence.importSong(text)
    expect(result).toEqual({ ok: true, song: expect.objectContaining({ id: song.id }) })
    expect(h.state.song.name).toBe('Imported')
    expect(h.state.editor.partId).toBe(song.parts[0].id)
    expect(h.state.editor.draft).toEqual(song.scenes[song.parts[0].sceneId])
    expect(getMix().master).toBe(0.45)
    expect(h.state.song.mix).toEqual(getMix())
    expect(h.report).toHaveBeenLastCalledWith('import', null)
  })

  it('keeps the state and the engine mix on invalid JSON', () => {
    const h = setup()
    setMaster({ master: 0.6 })
    const before = h.state
    const result = h.persistence.importSong('{"nope"')
    expect(result).toEqual({ ok: false, error: expect.stringContaining('JSON') })
    expect(h.state).toBe(before)
    expect(getMix().master).toBe(0.6)
    expect(h.report).toHaveBeenLastCalledWith('import', expect.stringContaining('JSON'))
  })

  it('keeps the state on a song that fails validation', () => {
    const h = setup()
    const before = h.state
    const { song } = file()
    const result = h.persistence.importSong(JSON.stringify({ ...song, parts: 'x' }))
    expect(result.ok).toBe(false)
    expect(h.state).toBe(before)
  })

  it('keeps the state on a song from a newer version', () => {
    const h = setup()
    const before = h.state
    const { song } = file()
    const result = h.persistence.importSong(JSON.stringify({ ...song, version: 99 }))
    expect(result).toEqual({ ok: false, error: expect.stringContaining('newer version') })
    expect(h.state).toBe(before)
  })

  it('keeps the draft, and the channels of its tracks, when the song has no part', () => {
    const h = setup()
    h.edit({ type: 'tracks/add', notes: [], sound: 'lead' })
    const id = h.state.editor.draft.tracks[0].id
    setChannel(trackBus(id), { volume: 0.33 })
    const draft = h.state.editor.draft
    const empty = songWith([], counter('e'))
    expect(h.persistence.importSong(serializeSong(empty)).ok).toBe(true)
    expect(h.state.editor.draft).toBe(draft)
    expect(h.state.editor.partId).toBeNull()
    expect(getMix().channels[trackBus(id)]?.volume).toBe(0.33)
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
