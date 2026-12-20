import { summaryOf, type EntryRecord, type LibrarySummary } from './entry'
import { newestFirst, type LibraryStore } from './library'

const DB_NAME = 'music-generator'
const DB_VERSION = 1
const ENTRIES = 'entries'
const INDEX = 'index'
const META = 'meta'
const ACTIVE = 'active'

const result = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

const finished = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error ?? new DOMException('The transaction was aborted.', 'AbortError'))
  })

// The summaries live in their own store so listing never reads the songs, which weigh up to a few hundred KB each.
function store(db: IDBDatabase): LibraryStore {
  const read = <T>(names: string[], run: (tx: IDBTransaction) => IDBRequest<T>) =>
    new Promise<T>((resolve, reject) => {
      result(run(db.transaction(names, 'readonly'))).then(resolve, reject)
    })

  // The transaction opens in the executor, so a caller on a page lifecycle handler starts its write in time.
  const write = (run: (tx: IDBTransaction) => void) =>
    new Promise<void>((resolve, reject) => {
      const tx = db.transaction([ENTRIES, INDEX, META], 'readwrite')
      finished(tx).then(resolve, reject)
      run(tx)
    })

  const putRecord = (tx: IDBTransaction, record: EntryRecord) => {
    tx.objectStore(ENTRIES).put(record)
    tx.objectStore(INDEX).put(summaryOf(record))
  }

  return {
    persistent: true,
    list: async () => {
      const all = await read<LibrarySummary[]>([INDEX], (tx) => tx.objectStore(INDEX).getAll())
      return all.sort(newestFirst)
    },
    get: async (id) => (await read([ENTRIES], (tx) => tx.objectStore(ENTRIES).get(id))) ?? null,
    all: () => read<unknown[]>([ENTRIES], (tx) => tx.objectStore(ENTRIES).getAll()),
    put: (record, options) =>
      write((tx) => {
        putRecord(tx, record)
        if (options?.activate) tx.objectStore(META).put(record.id, ACTIVE)
      }),
    putMany: (records) =>
      write((tx) => {
        records.forEach((record) => putRecord(tx, record))
      }),
    remove: (id) =>
      write((tx) => {
        tx.objectStore(ENTRIES).delete(id)
        tx.objectStore(INDEX).delete(id)
        const meta = tx.objectStore(META)
        const pointer = meta.get(ACTIVE)
        pointer.onsuccess = () => {
          if (pointer.result === id) meta.delete(ACTIVE)
        }
      }),
    getActive: async () => {
      const id = await read([META], (tx) => tx.objectStore(META).get(ACTIVE))
      return typeof id === 'string' ? id : null
    },
    setActive: (id) =>
      write((tx) => {
        const meta = tx.objectStore(META)
        if (id === null) meta.delete(ACTIVE)
        else meta.put(id, ACTIVE)
      }),
  }
}

// Reading window.indexedDB itself throws in some private modes.
function defaultFactory(): IDBFactory | null {
  try {
    return globalThis.indexedDB ?? null
  } catch {
    return null
  }
}

export function openIdbStore(factory: IDBFactory | null = defaultFactory()): Promise<LibraryStore> {
  return new Promise((resolve, reject) => {
    if (!factory) {
      reject(new Error('IndexedDB is not available'))
      return
    }
    const request = factory.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      db.createObjectStore(ENTRIES, { keyPath: 'id' })
      db.createObjectStore(INDEX, { keyPath: 'id' })
      db.createObjectStore(META)
    }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      resolve(store(db))
    }
    request.onerror = () => reject(request.error)
  })
}
