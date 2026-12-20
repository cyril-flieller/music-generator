import { hash } from '../../theory/drone/noise'
import { paramAt } from '../../theory/drone/patch'
import { puckAt } from '../../theory/drone/path'
import type { DroneParam, FilterType, Point, SceneDrone } from '../../theory/droneTypes'
import { barBeats } from '../../theory/time'
import { STILL, modAt, type Clock, type ModIndex } from './motion'

// The canvas colors are custom properties of the module (drone.css), resolved by the browser at draw time, so a scheme
// change only needs them read again.
const TOKENS = {
  dot: '--drone-dot',
  hot: '--drone-dot-hot',
  path: '--drone-path',
  halo: '--drone-halo',
  sound: '--drone-sound',
  soundRing: '--drone-sound-ring',
  wave: '--drone-wave',
  waveSoft: '--drone-wave-soft',
  fill: '--drone-fill',
  axis: '--drone-axis',
  mod1: '--mod-1',
  mod2: '--mod-2',
  mod3: '--mod-3',
  mod4: '--mod-4',
} as const

export type Palette = Record<keyof typeof TOKENS, string>

export function readPalette(root: Element): Palette {
  // A probe lets the browser resolve a token to a plain color, whatever it is made of, which a canvas always understands.
  const probe = document.createElement('span')
  probe.hidden = true
  root.appendChild(probe)
  const out = {} as Palette
  for (const [key, token] of Object.entries(TOKENS)) {
    probe.style.color = `var(${token})`
    out[key as keyof Palette] = getComputedStyle(probe).color
  }
  probe.remove()
  return out
}

