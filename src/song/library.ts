import type { EntryRecord, LibrarySummary } from './entry'

// Where the library lives. The IndexedDB store is the real one, the memory store takes over when the browser refuses it.
export interface LibraryStore {
  // False for a store that does not survive closing the tab.
  readonly persistent: boolean
  // Newest first.
  list: () => Promise<LibrarySummary[]>
  get: (id: string) => Promise<unknown>
  all: () => Promise<unknown[]>
  // Starts its write before returning, so it can run from a page lifecycle handler. activate also makes it the open song.
  put: (record: EntryRecord, options?: { activate?: boolean }) => Promise<void>
  putMany: (records: EntryRecord[]) => Promise<void>
  // Removing the open song also clears the pointer.
  remove: (id: string) => Promise<void>
  getActive: () => Promise<string | null>
  setActive: (id: string | null) => Promise<void>
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

export const newestFirst = (a: LibrarySummary, b: LibrarySummary) => b.updatedAt - a.updatedAt

const isQuota = (e: unknown) => e instanceof DOMException && e.name === 'QuotaExceededError'

export const storageFailure = (e: unknown) =>
  isQuota(e)
    ? `The browser storage is full (${errorText(e)}). Delete songs you no longer need, or export them first.`
    : `Could not write to browser storage (${errorText(e)}). Export your songs to keep them.`
