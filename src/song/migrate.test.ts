import { describe, expect, it } from 'vitest'
import { migrate, migrations, type Migration } from './migrate'

describe('migrate', () => {
  it('migrates versions 1 and 2 to 3 without touching the data', () => {
    expect(Object.keys(migrations)).toEqual(['1', '2'])
    const raw = { version: 1, name: 'x' }
    expect(migrate(raw)).toEqual({ ok: true, data: { ...raw, version: 3 } })
    expect(migrate({ ...raw, version: 2 })).toEqual({ ok: true, data: { ...raw, version: 3 } })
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