// Sizes the drawing buffer to the box on screen at the device pixel ratio, and returns the box in CSS pixels.
export function fitCanvas(el: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const box = el.getBoundingClientRect()
  const ratio = window.devicePixelRatio || 1
  const width = Math.max(1, Math.round(box.width))
  const height = Math.max(1, Math.round(box.height))
  el.width = Math.round(width * ratio)
  el.height = Math.round(height * ratio)
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  return { width, height }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export interface PadFrame {
  drone: SceneDrone
  // Where the home puck is, which a drag in progress moves ahead of the stored scene.
  home: Point
  // Drone clock in bars, or null when nothing sounds.
  bars: number | null
  palette: Palette
  // The stroke being drawn, which stands in for the path until the hand lifts.
  stroke?: Point[] | null
}

// The point that sounds at this frame, or null while nothing plays.
export function soundingPoint(drone: SceneDrone, home: Point, bars: number | null): Point | null {
  if (bars === null) return null
  return puckAt(drone.path, home, bars)
}

// A closed outline of the path at the home position, for the line under the sounding point.
export function pathPoints(drone: SceneDrone, home: Point, count = 90): Point[] {
  if (drone.path.mode === 'still') return []
  return Array.from({ length: count + 1 }, (_, i) => puckAt(drone.path, home, (drone.path.bars * i) / count))
}

// The field of the pad: two waves interfere the way two detuned notes beat. Detune sets the beating and scatter breaks the
// grid. The dots near the sounding point wear the playing color, the rest stay neutral.
export function drawPad(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, frame: PadFrame) {
  const { drone, home, palette } = frame
  const at = soundingPoint(drone, home, frame.bars)
  const live = at ?? home
  const level = (param: DroneParam) => paramAt(drone, param, live) / 100
  const detune = level('swDetune')
  const scatter = level('gScatter')
  const cutoff = level('cutoff')
  const grain = level('gLevel')
  const px = live[0] * w
  const py = live[1] * h
  const step = w < 420 ? 9 : 11
  const t = frame.bars === null ? 0 : time
  const tick = Math.floor(t * (1 + grain * 7))

  for (let y = step / 2, r = 0; y < h; y += step, r++) {
    for (let x = step / 2, c = 0; x < w; x += step, c++) {
      const d1 = Math.hypot(x - px, y - py) / 34
      const d2 = Math.hypot(x - w * 0.5, y - h * 1.15) / (34 + detune * 26)
      const wave = (Math.sin(d1 - t * 1.1) + Math.sin(d2 * (1 + cutoff * 0.7) + t * 0.8)) / 2
      const near = Math.exp(-Math.pow(Math.hypot(x - px, y - py) / (w * 0.26), 2))
      const jitter = (hash(r * 131 + c + tick) - 0.5) * 2 * scatter
      const e = clamp(0.36 + wave * 0.4 + near * 0.4 + jitter * 0.5, 0, 1.2)
      ctx.globalAlpha = 0.22 + e * 0.62
      ctx.fillStyle = at && near * e > 0.22 ? palette.hot : palette.dot
      ctx.beginPath()
      ctx.arc(x + jitter * step * 0.6, y, 0.5 + e * step * 0.34, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.globalAlpha = 1

  const line = frame.stroke ? frame.stroke : pathPoints(drone, home)
  if (line.length > 1) {
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    const trace = () => {
      ctx.beginPath()
      line.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)))
    }
    trace()
    ctx.strokeStyle = palette.halo
    ctx.lineWidth = 5
    ctx.stroke()
    trace()
    ctx.strokeStyle = palette.path
    ctx.lineWidth = 1.75
    ctx.stroke()
  }

  if (at) {
    ctx.beginPath()
    ctx.arc(at[0] * w, at[1] * h, 7, 0, Math.PI * 2)
    ctx.fillStyle = palette.sound
    ctx.fill()
    ctx.lineWidth = 3
    ctx.strokeStyle = palette.soundRing
    ctx.stroke()
  }
}

export interface LayerFrame {
  drone: SceneDrone
  home: Point
  bars: number | null
  palette: Palette
  on: boolean
}

// Swarm: the detuned copies of one wave, from a sine toward a saw as Shape rises.
export function drawSwarm(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, frame: LayerFrame) {
  const { drone, palette } = frame
  const live = soundingPoint(drone, frame.home, frame.bars) ?? frame.home
  const level = (param: DroneParam) => paramAt(drone, param, live) / 100
  const voices = Math.round(1 + level('swVoices') * 15)
  const detune = level('swDetune')
  const shape = Math.min(1, level('swShape') * 1.5)
  const t = frame.bars === null ? 0 : time
  ctx.lineWidth = 1.3
  ctx.strokeStyle = palette.wave
  for (let i = 0; i < voices; i++) {
    const o = voices === 1 ? 0 : (i / (voices - 1)) * 2 - 1
    ctx.beginPath()
    for (let x = 0; x <= w; x += 2) {
      const q = (x / w) * 3 * (1 + o * detune * 0.12) + t * 0.25
      const f = q - Math.floor(q)
      const y = Math.sin(q * Math.PI * 2) * (1 - shape) + (f * 2 - 1) * shape
      if (x) ctx.lineTo(x, h / 2 - y * h * 0.36)
      else ctx.moveTo(x, h / 2 - y * h * 0.36)
    }
    ctx.globalAlpha = (frame.on ? 0.3 : 0.12) + (frame.on ? 0.5 : 0.1) * (1 - Math.abs(o))
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

// Grain: small clouds drifting across, as many as the density, as wide as the size, as scattered as the scatter.
export function drawGrain(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, frame: LayerFrame) {
  const { drone, palette } = frame
  const live = soundingPoint(drone, frame.home, frame.bars) ?? frame.home
  const level = (param: DroneParam) => paramAt(drone, param, live) / 100
  const count = Math.round(6 + level('gDensity') * 70)
  const size = 3 + level('gSize') * (w * 0.2 - 3)
  const scatter = level('gScatter')
  const t = frame.bars === null ? 0 : time
  ctx.fillStyle = palette.wave
  for (let i = 0; i < count; i++) {
    const u = (hash(i) + t / 12) % 1
    const lap = Math.floor(hash(i) + t / 12)
    const x = (1 - u) * (w + size) - size / 2
    const y = h / 2 + (hash(i * 7 + lap) - 0.5) * scatter * h * 0.95
    ctx.globalAlpha = (frame.on ? 0.3 : 0.12) + hash(i + 3) * (frame.on ? 0.6 : 0.2)
    ctx.beginPath()
    ctx.ellipse(x, y, size / 2, 2.6, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

// Air: a band of noise around its color, broken up by flutter.
export function drawAir(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, frame: LayerFrame) {
  const { drone, palette } = frame
  const live = soundingPoint(drone, frame.home, frame.bars) ?? frame.home
  const color = paramAt(drone, 'aColor', live) / 100
  const flutter = paramAt(drone, 'aFlutter', live) / 100
  const tick = frame.bars === null ? 0 : Math.floor(time * 9)
  ctx.fillStyle = palette.wave
  for (let x = 1; x < w; x += 4) {
    const u = x / w
    const e =
      Math.exp(-Math.pow((u - color) / 0.26, 2)) * (1 - flutter * 0.6 * hash(x + tick)) * (0.7 + 0.3 * hash(x * 3, 7))
    const bar = Math.max(1.5, e * h * 0.9)
    ctx.globalAlpha = (frame.on ? 0.3 : 0.12) + e * (frame.on ? 0.6 : 0.2)
    ctx.fillRect(x, h - bar, 2.2, bar)
  }
  ctx.globalAlpha = 1
}

// The same constants the engine uses for the formant and the comb.
const FORMANT_RATIO = 2.6
const COMB_FEEDBACK = 0.92

const bandpass = (ratio: number, q: number) => ratio / q / Math.hypot(1 - ratio * ratio, ratio / q)

// The magnitude of a filter at a frequency, relative to its cutoff. The resonance is `res` from 0 to 1 and `q` its quality.
function response(type: FilterType, ratio: number, q: number, res: number) {
  if (type === 'bandpass') return bandpass(ratio, q)
  if (type === 'formant') return bandpass(ratio, q) + 0.7 * bandpass(ratio / FORMANT_RATIO, q)
  if (type === 'comb') {
    const fb = res * COMB_FEEDBACK
    const turn = 2 * Math.PI * ratio
    return (1 - fb) / Math.hypot(1 - fb * Math.cos(turn), fb * Math.sin(turn))
  }
  return 1 / Math.hypot(1 - ratio * ratio, ratio / q)
}

// Filter: the response curve over 20 Hz to 20 kHz, moving with the sounding cutoff.
export function drawFilter(ctx: CanvasRenderingContext2D, w: number, h: number, _time: number, frame: LayerFrame) {
  const { drone, palette } = frame
  const live = soundingPoint(drone, frame.home, frame.bars) ?? frame.home
  const cutoffHz = 40 * Math.pow(14000 / 40, paramAt(drone, 'cutoff', live) / 100)
  const res = paramAt(drone, 'res', live) / 100
  const q = 0.7 + res * 9
  const top = h * 0.2
  const floor = h - 3
  const curve: Point[] = []
  for (let x = 0; x <= w; x += 2) {
    const hz = 20 * Math.pow(1000, x / w)
    const gain = clamp(response(drone.filter, hz / cutoffHz, q, res), 0, 4)
    curve.push([x, clamp(floor - (gain / 4) * (floor - top) * 1.6, 2, floor)])
  }
  ctx.globalAlpha = frame.on ? 1 : 0.4
  ctx.beginPath()
  ctx.moveTo(0, floor)
  curve.forEach(([x, y]) => ctx.lineTo(x, y))
  ctx.lineTo(w, floor)
  ctx.closePath()
  ctx.fillStyle = palette.fill
  ctx.fill()
  ctx.beginPath()
  curve.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.lineWidth = 1.6
  ctx.strokeStyle = palette.wave
  ctx.stroke()
  ctx.globalAlpha = 1
}

export const modColor = (palette: Palette, index: ModIndex) =>
  [palette.mod1, palette.mod2, palette.mod3, palette.mod4][index]

export interface ModFrame {
  drone: SceneDrone
  index: ModIndex
  // The clock as heard now, or null while nothing sounds: the curve is drawn from the start of its cycle.
  clock: Clock | null
  palette: Palette
}

// Where the "now" mark sits across a curve: more room for what is coming than for what has been.
const NOW = 0.72

// How far a curve reaches, in seconds: two cycles, or two bars of the beat for a follow.
export function modSpan(drone: SceneDrone, index: ModIndex, bpm: number, beats = barBeats()) {
  const bar = 60 * beats
  if (index === 3) return (2 * bar) / bpm
  const c = index === 2 ? drone.mods.drift : drone.mods.waves[index]
  return 2 * (c.sync ? (c.bars * bar) / bpm : c.seconds)
}

// A modulator over time: the past in full color, the coming part fainter, and a dot where it is now.
export function drawMod(ctx: CanvasRenderingContext2D, w: number, h: number, _time: number, frame: ModFrame) {
  const { drone, index, palette } = frame
  const clock = frame.clock ?? STILL
  const span = modSpan(drone, index, clock.bpm, clock.beats)
  const unipolar = index === 3
  const base = unipolar ? h - 6 : h / 2
  const y = (v: number) => (unipolar ? h - 6 - v * (h - 12) : h / 2 - v * (h / 2 - 6))
  const valueAt = (x: number) => modAt(drone, index, clock, (x / w - NOW) * span)

  ctx.lineWidth = 1
  ctx.strokeStyle = palette.axis
  ctx.beginPath()
  ctx.moveTo(0, base)
  ctx.lineTo(w, base)
  ctx.stroke()

  ctx.lineJoin = 'round'
  ctx.lineWidth = 2
  ctx.strokeStyle = modColor(palette, index)
  for (const [from, to, alpha] of [
    [0, NOW, 1],
    [NOW, 1, 0.4],
  ] as const) {
    ctx.globalAlpha = alpha
    ctx.beginPath()
    ctx.moveTo(from * w, y(valueAt(from * w)))
    for (let x = from * w + 1.5; x <= to * w; x += 1.5) ctx.lineTo(x, y(valueAt(x)))
    ctx.stroke()
  }
  ctx.globalAlpha = 1

  ctx.beginPath()
  ctx.arc(NOW * w, y(valueAt(NOW * w)), 4.5, 0, Math.PI * 2)
  ctx.fillStyle = frame.clock ? palette.sound : palette.wave
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = palette.soundRing
  ctx.stroke()
}
