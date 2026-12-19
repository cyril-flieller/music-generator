// Undefined properties count as absent and undefined array items as null, so a scene equals its JSON round trip.
export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    return a.every((v, i) => deepEqual(v ?? null, b[i] ?? null))
  }
  const defined = (o: object) => Object.entries(o).filter(([, v]) => v !== undefined)
  const left = defined(a)
  const right = defined(b)
  if (left.length !== right.length) return false
  const other = Object.fromEntries(right)
  return left.every(([k, v]) => Object.hasOwn(other, k) && deepEqual(v, other[k]))
}
