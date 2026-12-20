import { describe, expect, it } from 'vitest'
import { createFakeIndexedDb } from '../test/fakeIndexedDb'
import { encodeEntry, type EntryRecord } from './entry'
import { counter, songWith } from './fixtures'
import { openIdbStore } from './idbStore'
import type { LibraryStore } from './library'
import { createMemoryStore } from './memoryStore'

const record = (id: string, updatedAt: number, name = id): EntryRecord => {
  const song = { ...songWith([[1]], counter(id)), name }
  return encodeEntry({ id, song, draft: null, updatedAt })
}

const quota = () => new DOMException('The quota has been exceeded.', 'QuotaExceededError')

const stores: [string, () => Promise<LibraryStore>][] = [
  ['memory store', async () => createMemoryStore()],
  ['IndexedDB store', () => openIdbStore(createFakeIndexedDb().factory)],
]

describe.each(stores)('%s', (_name, open) => {
  it('starts empty', async () => {
    const store = await open()
    expect(await store.list()).toEqual([])
    expect(await store.all()).toEqual([])
    expect(await store.get('nope')).toBeNull()
    expect(await store.getActive()).toBeNull()
  })

  it('stores a record and lists it with its name and time, newest first', async () => {
    const store = await open()
    await store.put(record('a', 10, 'Old'))
    await store.put(record('b', 30, 'New'))
    await store.putMany([record('c', 20, 'Middle')])
    expect(await store.list()).toEqual([
      { id: 'b', name: 'New', updatedAt: 30 },
      { id: 'c', name: 'Middle', updatedAt: 20 },
      { id: 'a', name: 'Old', updatedAt: 10 },
    ])
    expect(await store.get('c')).toEqual(record('c', 20, 'Middle'))
    expect(await store.all()).toHaveLength(3)
  })

  it('replaces a record that is saved again, and its summary with it', async () => {
    const store = await open()
    await store.put(record('a', 10, 'Before'))
    await store.put(record('a', 20, 'After'))
    expect(await store.list()).toEqual([{ id: 'a', name: 'After', updatedAt: 20 }])
  })

  it('points at the open song only when asked to', async () => {
    const store = await open()
    await store.put(record('a', 1))
    expect(await store.getActive()).toBeNull()
    await store.put(record('a', 2), { activate: true })
    expect(await store.getActive()).toBe('a')
    await store.setActive('b')
    expect(await store.getActive()).toBe('b')
    await store.setActive(null)
    expect(await store.getActive()).toBeNull()
  })

  it('removes a record, and the pointer when it was the open song', async () => {
    const store = await open()
    await store.putMany([record('a', 1), record('b', 2)])
    await store.setActive('a')
    await store.remove('b')
    expect(await store.getActive()).toBe('a')
    expect((await store.list()).map((e) => e.id)).toEqual(['a'])
    await store.remove('a')
    expect(await store.getActive()).toBeNull()
    expect(await store.list()).toEqual([])
    expect(await store.get('a')).toBeNull()
  })

  it('does not share its records with the caller', async () => {
    const store = await open()
    const saved = record('a', 1)
    await store.put(saved)
    ;(saved.song as { name: string }).name = 'changed'
    const read = (await store.get('a')) as EntryRecord
    expect((read.song as { name: string }).name).not.toBe('changed')
  })
})

describe('IndexedDB store', () => {
  it('is persistent and the memory store is not', async () => {
    expect((await openIdbStore(createFakeIndexedDb().factory)).persistent).toBe(true)
    expect(createMemoryStore().persistent).toBe(false)
  })

  it('keeps what it stored when it is opened again', async () => {
    const { factory } = createFakeIndexedDb()
    const first = await openIdbStore(factory)
    await first.put(record('a', 5), { activate: true })
    const second = await openIdbStore(factory)
    expect(await second.list()).toHaveLength(1)
    expect(await second.getActive()).toBe('a')
  })

  it('starts its write before put returns, for a page that is closing', async () => {
    const { factory, control } = createFakeIndexedDb()
    const store = await openIdbStore(factory)
    const before = control.transactions
    const pending = store.put(record('a', 1))
    expect(control.transactions).toBe(before + 1)
    await pending
  })

  it('rejects a write the browser aborts and writes nothing', async () => {
    const { factory, control } = createFakeIndexedDb()
    const store = await openIdbStore(factory)
    control.failWrites = quota()
    await expect(store.put(record('a', 1), { activate: true })).rejects.toMatchObject({ name: 'QuotaExceededError' })
    await expect(store.putMany([record('b', 1)])).rejects.toBeDefined()
    control.failWrites = null
    expect(await store.list()).toEqual([])
    expect(await store.getActive()).toBeNull()
  })

  it('rejects when IndexedDB is missing or refuses to open', async () => {
    await expect(openIdbStore(null)).rejects.toThrow('not available')
    const refusing = {
      open: () => {
        throw new DOMException('denied', 'SecurityError')
      },
    } as unknown as IDBFactory
    await expect(openIdbStore(refusing)).rejects.toMatchObject({ name: 'SecurityError' })
  })
})
