// Integer hashing, the same on every engine, unlike a hash built on Math.sin.
export function hash(n: number, seed = 0): number {
  let h = Math.imul((n | 0) ^ Math.imul(seed | 0, 0x9e3779b1), 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const smooth = (f: number) => f * f * (3 - 2 * f)

// Smoothed value noise in -1..1. With a period, the cells wrap so the curve loops every `period` units.
export function noise(x: number, seed = 0, period = 0): number {
  const i = Math.floor(x)
  const f = x - i
  const cell = (k: number) => (period > 0 ? ((k % period) + period) % period : k)
  const a = hash(cell(i), seed)
  const b = hash(cell(i + 1), seed)
  return (a + (b - a) * smooth(f)) * 2 - 1
}
