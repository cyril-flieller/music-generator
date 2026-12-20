import { describe, expect, it } from 'vitest'
import { DEFAULT_MIX, trackBus } from '../audio'
import { counter, fullScene, songWith } from './fixtures'
import {
  DRAFT_KEY,
  SONG_KEY,
  STORE_FORMAT,
  STORE_VERSION,
  clearLegacy,
  defaultStorage,
  loadDraft,
  loadSong,
} from './storage'
import { FakeStorage } from '../test/fakeStorage'
import { saveDraft, saveSong } from '../test/legacyStorage'

const editorOf = (scene = fullScene(counter('d'), [3]), partId: string | null = null) => ({ draft: scene, partId })

const mixWithTrack = (id: number) => {
  const mix = structuredClone(DEFAULT_MIX)
  mix.master = 0.4
  mix.channels[trackBus(id)] = { ...mix.channels.melody, volume: 0.9 }
  return mix
}

const tamper = (storage: FakeStorage, key: string, change: (raw: Record<string, unknown>) => void) => {
  const raw = JSON.parse(storage.data.get(key)!)
  change(raw)
  storage.data.set(key, JSON.stringify(raw))
}

// The single song and draft the app kept in localStorage before the library. They are only read, to migrate them.
describe('legacy song', () => {
  it('round-trips through the storage', () => {
    const storage = new FakeStorage()
    const song = songWith([[1], [2, 3]])
    saveSong(song, storage, 1234)
    expect(loadSong(storage)).toEqual({ status: 'ok', value: song, savedAt: 1234 })
  })

  it('stores an envelope with format, version and savedAt', () => {
    const storage = new FakeStorage()
    saveSong(songWith([[]]), storage, 99)
    const raw = JSON.parse(storage.data.get(SONG_KEY)!)
    expect(raw).toMatchObject({ format: STORE_FORMAT, kind: 'song', version: STORE_VERSION, savedAt: 99 })
  })

  it('is empty when nothing was saved', () => {
    expect(loadSong(new FakeStorage())).toEqual({ status: 'empty' })
  })

  it('is empty without a storage', () => {
    expect(loadSong(null)).toEqual({ status: 'empty' })
    expect(loadDraft(null)).toEqual({ status: 'empty' })
  })

  it('reports a storage that throws on read', () => {
    const storage = new FakeStorage()
    storage.failReads = new Error('denied')
    expect(loadSong(storage)).toMatchObject({ status: 'invalid' })
  })

  it('ignores text that is not JSON', () => {
    const storage = new FakeStorage()
    storage.data.set(SONG_KEY, '{"format":')
    expect(loadSong(storage)).toMatchObject({ status: 'invalid', error: expect.stringContaining('corrupted') })
  })

  it('ignores an envelope of another format', () => {
    const storage = new FakeStorage()
    storage.data.set(SONG_KEY, JSON.stringify({ hello: 'world' }))
    expect(loadSong(storage)).toMatchObject({ status: 'invalid' })
  })

  it('rejects an envelope from a newer version of the app', () => {
    const storage = new FakeStorage()
    saveSong(songWith([[]]), storage)
    tamper(storage, SONG_KEY, (raw) => (raw.version = STORE_VERSION + 1))
    expect(loadSong(storage)).toMatchObject({ status: 'invalid', error: expect.stringContaining('newer version') })
  })

  it('rejects a song from a newer version of the app', () => {
    const storage = new FakeStorage()
    saveSong(songWith([[]]), storage)
    tamper(storage, SONG_KEY, (raw) => ((raw.song as Record<string, unknown>).version = 99))
    expect(loadSong(storage)).toMatchObject({ status: 'invalid', error: expect.stringContaining('newer version') })
  })

  it('ignores a song that fails validation', () => {
    const storage = new FakeStorage()
    saveSong(songWith([[]]), storage)
    tamper(storage, SONG_KEY, (raw) => ((raw.song as Record<string, unknown>).parts = 'nope'))
    expect(loadSong(storage)).toMatchObject({ status: 'invalid', error: expect.stringContaining('parts') })
  })

  it('ignores an envelope without a song', () => {
    const storage = new FakeStorage()
    saveSong(songWith([[]]), storage)
    tamper(storage, SONG_KEY, (raw) => delete raw.song)
    expect(loadSong(storage)).toMatchObject({ status: 'invalid' })
  })
})

