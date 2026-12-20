import { describe, expect, it } from 'vitest'
import { DEFAULT_MIX } from '../audio'
import {
  ENTRY_FORMAT,
  ENTRY_VERSION,
  LIBRARY_FORMAT,
  LIBRARY_VERSION,
  decodeEntry,
  encodeEntry,
  parseImport,
  serializeLibrary,
  summaryOf,
} from './entry'
import { counter, fullScene, songWith } from './fixtures'
import { serializeSong } from './serialization'

const entryOf = () => {
  const song = songWith([[1], [2]], counter('s'))
  const scene = song.scenes[song.parts[1].sceneId]
  const draft = { scene, partId: song.parts[1].id, mix: song.mix }
  return { song, draft, record: encodeEntry({ id: 'e1', song, draft, updatedAt: 42 }) }
}

describe('entry', () => {
  it('round-trips a song and its draft', () => {
    const { song, draft, record } = entryOf()
    expect(record).toMatchObject({ format: ENTRY_FORMAT, version: ENTRY_VERSION, id: 'e1', name: song.name })
    expect(summaryOf(record)).toEqual({ id: 'e1', name: song.name, updatedAt: 42 })
    const decoded = decodeEntry(structuredClone(record))
    expect(decoded).toMatchObject({ ok: true, song, draftError: null, updatedAt: 42 })
    expect(decoded.ok && decoded.draft).toMatchObject({ scene: draft.scene, partId: draft.partId })
  })

  it('has no draft when none was given', () => {
    const song = songWith([[]])
    const decoded = decodeEntry(encodeEntry({ id: 'e', song, draft: null, updatedAt: 1 }))
    expect(decoded).toMatchObject({ ok: true, draft: null, draftError: null })
  })

  it('ignores something that is not an entry', () => {
    for (const raw of [null, 'text', [], { hello: 'world' }]) expect(decodeEntry(raw)).toMatchObject({ ok: false })
  })

  it('rejects an entry from a newer version of the app', () => {
    const { record } = entryOf()
    expect(decodeEntry({ ...record, version: ENTRY_VERSION + 1 })).toMatchObject({
      ok: false,
      error: expect.stringContaining('newer version'),
    })
  })

  it('rejects an entry without a valid version', () => {
    const { record } = entryOf()
    expect(decodeEntry({ ...record, version: 'one' })).toMatchObject({ ok: false })
    expect(decodeEntry({ ...record, version: 0 })).toMatchObject({ ok: false })
  })

  it('names the song it ignores', () => {
    const { record } = entryOf()
    const decoded = decodeEntry({ ...record, song: { ...(record.song as object), parts: 'nope' } })
    expect(decoded).toMatchObject({ ok: false, error: expect.stringContaining(`"${record.name}"`) })
  })

  it('keeps the song when only the draft is invalid', () => {
    const { record, song } = entryOf()
    const draft = { ...(record.draft as { scene: object }), scene: { ...fullScene(counter('d')), chords: null } }
    const decoded = decodeEntry({ ...record, draft })
    expect(decoded).toMatchObject({ ok: true, draft: null, draftError: expect.stringContaining('chords') })
    expect(decoded.ok && decoded.song).toEqual(song)
  })

  it('drops the channels of tracks the draft does not have', () => {
    const song = songWith([[1]])
    const scene = fullScene(counter('d'), [3])
    const mix = structuredClone(DEFAULT_MIX)
    mix.channels['track-8'] = { ...mix.channels.melody }
    const decoded = decodeEntry(encodeEntry({ id: 'e', song, draft: { scene, partId: null, mix }, updatedAt: 1 }))
    expect(decoded.ok && decoded.draft && Object.keys(decoded.draft.mix.channels)).not.toContain('track-8')
  })
})

describe('parseImport', () => {
  it('reads a single song file', () => {
    const song = songWith([[1]])
    expect(parseImport(serializeSong(song))).toEqual({ ok: true, songs: [song], skipped: [] })
  })

  it('reads a library file with every song', () => {
    const songs = [songWith([[1]], counter('a')), songWith([[2], [3]], counter('b'))]
    expect(parseImport(serializeLibrary(songs))).toEqual({ ok: true, songs, skipped: [] })
  })

  it('skips the songs of a library that fail validation and says which', () => {
    const good = songWith([[1]])
    const text = JSON.stringify({ format: LIBRARY_FORMAT, version: LIBRARY_VERSION, songs: [{ nope: true }, good] })
    const parsed = parseImport(text)
    expect(parsed).toMatchObject({ ok: true, songs: [good], skipped: [expect.stringContaining('Song 1')] })
  })

  it('fails when no song of a library is valid', () => {
    const text = JSON.stringify({ format: LIBRARY_FORMAT, version: LIBRARY_VERSION, songs: [{ nope: true }] })
    expect(parseImport(text)).toMatchObject({ ok: false })
    expect(parseImport(JSON.stringify({ format: LIBRARY_FORMAT, version: LIBRARY_VERSION, songs: [] }))).toMatchObject({
      ok: false,
    })
  })

  it('rejects a library from a newer version of the app', () => {
    const text = JSON.stringify({ format: LIBRARY_FORMAT, version: LIBRARY_VERSION + 1, songs: [] })
    expect(parseImport(text)).toEqual({ ok: false, error: expect.stringContaining('newer version') })
  })

  it('rejects a library without a version or without songs', () => {
    expect(parseImport(JSON.stringify({ format: LIBRARY_FORMAT, songs: [] }))).toMatchObject({ ok: false })
    expect(parseImport(JSON.stringify({ format: LIBRARY_FORMAT, version: 1, songs: 'x' }))).toMatchObject({ ok: false })
  })

  it('rejects text that is not JSON and a song from a newer version', () => {
    expect(parseImport('{"nope"')).toEqual({ ok: false, error: expect.stringContaining('JSON') })
    const song = { ...songWith([[]]), version: 99 }
    expect(parseImport(JSON.stringify(song))).toEqual({ ok: false, error: expect.stringContaining('newer version') })
  })
})
