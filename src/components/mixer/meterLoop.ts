import { createMeter, type Bus, type Meter } from '../../audio'

export type MeterTarget = Bus | 'master'

// What a meter on screen exposes to the loop. Levels are 0 to 1 along the meter, nothing here goes through React.
export interface MeterView {
  levels: (rms: number, peak: number, hold: number) => void
  clip: () => void
}

interface Watch {
  target: MeterTarget
  view: MeterView
  meter: Meter | null
  rms: number
  peak: number
  hold: number
  holdAt: number
  age: number
}

const FLOOR_DB = -60
const TOP_DB = 3
const FALL_DB_PER_SECOND = 40
const HOLD_MS = 900
const RETRY_EVERY = 20

const watches = new Set<Watch>()
let frame: number | null = null
let last = 0

export const levelOf = (amplitude: number) => {
  if (amplitude <= 0) return 0
  const db = 20 * Math.log10(amplitude)
  return Math.min(1, Math.max(0, (db - FLOOR_DB) / (TOP_DB - FLOOR_DB)))
}

function step(w: Watch, now: number, dt: number) {
  if (!w.meter && w.age++ % RETRY_EVERY === 0) w.meter = createMeter(w.target)
  const { peak, rms } = w.meter?.read() ?? { peak: 0, rms: 0 }
  const fall = (FALL_DB_PER_SECOND * dt) / (TOP_DB - FLOOR_DB)
  w.rms = Math.max(levelOf(rms), w.rms - fall)
  w.peak = Math.max(levelOf(peak), w.peak - fall)
  if (w.peak >= w.hold) {
    w.hold = w.peak
    w.holdAt = now
  } else if (now - w.holdAt > HOLD_MS) {
    w.hold = Math.max(w.peak, w.hold - fall * 0.6)
  }
  if (peak >= 1) w.view.clip()
  w.view.levels(w.rms, w.peak, w.hold)
}

function tick(now: number) {
  frame = null
  if (watches.size === 0) return
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016
  last = now
  watches.forEach((w) => step(w, now, dt))
  frame = requestAnimationFrame(tick)
}

// One animation frame loop serves every meter on screen. It runs only while at least one meter is watched, and a
// meter that cannot be created yet (no sound has played) is tried again every few frames.
export function watchMeter(target: MeterTarget, view: MeterView): () => void {
  const w: Watch = { target, view, meter: null, rms: 0, peak: 0, hold: 0, holdAt: 0, age: 0 }
  watches.add(w)
  if (frame === null && typeof requestAnimationFrame === 'function') {
    last = 0
    frame = requestAnimationFrame(tick)
  }
  return () => {
    watches.delete(w)
    w.meter?.dispose()
    w.meter = null
    if (watches.size === 0 && frame !== null) {
      cancelAnimationFrame(frame)
      frame = null
    }
  }
}

export const watchedMeters = () => watches.size
