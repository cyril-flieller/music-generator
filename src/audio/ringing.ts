// The notes of a string sound that are still ringing, so a repeated pitch damps the one before it and a roll does not
// pile up more voices than the sound allows.
export interface Ringer {
  midi: number
  start: number
  // When the note is over for good, its release included.
  until: number
  // Fades the note out from this time on.
  damp: (at: number) => void
}

const groups = new WeakMap<object, Ringer[]>()

export function engage(group: object, ringer: Ringer, budget: number) {
  const kept: Ringer[] = []
  for (const r of groups.get(group) ?? []) {
    if (r.until <= ringer.start) continue
    if (r.midi === ringer.midi) r.damp(ringer.start)
    else kept.push(r)
  }
  kept.push(ringer)
  kept.sort((a, b) => a.start - b.start)
  while (kept.length > Math.max(budget, 1)) (kept.shift() as Ringer).damp(ringer.start)
  groups.set(group, kept)
}

export const ringingCount = (group: object) => groups.get(group)?.length ?? 0
