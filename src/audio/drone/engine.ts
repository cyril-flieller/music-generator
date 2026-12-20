import { puckAt } from '../../theory/drone/path'
import { DRONE_CATALOG, cornerMix } from '../../theory/drone/patch'
import { PARTIALS, type DroneParam, type FilterType, type Point, type SceneDrone } from '../../theory/droneTypes'

// Messages from the main thread. Times are AudioContext seconds, durations seconds.
export type DroneMessage =
  | { type: 'patch'; at: number; patch: SceneDrone; fade: number }
  | { type: 'notes'; at: number; voices: number[]; glide: number }
  | { type: 'clock'; at: number; bars: number; bpm: number }
  | { type: 'release'; at: number; fade: number }
  | { type: 'stop' }

interface Queued {
  frame: number
  msg: DroneMessage
}

const SLOTS = 2
const VOICES = 4
const OSCS = 16
export const STOP_FADE = 0.3
const MIN_FADE = 0.005
// Time constant of the parameter smoothing, in seconds.
const SMOOTH = 0.03
const HEADROOM = 0.35
const TAU = Math.PI * 2
// Partials fade out between these shares of the sample rate instead of folding back.
const NYQUIST_FADE = [0.4, 0.47]
// The lowest comb frequency sets the delay line length.
const COMB_LOW = 40
// Air flutter picks a new random depth this often, in Hz.
const FLUTTER_RATE = 9

// Smoothed controls of a slot, in their units.
const SW_LEVEL = 0
const COUNT = 1
const DETUNE = 2
const SHAPE = 3
const CUTOFF = 4
const RES = 5
const DRIVE = 6
const WIDTH = 7
const FILTER_ON = 8
const SWARM_ON = 9
const H_LEVEL = 10
const TILT = 11
const STRETCH = 12
const A_LEVEL = 13
const A_COLOR = 14
const FLUTTER = 15
const HARM_ON = 16
const AIR_ON = 17
const CONTROLS = 18

const CONTROL_PARAMS: [number, DroneParam][] = [
  [SW_LEVEL, 'swLevel'],
  [DETUNE, 'swDetune'],
  [SHAPE, 'swShape'],
  [CUTOFF, 'cutoff'],
  [RES, 'res'],
  [DRIVE, 'drive'],
  [WIDTH, 'width'],
  [H_LEVEL, 'hLevel'],
  [TILT, 'hTilt'],
  [STRETCH, 'hStretch'],
  [A_LEVEL, 'aLevel'],
  [A_COLOR, 'aColor'],
  [FLUTTER, 'aFlutter'],
]

const FILTERS: FilterType[] = ['lowpass', 'bandpass', 'formant', 'comb']
// The two formant peaks sit at the cutoff and this ratio above it.
const FORMANT_RATIO = 2.6

const polyBlep = (t: number, dt: number) => {
  if (t < dt) {
    const x = t / dt
    return x + x - x * x - 1
  }
  if (t > 1 - dt) {
    const x = (t - 1) / dt
    return x * x + x + x + 1
  }
  return 0
}

// One oscillator at phase p with increment dt. Shape runs 0 to 3 across sine, triangle, saw and pulse.
function wave(p: number, dt: number, shape: number): number {
  const i = shape >= 3 ? 2 : Math.floor(shape)
  const f = shape - i
  const a = pure(p, dt, i)
  return f <= 0 ? a : a + (pure(p, dt, i + 1) - a) * f
}

function pure(p: number, dt: number, kind: number): number {
  if (kind === 0) return Math.sin(TAU * p)
  if (kind === 1) return 1 - 4 * Math.abs(p - 0.5)
  if (kind === 2) return 2 * p - 1 - polyBlep(p, dt)
  const q = p + 0.5 >= 1 ? p - 0.5 : p + 0.5
  return (p < 0.5 ? 1 : -1) + polyBlep(p, dt) - polyBlep(q, dt)
}

// log(cosh(x)), the antiderivative of tanh, without overflow for large x.
const logCosh = (x: number) => {
  const a = Math.abs(x)
  return a > 12 ? a - Math.LN2 : Math.log(Math.cosh(x))
}

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)

const flush = (x: number) => (Math.abs(x) > 1e-20 && Number.isFinite(x) ? x : 0)