describe('legacy draft', () => {
  it('round-trips with its part id and mix', () => {
    const storage = new FakeStorage()
    const editor = editorOf(fullScene(counter('d'), [3]), 'part-7')
    const mix = mixWithTrack(3)
    saveDraft(editor, mix, storage, 55)
    expect(loadDraft(storage)).toEqual({
      status: 'ok',
      value: { scene: editor.draft, partId: 'part-7', mix },
      savedAt: 55,
    })
  })

  it('keeps an unlinked draft unlinked', () => {
    const storage = new FakeStorage()
    saveDraft(editorOf(), DEFAULT_MIX, storage)
    const loaded = loadDraft(storage)
    expect(loaded.status === 'ok' && loaded.value.partId).toBeNull()
  })

  it('drops the channels of tracks the draft does not have', () => {
    const storage = new FakeStorage()
    saveDraft(editorOf(fullScene(counter('d'), [3])), mixWithTrack(8), storage)
    const loaded = loadDraft(storage)
    expect(loaded.status === 'ok' && Object.keys(loaded.value.mix.channels)).not.toContain(trackBus(8))
  })

  it('stores under its own key', () => {
    const storage = new FakeStorage()
    saveDraft(editorOf(), DEFAULT_MIX, storage)
    expect([...storage.data.keys()]).toEqual([DRAFT_KEY])
  })

  it('ignores corrupt data and a draft that fails validation', () => {
    const storage = new FakeStorage()
    storage.data.set(DRAFT_KEY, 'not json')
    expect(loadDraft(storage)).toMatchObject({ status: 'invalid' })
    saveDraft(editorOf(), DEFAULT_MIX, storage)
    tamper(storage, DRAFT_KEY, (raw) => ((raw.scene as Record<string, unknown>).chords = null))
    expect(loadDraft(storage)).toMatchObject({ status: 'invalid', error: expect.stringContaining('chords') })
  })

  it('rejects an envelope from a newer version of the app', () => {
    const storage = new FakeStorage()
    saveDraft(editorOf(), DEFAULT_MIX, storage)
    tamper(storage, DRAFT_KEY, (raw) => (raw.version = STORE_VERSION + 1))
    expect(loadDraft(storage)).toMatchObject({ status: 'invalid', error: expect.stringContaining('newer version') })
  })

  it('does not take a song envelope for a draft', () => {
    const storage = new FakeStorage()
    saveSong(songWith([[]]), storage)
    storage.data.set(DRAFT_KEY, storage.data.get(SONG_KEY)!)
    expect(loadDraft(storage)).toMatchObject({ status: 'invalid' })
  })
})

describe('clearLegacy', () => {
  it('removes the song and the draft and nothing else', () => {
    const storage = new FakeStorage()
    saveSong(songWith([[]]), storage)
    saveDraft(editorOf(), DEFAULT_MIX, storage)
    storage.data.set('other', 'kept')
    clearLegacy(storage)
    expect([...storage.data.keys()]).toEqual(['other'])
  })

  it('does not throw when the storage refuses', () => {
    const storage = {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {
        throw new Error('denied')
      },
    }
    expect(() => clearLegacy(storage)).not.toThrow()
  })
})

describe('defaultStorage', () => {
  it('is null when reading localStorage throws', () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get: () => {
        throw new DOMException('denied', 'SecurityError')
      },
    })
    try {
      expect(defaultStorage()).toBeNull()
    } finally {
      if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
      else delete (globalThis as { localStorage?: unknown }).localStorage
    }
  })
})
