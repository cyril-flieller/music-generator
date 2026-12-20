type Handler = (() => void) | null

class FakeRequest<T> {
  result!: T
  error: DOMException | null = null
  onsuccess: Handler = null
  onerror: Handler = null
  onupgradeneeded: Handler = null
}

interface Table {
  keyPath: string | null
  rows: Map<unknown, unknown>
}

type Database = Map<string, Table>

// Just enough of IndexedDB for the library store: one database per name, object stores with get, getAll, put and delete,
// transactions that complete once their requests are done. A write transaction can be made to abort, as a full disk does.
export function createFakeIndexedDb() {
  const databases = new Map<string, Database>()
  const control = { failWrites: null as DOMException | null, transactions: 0 }

  const makeStore = (table: Table, tx: FakeTransaction, writable: boolean) => {
    const request = <T>(run: () => T) => tx.request(run)
    const apply = (run: () => void) => {
      if (writable && !control.failWrites) run()
    }
    return {
      get: (key: unknown) => request(() => structuredClone(table.rows.get(key))),
      getAll: () => request(() => structuredClone([...table.rows.values()])),
      put: (value: unknown, key?: unknown) =>
        request(() => {
          const at = table.keyPath ? (value as Record<string, unknown>)[table.keyPath] : key
          apply(() => table.rows.set(at, structuredClone(value)))
          return at
        }),
      delete: (key: unknown) => request(() => apply(() => table.rows.delete(key))),
    }
  }

  class FakeTransaction {
    oncomplete: Handler = null
    onerror: Handler = null
    onabort: Handler = null
    error: DOMException | null = null
    private pending = 0
    private closed = false
    private database: Database
    private mode: 'readonly' | 'readwrite'

    constructor(database: Database, mode: 'readonly' | 'readwrite') {
      this.database = database
      this.mode = mode
      control.transactions++
      queueMicrotask(() => this.settle())
    }

    objectStore(name: string) {
      const table = this.database.get(name)
      if (!table) throw new DOMException(`No store ${name}`, 'NotFoundError')
      return makeStore(table, this, this.mode === 'readwrite')
    }

    request<T>(run: () => T) {
      const request = new FakeRequest<T>()
      this.pending++
      queueMicrotask(() => {
        request.result = run()
        request.onsuccess?.()
        this.pending--
        this.settle()
      })
      return request
    }

    private settle() {
      if (this.closed || this.pending > 0) return
      queueMicrotask(() => {
        if (this.closed || this.pending > 0) return
        this.closed = true
        if (this.mode === 'readwrite' && control.failWrites) {
          this.error = control.failWrites
          this.onerror?.()
          this.onabort?.()
        } else this.oncomplete?.()
      })
    }
  }

  const factory = {
    open(name: string) {
      const request = new FakeRequest<unknown>()
      queueMicrotask(() => {
        const fresh = !databases.has(name)
        const database: Database = databases.get(name) ?? new Map()
        databases.set(name, database)
        request.result = {
          createObjectStore: (store: string, options?: { keyPath?: string }) => {
            database.set(store, { keyPath: options?.keyPath ?? null, rows: new Map() })
          },
          transaction: (_names: string[], mode: 'readonly' | 'readwrite') => new FakeTransaction(database, mode),
          onversionchange: null,
          close() {},
        }
        if (fresh) request.onupgradeneeded?.()
        request.onsuccess?.()
      })
      return request
    },
  }

  return { factory: factory as unknown as IDBFactory, control }
}
