import { describe, expect, it, vi } from 'vitest'
import type { Migration } from './migrate'

vi.mock('./types', async (original) => ({ ...(await original<typeof import('./types')>()), SONG_VERSION: 2 }))

describe('parseSong with a fake version 2', async () => {
  const { parseSong, serializeSong } = await import('./serialization')
  const { newSong } = await import('./song')
  const { counter } = await import('./fixtures')

  const current = JSON.parse(serializeSong(newSong(counter())))
  const { name, ...rest } = current
  const old = { ...rest, version: 1, title: name }
  const table: Record<number, Migration> = { 1: ({ title, ...raw }) => ({ ...raw, name: title }) }

  it('migrates an old file, then validates it', () => {
    const result = parseSong(JSON.stringify({ ...old, title: 'Old song' }), { table })
    expect(result).toMatchObject({ ok: true, song: { version: 2, name: 'Old song' } })
  })

  it('fails when the migration is missing', () => {
    expect(parseSong(JSON.stringify(old), { table: {} })).toEqual({
      ok: false,
      error: 'No migration from song version 1 to 2.',
    })
  })

  it('still validates the migrated result', () => {
    const broken: Record<number, Migration> = { 1: ({ title, ...raw }) => ({ ...raw, name: title, bpm: 'fast' }) }
    expect(parseSong(JSON.stringify(old), { table: broken })).toEqual({ ok: false, error: 'bpm: expected a number' })
  })

  it('rejects a version 3 file', () => {
    const result = parseSong(JSON.stringify({ ...current, version: 3 }))
    expect(result.ok).toBe(false)
  })
})
