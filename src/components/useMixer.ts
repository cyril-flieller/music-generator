import { useSyncExternalStore } from 'react'
import {
  addEffect,
  applyEffectPreset,
  batchMix,
  changeEffectType,
  clearSolo,
  getMix,
  getSolo,
  moveEffect,
  removeEffect,
  resetMix,
  setChannel,
  setEffectOn,
  setEffectParams,
  setMaster,
  setSolo,
  subscribeMix,
  subscribeSolo,
  type Bus,
  type Channel,
  type Mix,
} from '../audio'

const queue: (() => void)[] = []
let frame: number | null = null

// Runs the queued continuous edits as one engine update, so a drag commits once per animation frame.
function flush() {
  if (frame !== null) cancelAnimationFrame(frame)
  frame = null
  const run = queue.splice(0)
  if (run.length > 0) batchMix(() => run.forEach((fn) => fn()))
}

function later(fn: () => void) {
  if (typeof requestAnimationFrame !== 'function') return fn()
  queue.push(fn)
  frame ??= requestAnimationFrame(() => {
    frame = null
    flush()
  })
}

// Discrete edits (clicks) are applied at once, after anything a drag still has queued. Use `drag` for sliders.
const now =
  <A extends unknown[]>(fn: (...args: A) => void) =>
  (...args: A) => {
    flush()
    fn(...args)
  }

// The engine owns the mix and notifies on every change, including a whole mix swapped in by a load.
export const mixer = {
  channel: now((bus: Bus, next: Partial<Channel>) => setChannel(bus, next)),
  master: now((next: Parameters<typeof setMaster>[0]) => setMaster(next)),
  reset: now(resetMix),
  addEffect: now(addEffect),
  removeEffect: now(removeEffect),
  moveEffect: now(moveEffect),
  setEffectOn: now(setEffectOn),
  changeEffectType: now(changeEffectType),
  applyEffectPreset: now(applyEffectPreset),
  effectParams: now(setEffectParams),
  solo: now(setSolo),
  clearSolo: now(clearSolo),
  drag: {
    channel: (bus: Bus, next: Partial<Channel>) => later(() => setChannel(bus, next)),
    master: (next: Parameters<typeof setMaster>[0]) => later(() => setMaster(next)),
    effectParams: (bus: Bus, id: number, patch: Record<string, unknown>) =>
      later(() => setEffectParams(bus, id, patch)),
  },
  flush,
}

// Where a slider writes: a drag is queued once per frame, a click lands at once.
export const writer = (drag: boolean) => (drag ? mixer.drag : mixer)

export const useMix = (): Mix => useSyncExternalStore(subscribeMix, getMix)

export const useSolo = (): ReadonlySet<Bus> => useSyncExternalStore(subscribeSolo, getSolo)
