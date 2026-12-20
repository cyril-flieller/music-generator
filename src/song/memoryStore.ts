import { summaryOf, type EntryRecord } from './entry'
import { newestFirst, type LibraryStore } from './library'

export function createMemoryStore(): LibraryStore {
  const records = new Map<string, EntryRecord>()
  let active: string | null = null
  const keep = (record: EntryRecord) => records.set(record.id, structuredClone(record))
  return {
    persistent: false,
    list: async () => [...records.values()].map(summaryOf).sort(newestFirst),
    get: async (id) => structuredClone(records.get(id) ?? null),
    all: async () => structuredClone([...records.values()]),
    put: async (record, options) => {
      keep(record)
      if (options?.activate) active = record.id
    },
    putMany: async (list) => {
      list.forEach(keep)
    },
    remove: async (id) => {
      records.delete(id)
      if (active === id) active = null
    },
    getActive: async () => active,
    setActive: async (id) => {
      active = id
    },
  }
}