// Partial n (from 1) sits at n * (1 + stretch * (n - 1) / 60): a full stretch puts the 16th a quarter above harmonic.
export const partialRatio = (n: number, stretch: number) => n * (1 + (stretch * (n - 1)) / 60)

// A patch with different discrete settings crossfades into a second slot instead of changing in place.
const sameSound = (a: SceneDrone, b: SceneDrone) => a.filter === b.filter

// The drone synth, without any Web Audio type so it renders offline in tests. One instance per worklet node.
// Two slots let a stop or a patch with different discrete settings fade out while the next one fades in.
// Everything is allocated up front: process() creates no object.
export class DroneEngine {
  readonly rate: number
  private queue: Queued[] = []
  private patch: (SceneDrone | null)[] = [null, null]
  private filter = new Uint8Array(SLOTS)
  private gain = new Float64Array(SLOTS)
  private gainStep = new Float64Array(SLOTS)
  private gainLeft = new Float64Array(SLOTS)
  private releasing = new Uint8Array(SLOTS)
  private fresh = new Uint8Array(SLOTS)
  private midi = new Float64Array(SLOTS * VOICES)
  private midiStep = new Float64Array(SLOTS * VOICES)
  private midiLeft = new Float64Array(SLOTS * VOICES)
  private voiceGain = new Float64Array(SLOTS * VOICES)
  private phase = new Float64Array(SLOTS * VOICES * OSCS)
  // Harmonics: one rotating phasor per partial, its rotation and amplitude refreshed every block.
  private hx = new Float64Array(SLOTS * VOICES * PARTIALS)
  private hy = new Float64Array(SLOTS * VOICES * PARTIALS)
  private hc = new Float64Array(VOICES * PARTIALS)
  private hs = new Float64Array(VOICES * PARTIALS)
  private ha = new Float64Array(VOICES * PARTIALS)
  private hPan = new Float64Array(PARTIALS * 2)
  private ctl = new Float64Array(SLOTS * CONTROLS)
  private target = new Float64Array(CONTROLS)
  // Filter state per slot and channel: two state variable filters (the second one for the formant) and drive.
  private ic1 = new Float64Array(SLOTS * 2)
  private ic2 = new Float64Array(SLOTS * 2)
  private ic3 = new Float64Array(SLOTS * 2)
  private ic4 = new Float64Array(SLOTS * 2)
  private prevIn = new Float64Array(SLOTS * 2)
  private comb: Float32Array
  private combSize: number
  private combAt = new Int32Array(SLOTS * 2)
  // Air: noise generators, their band pass state and the flutter.
  private noise = new Uint32Array(SLOTS * 2)
  private airIc1 = new Float64Array(SLOTS * 2)
  private airIc2 = new Float64Array(SLOTS * 2)
  private flutter = new Float64Array(SLOTS)
  private flutterTo = new Float64Array(SLOTS)
  private flutterLeft = new Float64Array(SLOTS)
  private oscRatio = new Float64Array(OSCS)
  private oscPan = new Float64Array(OSCS * 2)
  private anchorFrame = 0
  private anchorBars = 0
  private bpm = 90
  private at: Point = [0, 0]

