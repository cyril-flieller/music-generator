// @vitest-environment jsdom
import { act, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DEFAULT_MIX } from '../audio'
import { usePrefs } from '../hooks/usePrefs'
import { initHistory } from '../song/history'
import { fullScene, counter, songWith } from '../song/fixtures'
import { initEditor } from '../song/reducer'
import { serializeSong } from '../song/serialization'
import { draftBody, songBody } from '../song/entry'
import { DRAFT_KEY, SONG_KEY } from '../song/storage'
import { saveDraft, saveSong } from '../test/legacyStorage'
import { renderUi } from '../test/dom'
import { FakeStorage } from '../test/fakeStorage'
import {
  DEFAULT_PREFS,
  PREFS_FORMAT,
  PREFS_KEY,
  PREFS_VERSION,
  createPrefsStore,
  parsePrefs,
  prefsStore,
} from './prefs'

const stored = (storage: FakeStorage) => JSON.parse(storage.data.get(PREFS_KEY)!)

describe('display preferences', () => {
  it('start on the system theme and keep a chosen one on this device', () => {
    const storage = new FakeStorage()
    expect(createPrefsStore(storage).get().theme).toBe('auto')
    createPrefsStore(storage).set({ theme: 'dark' })
    expect(createPrefsStore(storage).get()).toEqual({ noteColors: 'chord', theme: 'dark', rollView: 'roll' })
  })

  it('ignore a theme that is not one of the three', () => {
    const text = JSON.stringify({ format: PREFS_FORMAT, version: 1, prefs: { noteColors: 'key', theme: 'sepia' } })
    expect(parsePrefs(text)).toEqual({ noteColors: 'key', theme: 'auto', rollView: 'roll' })
  })

  it('start on the roll for the piano roll tracks, keep a chosen view on this device, and ignore any other value', () => {
    const storage = new FakeStorage()
    expect(createPrefsStore(storage).get().rollView).toBe('roll')
    createPrefsStore(storage).set({ rollView: 'notes' })
    expect(stored(storage).prefs.rollView).toBe('notes')
    expect(createPrefsStore(storage).get().rollView).toBe('notes')
    const text = JSON.stringify({ format: PREFS_FORMAT, version: 1, prefs: { noteColors: 'key', rollView: 'grid' } })
    expect(parsePrefs(text)).toEqual({ noteColors: 'key', theme: 'auto', rollView: 'roll' })
  })

  it('start on By chord', () => {
    expect(createPrefsStore(new FakeStorage()).get()).toEqual({ noteColors: 'chord', theme: 'auto', rollView: 'roll' })
    expect(DEFAULT_PREFS.noteColors).toBe('chord')
  })

  it('are saved under their own versioned key and come back after a reload', () => {
    const storage = new FakeStorage()
    createPrefsStore(storage).set({ noteColors: 'key' })
    expect(stored(storage)).toEqual({
      format: PREFS_FORMAT,
      version: PREFS_VERSION,
      prefs: { noteColors: 'key', theme: 'auto', rollView: 'roll' },
    })
    expect(createPrefsStore(storage).get()).toEqual({ noteColors: 'key', theme: 'auto', rollView: 'roll' })
  })

  it('tell their listeners once per change, and not when nothing changes', () => {
    const store = createPrefsStore(new FakeStorage())
    let calls = 0
    const stop = store.subscribe(() => calls++)
    store.set({ noteColors: 'key' })
    store.set({ noteColors: 'key' })
    store.set({ noteColors: 'chord' })
    stop()
    store.set({ noteColors: 'key' })
    expect(calls).toBe(2)
  })

  it.each([
    ['text that is not JSON', 'nope'],
    ['an array', '[1]'],
    ['another format', JSON.stringify({ format: 'other', version: 1, prefs: { noteColors: 'key' } })],
    [
      'a newer version',
      JSON.stringify({ format: PREFS_FORMAT, version: PREFS_VERSION + 1, prefs: { noteColors: 'key' } }),
    ],
    ['no version', JSON.stringify({ format: PREFS_FORMAT, prefs: { noteColors: 'key' } })],
    ['an unknown value', JSON.stringify({ format: PREFS_FORMAT, version: 1, prefs: { noteColors: 'rainbow' } })],
    ['a wrong type', JSON.stringify({ format: PREFS_FORMAT, version: 1, prefs: { noteColors: 3 } })],
    ['no prefs', JSON.stringify({ format: PREFS_FORMAT, version: 1 })],
  ])('fall back to the defaults on %s', (_, text) => {
    expect(parsePrefs(text)).toEqual(DEFAULT_PREFS)
    const storage = new FakeStorage()
    storage.data.set(PREFS_KEY, text)
    expect(createPrefsStore(storage).get()).toEqual(DEFAULT_PREFS)
  })

  it('work for the session when the browser storage is missing, blocked or full', () => {
    const missing = createPrefsStore(null)
    missing.set({ noteColors: 'key' })
    expect(missing.get().noteColors).toBe('key')

    const blocked = new FakeStorage()
    blocked.failReads = new Error('denied')
    expect(createPrefsStore(blocked).get()).toEqual(DEFAULT_PREFS)

    const full = new FakeStorage()
    full.failWrites = new Error('quota')
    const store = createPrefsStore(full)
    store.set({ noteColors: 'key' })
    expect(store.get().noteColors).toBe('key')
    expect(full.data.size).toBe(0)
  })

  it('stay out of the song, the draft, the export and the undo history', () => {
    const storage = new FakeStorage()
    const song = songWith([[1], [2]])
    const editor = { draft: fullScene(counter('d')), partId: null }
    const history = initHistory(initEditor(undefined, counter('h')))
    saveSong(song, storage, 1)
    saveDraft(editor, DEFAULT_MIX, storage, 1)
    const before = {
      song: storage.data.get(SONG_KEY),
      draft: storage.data.get(DRAFT_KEY),
      body: songBody(song),
      draftBody: draftBody(editor, DEFAULT_MIX),
      exported: serializeSong(song),
      history: JSON.stringify(history),
    }

    createPrefsStore(storage).set({ noteColors: 'key' })

    expect([...storage.data.keys()].sort()).toEqual([DRAFT_KEY, PREFS_KEY, SONG_KEY].sort())
    expect(storage.data.get(SONG_KEY)).toBe(before.song)
    expect(storage.data.get(DRAFT_KEY)).toBe(before.draft)
    expect(songBody(song)).toBe(before.body)
    expect(draftBody(editor, DEFAULT_MIX)).toBe(before.draftBody)
    expect(serializeSong(song)).toBe(before.exported)
    expect(JSON.stringify(history)).toBe(before.history)
    expect(history.past).toHaveLength(0)
    expect(JSON.stringify(song)).not.toContain('noteColors')
    expect(JSON.stringify(song)).not.toContain('rollView')
  })
})

function Reader() {
  const { noteColors, set } = usePrefs()
  return (
    <button type="button" onClick={() => set({ noteColors: noteColors === 'chord' ? 'key' : 'chord' })}>
      {noteColors}
    </button>
  )
}

describe('usePrefs', () => {
  it('re-renders its readers when the shared preference changes', () => {
    renderUi(<Reader />)
    const initial = prefsStore().get().noteColors
    expect(screen.getByRole('button').textContent).toBe(initial)
    act(() => prefsStore().set({ noteColors: initial === 'chord' ? 'key' : 'chord' }))
    expect(screen.getByRole('button').textContent).not.toBe(initial)
    act(() => prefsStore().set({ noteColors: initial }))
    expect(screen.getByRole('button').textContent).toBe(initial)
  })
})
