import { puckAt } from '../../theory/drone/path'
import { DRONE_CATALOG, cornerMix } from '../../theory/drone/patch'
import type { DroneParam, Point, SceneDrone } from '../../theory/droneTypes'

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

// Smoothed controls of a slot, in their units.
const LEVEL = 0
const COUNT = 1
const DETUNE = 2
const SHAPE = 3
const CUTOFF = 4
const RES = 5
const DRIVE = 6
const WIDTH = 7
const FILTER_ON = 8
const SWARM_ON = 9
const CONTROLS = 10

const CONTROL_PARAMS: [number, DroneParam][] = [
  [LEVEL, 'swLevel'],
  [DETUNE, 'swDetune'],
  [SHAPE, 'swShape'],
  [CUTOFF, 'cutoff'],
  [RES, 'res'],
  [DRIVE, 'drive'],
  [WIDTH, 'width'],
]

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

const sameSound = (a: SceneDrone, b: SceneDrone) => a.filter === b.filter

// The drone synth, without any Web Audio type so it renders offline in tests. One instance per worklet node.
// Two slots let a stop or a patch with different discrete settings fade out while the next one fades in.
export class DroneEngine {
  readonly rate: number
  private queue: Queued[] = []
  private patch: (SceneDrone | null)[] = [null, null]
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
  private ctl = new Float64Array(SLOTS * CONTROLS)
  private target = new Float64Array(CONTROLS)
  // Filter and drive state per slot and channel.
  private ic1 = new Float64Array(SLOTS * 2)
  private ic2 = new Float64Array(SLOTS * 2)
  private prevIn = new Float64Array(SLOTS * 2)
  private oscRatio = new Float64Array(OSCS)
  private oscPan = new Float64Array(OSCS * 2)
  private anchorFrame = 0
  private anchorBars = 0
  private bpm = 90
  private at: Point = [0, 0]

  constructor(rate: number) {
    this.rate = rate
    let seed = 0x2545f491
    for (let i = 0; i < this.phase.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      this.phase[i] = seed / 4294967296
    }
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

  // Renders frames [0, n) of the block that starts at `frame`, adding nothing when idle.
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
    this.gain[s] = 0
    this.fresh[s] = from < 0 ? 1 : 0
    for (let v = 0; v < VOICES; v++) {
      const k = s * VOICES + v
      this.midi[k] = from < 0 ? 0 : this.midi[from * VOICES + v]
      this.midiLeft[k] = from < 0 ? 0 : this.midiLeft[from * VOICES + v]
      this.midiStep[k] = from < 0 ? 0 : this.midiStep[from * VOICES + v]
      this.voiceGain[k] = patch.notes.voices[v] ? 1 : 0
    }
    this.ic1[s * 2] = this.ic1[s * 2 + 1] = this.ic2[s * 2] = this.ic2[s * 2 + 1] = 0
    this.prevIn[s * 2] = this.prevIn[s * 2 + 1] = 0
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
      const level = this.ctl[base + LEVEL] * this.ctl[base + SWARM_ON]
      const count = this.ctl[base + COUNT]
      const detune = this.ctl[base + DETUNE]
      const shape = this.ctl[base + SHAPE]
      const width = this.ctl[base + WIDTH]
      const filterOn = this.ctl[base + FILTER_ON]
      const drive = Math.pow(10, this.ctl[base + DRIVE] / 20)
      const makeup = 1 / Math.sqrt(drive)
      // Resonance peaks at about q times the input at the cutoff: the makeup gain pays half of it back.
      const q = 0.5 + this.ctl[base + RES] * 7.5
      const damp = 1 / q
      const resMakeup = 1 / Math.sqrt(Math.max(1, q))
      const band = patch.filter === 'bandpass' ? damp : 0
      const cutoffTo = this.ctl[base + CUTOFF]
      const oscs = Math.ceil(count)
      const norm = HEADROOM / Math.sqrt(count * VOICES)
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
      for (let i = from; i < to; i++) {
        let l = 0
        let r = 0
        for (let v = 0; v < VOICES; v++) {
          const kv = s * VOICES + v
          if (this.midiLeft[kv] > 0) {
            this.midi[kv] += this.midiStep[kv]
            this.midiLeft[kv]--
          }
          const vg = this.voiceGain[kv]
          if (vg < 1e-4 || this.midi[kv] <= 0) continue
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
        if (this.gainLeft[s] > 0) {
          this.gain[s] += this.gainStep[s]
          this.gainLeft[s]--
          if (this.gainLeft[s] <= 0 && this.releasing[s]) {
            this.gain[s] = 0
            this.patch[s] = null
          }
        }
        const g = this.gain[s] * level * norm
        const t = (i - from + 1) / n
        const cutoff = Math.min(rate * 0.45, cutoffFrom + (cutoffTo - cutoffFrom) * t)
        const f = Math.tan((Math.PI * cutoff) / rate)
        const a1 = 1 / (1 + f * (f + damp))
        l = this.voice(s * 2, l * g, drive, makeup, f, a1, resMakeup, band, filterOn)
        r = this.voice(s * 2 + 1, r * g, drive, makeup, f, a1, resMakeup, band, filterOn)
        left[i] += l
        right[i] += r
        if (!this.patch[s]) break
      }
    }
  }

  // Drive through an antiderivative tanh, then a state variable filter, mixed with the dry signal by filterOn.
  // Band pass is scaled to unity at its peak. Formant and comb play as a low pass for now.
  private voice(
    c: number,
    x: number,
    drive: number,
    makeup: number,
    f: number,
    a1: number,
    res: number,
    band: number,
    on: number,
  ) {
    const u = x * drive
    const prev = this.prevIn[c]
    const d = u - prev
    const shaped = Math.abs(d) < 1e-6 ? Math.tanh((u + prev) / 2) : (logCosh(u) - logCosh(prev)) / d
    this.prevIn[c] = u
    const y = shaped * makeup
    const v3 = y - this.ic2[c]
    const v1 = a1 * this.ic1[c] + f * a1 * v3
    const v2 = this.ic2[c] + f * v1
    this.ic1[c] = 2 * v1 - this.ic1[c]
    this.ic2[c] = 2 * v2 - this.ic2[c]
    // A NaN would silence the filter for good, a denormal would slow it down.
    if (!(Math.abs(this.ic1[c]) > 1e-20) || !Number.isFinite(this.ic1[c])) this.ic1[c] = 0
    if (!(Math.abs(this.ic2[c]) > 1e-20) || !Number.isFinite(this.ic2[c])) this.ic2[c] = 0
    const filtered = band > 0 ? v1 * band : v2 * res
    return filtered * on + y * (1 - on)
  }
}