  constructor(rate: number) {
    this.rate = rate
    this.combSize = Math.ceil(rate / COMB_LOW) + 4
    this.comb = new Float32Array(SLOTS * 2 * this.combSize)
    let seed = 0x2545f491
    const next = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < this.phase.length; i++) this.phase[i] = next()
    for (let i = 0; i < this.hx.length; i++) {
      const a = next() * TAU
      this.hx[i] = Math.cos(a)
      this.hy[i] = Math.sin(a)
    }
    for (let i = 0; i < this.noise.length; i++) this.noise[i] = (next() * 4294967296) >>> 0 || 1
  }

  idle(): boolean {
    return this.queue.length === 0 && this.patch[0] === null && this.patch[1] === null
  }

  post(msg: DroneMessage) {
    if (msg.type === 'stop') {
      this.queue.length = 0
      for (let s = 0; s < SLOTS; s++) if (this.patch[s]) this.fadeTo(s, 0, STOP_FADE, true)
      return
    }
    const frame = Math.round(msg.at * this.rate)
    let i = this.queue.length
    while (i > 0 && this.queue[i - 1].frame > frame) i--
    this.queue.splice(i, 0, { frame, msg })
  }

  // Renders frames [0, n) of the block that starts at `frame`. Events land on their exact frame.
  process(left: Float32Array, right: Float32Array, n: number, frame: number) {
    left.fill(0, 0, n)
    right.fill(0, 0, n)
    let i = 0
    while (i < n) {
      while (this.queue.length > 0 && this.queue[0].frame <= frame + i) this.apply(this.queue.shift()!.msg, frame + i)
      const next = this.queue.length > 0 ? Math.min(n, this.queue[0].frame - frame) : n
      if (this.patch[0] || this.patch[1]) this.render(left, right, i, next, frame + i)
      i = next
    }
  }

  private fadeTo(s: number, value: number, seconds: number, release: boolean) {
    const frames = Math.max(1, Math.round(Math.max(MIN_FADE, seconds) * this.rate))
    this.gainStep[s] = (value - this.gain[s]) / frames
    this.gainLeft[s] = frames
    this.releasing[s] = release ? 1 : 0
  }

  private sounding(): number {
    for (let s = 0; s < SLOTS; s++) if (this.patch[s] && !this.releasing[s]) return s
    return -1
  }

  private start(s: number, patch: SceneDrone, fade: number, from: number, frame: number) {
    this.patch[s] = patch
    this.filter[s] = Math.max(0, FILTERS.indexOf(patch.filter))
    this.gain[s] = 0
    this.fresh[s] = from < 0 ? 1 : 0
    for (let v = 0; v < VOICES; v++) {
      const k = s * VOICES + v
      this.midi[k] = from < 0 ? 0 : this.midi[from * VOICES + v]
      this.midiLeft[k] = from < 0 ? 0 : this.midiLeft[from * VOICES + v]
      this.midiStep[k] = from < 0 ? 0 : this.midiStep[from * VOICES + v]
      this.voiceGain[k] = patch.notes.voices[v] ? 1 : 0
    }
    for (let c = s * 2; c < s * 2 + 2; c++) {
      this.ic1[c] = this.ic2[c] = this.ic3[c] = this.ic4[c] = this.prevIn[c] = 0
      this.airIc1[c] = this.airIc2[c] = 0
      this.comb.fill(0, c * this.combSize, (c + 1) * this.combSize)
      this.combAt[c] = 0
    }
    this.flutter[s] = this.flutterTo[s] = this.flutterLeft[s] = 0
    this.targets(s, this.bars(frame))
    for (let c = 0; c < CONTROLS; c++) this.ctl[s * CONTROLS + c] = this.target[c]
    this.fadeTo(s, 1, fade, false)
  }

  private apply(msg: DroneMessage, frame: number) {
    switch (msg.type) {
      case 'patch': {
        const live = this.sounding()
        const current = live < 0 ? null : this.patch[live]
        if (current && sameSound(current, msg.patch)) {
          this.patch[live] = msg.patch
          return
        }
        const free = this.patch[0] === null ? 0 : this.patch[1] === null ? 1 : this.gain[0] <= this.gain[1] ? 0 : 1
        const slot = free === live ? 1 - live : free
        if (live >= 0) this.fadeTo(live, 0, Math.max(0.05, msg.fade), true)
        this.start(slot, msg.patch, msg.fade, live, frame)
        return
      }
      case 'notes':
        for (let s = 0; s < SLOTS; s++) {
          if (!this.patch[s] || this.releasing[s]) continue
          const glide = this.fresh[s] ? 0 : Math.round(msg.glide * this.rate)
          for (let v = 0; v < VOICES; v++) {
            const k = s * VOICES + v
            const to = msg.voices[v] ?? this.midi[k]
            if (glide <= 0) {
              this.midi[k] = to
              this.midiLeft[k] = 0
            } else {
              this.midiStep[k] = (to - this.midi[k]) / glide
              this.midiLeft[k] = glide
            }
          }
          this.fresh[s] = 0
        }
        return
      case 'clock':
        this.anchorFrame = frame
        this.anchorBars = msg.bars
        this.bpm = msg.bpm
        return
      case 'release':
        for (let s = 0; s < SLOTS; s++) if (this.patch[s]) this.fadeTo(s, 0, msg.fade, true)
        return
    }
  }

  private bars(frame: number) {
    return this.anchorBars + ((frame - this.anchorFrame) / this.rate) * (this.bpm / 240)
  }

  private targets(s: number, bars: number) {
    const patch = this.patch[s]!
    const offsets = patch.offsets
    const at = puckAt(patch.path, patch.puck, bars, this.at)
    for (let i = 0; i < CONTROL_PARAMS.length; i++) {
      const [c, param] = CONTROL_PARAMS[i]
      const v = Math.min(100, Math.max(0, cornerMix(patch.corners[param], at) + (offsets[param] ?? 0)))
      this.target[c] = DRONE_CATALOG[param].value(v)
    }
    const voices = Math.min(100, Math.max(0, cornerMix(patch.corners.swVoices, at) + (offsets.swVoices ?? 0)))
    this.target[COUNT] = 1 + voices * 0.15
    this.target[FILTER_ON] = patch.layers.filter ? 1 : 0
    this.target[SWARM_ON] = patch.layers.swarm ? 1 : 0
    this.target[HARM_ON] = patch.layers.harmonics ? 1 : 0
    this.target[AIR_ON] = patch.layers.air ? 1 : 0
  }

  private render(left: Float32Array, right: Float32Array, from: number, to: number, frame: number) {
    const n = to - from
    const rate = this.rate
    const k = 1 - Math.exp(-n / (rate * SMOOTH))
    for (let s = 0; s < SLOTS; s++) {
      const patch = this.patch[s]
      if (!patch) continue
      const base = s * CONTROLS
      const cutoffFrom = this.ctl[base + CUTOFF]
      this.targets(s, this.bars(frame))
      for (let c = 0; c < CONTROLS; c++) this.ctl[base + c] += (this.target[c] - this.ctl[base + c]) * k
      const count = this.ctl[base + COUNT]
      const detune = this.ctl[base + DETUNE]
      const shape = this.ctl[base + SHAPE]
      const width = this.ctl[base + WIDTH]
      const filterOn = this.ctl[base + FILTER_ON]
      const drive = Math.pow(10, this.ctl[base + DRIVE] / 20)
      const makeup = 1 / Math.sqrt(drive)
      // Resonance peaks at about q times the input at the cutoff: the makeup gain pays half of it back.
      const res = this.ctl[base + RES]
      const q = 0.5 + res * 7.5
      const damp = 1 / q
      const resMakeup = 1 / Math.sqrt(Math.max(1, q))
      const cutoffTo = this.ctl[base + CUTOFF]
      const oscs = Math.ceil(count)
      const swGain = (this.ctl[base + SW_LEVEL] * this.ctl[base + SWARM_ON] * HEADROOM) / Math.sqrt(count * VOICES)
      const harmGain = this.harmonics(s, patch, width) * this.ctl[base + H_LEVEL] * this.ctl[base + HARM_ON]
      const airGain = this.ctl[base + A_LEVEL] * this.ctl[base + AIR_ON] * HEADROOM * 0.6
      const airF = Math.tan((Math.PI * Math.min(rate * 0.45, this.ctl[base + A_COLOR])) / rate)
      const airA1 = 1 / (1 + airF * (airF + 1.2))
      const airWidth = Math.min(1, width)
      this.flutterLeft[s] -= n
      if (this.flutterLeft[s] <= 0) {
        this.flutterLeft[s] += rate / FLUTTER_RATE
        this.flutterTo[s] = this.random(s * 2)
      }
      this.flutter[s] += (this.flutterTo[s] - this.flutter[s]) * Math.min(1, (n * FLUTTER_RATE * 2) / rate)
      const airAmp = airGain * (1 - this.ctl[base + FLUTTER] * 0.85 * this.flutter[s])
      for (let o = 0; o < oscs; o++) {
        const rank = Math.ceil(o / 2)
        const side = o % 2 === 1 ? 1 : -1
        this.oscRatio[o] = Math.pow(2, (side * rank * detune) / 8 / 1200)
        const pan = Math.min(1, (width * rank) / 8) * side
        this.oscPan[o * 2] = Math.cos(((pan + 1) * Math.PI) / 4)
        this.oscPan[o * 2 + 1] = Math.sin(((pan + 1) * Math.PI) / 4)
      }
      for (let v = 0; v < VOICES; v++) {
        const target = patch.notes.voices[v] ? 1 : 0
        this.voiceGain[s * VOICES + v] += (target - this.voiceGain[s * VOICES + v]) * k
      }
      const type = this.filter[s]
      for (let i = from; i < to; i++) {
        let l = 0
        let r = 0
        let hl = 0
        let hr = 0
        for (let v = 0; v < VOICES; v++) {
          const kv = s * VOICES + v
          if (this.midiLeft[kv] > 0) {
            this.midi[kv] += this.midiStep[kv]
            this.midiLeft[kv]--
          }
          const vg = this.voiceGain[kv]
          if (vg < 1e-4 || this.midi[kv] <= 0) continue
          if (swGain > 0) {
            const hz = midiHz(this.midi[kv])
            for (let o = 0; o < oscs; o++) {
              const amp = Math.min(1, count - o) * vg
              if (amp <= 0) break
              const ph = kv * OSCS + o
              const dt = Math.min(0.45, (hz * this.oscRatio[o]) / rate)
              const p = this.phase[ph]
              const x = wave(p, dt, shape) * amp
              l += x * this.oscPan[o * 2]
              r += x * this.oscPan[o * 2 + 1]
              const next = p + dt
              this.phase[ph] = next >= 1 ? next - 1 : next
            }
          }
          if (harmGain > 0) {
            for (let h = 0; h < PARTIALS; h++) {
              const a = this.ha[v * PARTIALS + h] * vg
              if (a <= 0) continue
              const ph = kv * PARTIALS + h
              const c = this.hc[v * PARTIALS + h]
              const sn = this.hs[v * PARTIALS + h]
              const x = this.hx[ph]
              const y = this.hy[ph]
              this.hx[ph] = x * c - y * sn
              this.hy[ph] = x * sn + y * c
              hl += y * a * this.hPan[h * 2]
              hr += y * a * this.hPan[h * 2 + 1]
            }
          }
        }
        let al = 0
        let ar = 0
        if (airAmp > 0) {
          const nl = this.random(s * 2) * 2 - 1
          const nr = nl + (this.random(s * 2 + 1) * 2 - 1 - nl) * airWidth
          al = this.airBand(s * 2, nl, airF, airA1) * airAmp
          ar = this.airBand(s * 2 + 1, nr, airF, airA1) * airAmp
        }
        if (this.gainLeft[s] > 0) {
          this.gain[s] += this.gainStep[s]
          this.gainLeft[s]--
          if (this.gainLeft[s] <= 0 && this.releasing[s]) {
            this.gain[s] = 0
            this.patch[s] = null
          }
        }
        const g = this.gain[s]
        const t = (i - from + 1) / n
        const cutoff = Math.min(rate * 0.45, cutoffFrom + (cutoffTo - cutoffFrom) * t)
        const inL = (l * swGain + hl * harmGain + al) * g
        const inR = (r * swGain + hr * harmGain + ar) * g
        left[i] += this.chain(s * 2, inL, drive, makeup, cutoff, damp, resMakeup, res, type, filterOn)
        right[i] += this.chain(s * 2 + 1, inR, drive, makeup, cutoff, damp, resMakeup, res, type, filterOn)
        if (!this.patch[s]) break
      }
      for (let v = 0; v < VOICES; v++) {
        for (let h = 0; h < PARTIALS; h++) {
          const ph = (s * VOICES + v) * PARTIALS + h
          const m = Math.hypot(this.hx[ph], this.hy[ph]) || 1
          this.hx[ph] /= m
          this.hy[ph] /= m
        }
      }
    }
  }

  // Refreshes the partial rotations and amplitudes of a slot for this block. Returns the gain that keeps the layer
  // about as loud whatever the table, the tilt and the number of voices.
  private harmonics(s: number, patch: SceneDrone, width: number): number {
    const base = s * CONTROLS
    const tilt = this.ctl[base + TILT]
    const stretch = this.ctl[base + STRETCH]
    const rate = this.rate
    let power = 0
    for (let h = 0; h < PARTIALS; h++) {
      const a = (patch.partials[h] / 100) * Math.pow(10, (tilt * Math.log2(h + 1)) / 20)
      power += a * a
      const rank = Math.ceil(h / 2)
      const pan = Math.min(1, (width * rank) / 8) * (h % 2 === 1 ? 1 : -1)
      this.hPan[h * 2] = Math.cos(((pan + 1) * Math.PI) / 4)
      this.hPan[h * 2 + 1] = Math.sin(((pan + 1) * Math.PI) / 4)
    }
    for (let v = 0; v < VOICES; v++) {
      const m = this.midi[s * VOICES + v]
      const f0 = m > 0 ? midiHz(m) : 0
      for (let h = 0; h < PARTIALS; h++) {
        const n = h + 1
        const hz = f0 * partialRatio(n, stretch)
        const edge = (hz / rate - NYQUIST_FADE[0]) / (NYQUIST_FADE[1] - NYQUIST_FADE[0])
        const fold = edge <= 0 ? 1 : edge >= 1 ? 0 : 1 - edge
        const a = f0 > 0 ? (patch.partials[h] / 100) * Math.pow(10, (tilt * Math.log2(n)) / 20) * fold : 0
        const w = (TAU * Math.min(hz, rate * 0.49)) / rate
        this.hc[v * PARTIALS + h] = Math.cos(w)
        this.hs[v * PARTIALS + h] = Math.sin(w)
        this.ha[v * PARTIALS + h] = a
      }
    }
    return power > 0 ? HEADROOM / Math.sqrt(power * VOICES) : 0
  }

  // A xorshift step in 0..1 for noise generator c.
  private random(c: number): number {
    let x = this.noise[c]
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    this.noise[c] = x >>> 0
    return this.noise[c] / 4294967296
  }

  private airBand(c: number, x: number, f: number, a1: number): number {
    const v3 = x - this.airIc2[c]
    const v1 = a1 * this.airIc1[c] + f * a1 * v3
    const v2 = this.airIc2[c] + f * v1
    this.airIc1[c] = flush(2 * v1 - this.airIc1[c])
    this.airIc2[c] = flush(2 * v2 - this.airIc2[c])
    return v1
  }

  // Drive through an antiderivative tanh, then the filter, mixed with the dry signal by on.
  private chain(
    c: number,
    x: number,
    drive: number,
    makeup: number,
    cutoff: number,
    damp: number,
    resMakeup: number,
    res: number,
    type: number,
    on: number,
  ) {
    const u = x * drive
    const prev = this.prevIn[c]
    const d = u - prev
    const shaped = Math.abs(d) < 1e-6 ? Math.tanh((u + prev) / 2) : (logCosh(u) - logCosh(prev)) / d
    this.prevIn[c] = u
    const y = shaped * makeup
    if (on <= 0) return y
    let filtered: number
    if (type === 3) filtered = this.combFilter(c, y, cutoff, res)
    else {
      const f = Math.tan((Math.PI * cutoff) / this.rate)
      const a1 = 1 / (1 + f * (f + damp))
      const v3 = y - this.ic2[c]
      const v1 = a1 * this.ic1[c] + f * a1 * v3
      const v2 = this.ic2[c] + f * v1
      this.ic1[c] = flush(2 * v1 - this.ic1[c])
      this.ic2[c] = flush(2 * v2 - this.ic2[c])
      if (type === 0) filtered = v2 * resMakeup
      else if (type === 1) filtered = v1 * damp
      else {
        // The second formant, a narrower peak higher up.
        const f2 = Math.tan((Math.PI * Math.min(this.rate * 0.45, cutoff * FORMANT_RATIO)) / this.rate)
        const damp2 = damp * 0.7
        const b1 = 1 / (1 + f2 * (f2 + damp2))
        const w3 = y - this.ic4[c]
        const w1 = b1 * this.ic3[c] + f2 * b1 * w3
        const w2 = this.ic4[c] + f2 * w1
        this.ic3[c] = flush(2 * w1 - this.ic3[c])
        this.ic4[c] = flush(2 * w2 - this.ic4[c])
        filtered = (v1 * damp + w1 * damp2 * 0.6) * 0.8
      }
    }
    return filtered * on + y * (1 - on)
  }

  // A feedback comb tuned to the cutoff: resonance sets the feedback, the output is scaled back to unity.
  private combFilter(c: number, x: number, cutoff: number, res: number): number {
    const size = this.combSize
    const start = c * size
    const delay = Math.min(size - 2, Math.max(2, this.rate / cutoff))
    const fb = res * 0.92
    let read = this.combAt[c] - delay
    if (read < 0) read += size
    const i = Math.floor(read)
    const frac = read - i
    const a = this.comb[start + i]
    const b = this.comb[start + (i + 1 === size ? 0 : i + 1)]
    const delayed = a + (b - a) * frac
    const y = x + fb * delayed
    this.comb[start + this.combAt[c]] = flush(y)
    this.combAt[c] = this.combAt[c] + 1 === size ? 0 : this.combAt[c] + 1
    return y * (1 - fb) * 1.4
  }
}
