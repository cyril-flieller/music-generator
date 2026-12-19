import type { StorageLike } from '../song/storage'

export class FakeStorage implements StorageLike {
  data = new Map<string, string>()
  failWrites: Error | null = null
  failReads: Error | null = null
  getItem = (key: string) => {
    if (this.failReads) throw this.failReads
    return this.data.get(key) ?? null
  }
  setItem = (key: string, value: string) => {
    if (this.failWrites) throw this.failWrites
    this.data.set(key, value)
  }
  removeItem = (key: string) => {
    this.data.delete(key)
  }
}
