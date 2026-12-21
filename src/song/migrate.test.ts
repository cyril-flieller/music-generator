import { describe, expect, it } from 'vitest'
import { counter, songWith } from './fixtures'
import { migrate, migrations, type Migration } from './migrate'
import { parseSong, serializeSong } from './serialization'

describe('migrate', () => {
  it('migrates versions 1 to 5 to 6 without touching a song that has no notes', () => {
    expect(Object.keys(migrations)).toEqual(['1', '2', '3', '4', '5'])
    const raw = { version: 1, name: 'x' }
    for (const version of [1, 2, 3, 4, 5]) {
      expect(migrate({ ...raw, version })).toEqual({ ok: true, data: { ...raw, version: 6 } })
    }
  })

  it('moves the notes of a version 5 song to 32nds, shortens a staccato one and drops every articulation', () => {
    const note = (step: number, length: number, extra: Record<string, unknown> = {}) => ({
      step,
      length,
      midi: 60,
      ...extra,
    })
    const raw = {
      version: 5,
      scenes: {
        a: {
          id: 'a',
          tracks: [
            {
              id: 1,
              notes: [
                note(0, 4, { articulation: 'staccato', velocity: 0.5 }),
                note(4, 1, { articulation: 'staccato' }),
                note(5, 3, { articulation: 'staccato' }),
                note(8, 4, { articulation: 'legato' }),
                note(12, 2),
              ],
            },
          ],
        },
      },
    }
    const copy = structuredClone(raw)
    const result = migrate(raw)
    expect(raw).toEqual(copy)
    expect(result.ok && (result.data.scenes as typeof raw.scenes).a.tracks[0].notes).toEqual([
      note(0, 4, { velocity: 0.5 }),
      note(8, 1),
      note(10, 3),
      note(16, 8),
      note(24, 4),
    ])
  })

  it('leaves a scene or track it cannot read as it is', () => {
    const raw = { version: 5, scenes: { a: 1, b: { tracks: 'x' }, c: { tracks: [null, { notes: 3 }] } } }
    expect(migrate(raw)).toEqual({ ok: true, data: { ...raw, version: 6 } })
  })

  it('reads a version 4 song with every part at the song tempo', () => {
    const song = songWith([[], []], counter('s'))
    const raw = JSON.parse(serializeSong(song))
    raw.version = 4
    const result = parseSong(JSON.stringify(raw))
    expect(result.ok && result.song.version).toBe(6)
    expect(result.ok && result.song.parts.map((p) => 'bpm' in p)).toEqual([false, false])
  })

  it('reads a version 3 scene without a meter as 4/4', () => {
    const song = songWith([[]], counter('s'))
    const raw = JSON.parse(serializeSong(song))
    raw.version = 3
    for (const scene of Object.values<Record<string, unknown>>(raw.scenes)) delete scene.meter
    const result = parseSong(JSON.stringify(raw))
    expect(result.ok && Object.values(result.song.scenes).map((s) => s.meter)).toEqual(['4/4'])
    expect(result.ok && result.song.version).toBe(6)
  })

  it('runs every step in order and stamps the version', () => {
    const calls: number[] = []
    const table: Record<number, Migration> = {
      1: (raw) => (calls.push(1), { ...raw, a: true }),
      2: (raw) => (calls.push(2), { ...raw, b: raw.a }),
      3: (raw) => (calls.push(3), { ...raw, c: 1 }),
    }
    const result = migrate({ version: 1 }, { table, target: 4 })
    expect(result).toEqual({ ok: true, data: { version: 4, a: true, b: true, c: 1 } })
    expect(calls).toEqual([1, 2, 3])
  })

  it('starts from the file version', () => {
    const table: Record<number, Migration> = { 1: () => ({ wrong: true }), 2: (raw) => ({ ...raw, seen: true }) }
    expect(migrate({ version: 2 }, { table, target: 3 })).toEqual({ ok: true, data: { version: 3, seen: true } })
  })

  it('does not mutate its input', () => {
    const raw = { version: 1 }
    migrate(raw, { table: { 1: (r) => ({ ...r, x: 1 }) }, target: 2 })
    expect(raw).toEqual({ version: 1 })
  })

  it('rejects a version from the future with a clear message', () => {
    const result = migrate({ version: 5 }, { target: 2 })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toMatch(/newer version of the app \(file version 5, this app reads up to 2\)/)
  })

  it('reports a missing step', () => {
    const result = migrate({ version: 1 }, { table: {}, target: 2 })
    expect(result).toEqual({ ok: false, error: 'No migration from song version 1 to 2.' })
  })

  it('reports a step that throws', () => {
    const table: Record<number, Migration> = {
      1: () => {
        throw new Error('boom')
      },
    }
    expect(migrate({ version: 1 }, { table, target: 2 })).toEqual({
      ok: false,
      error: 'Migration from song version 1 failed: boom',
    })
  })

  it.each([undefined, null, 0, -1, 1.5, '1', NaN])('rejects the version %s', (version) => {
    expect(migrate({ version }).ok).toBe(false)
  })

  it.each([null, [], 'song', 3])('rejects a non-object root %s', (raw) => {
    expect(migrate(raw).ok).toBe(false)
  })
})
