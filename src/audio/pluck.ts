// A plucked string by Karplus-Strong: a burst of noise circulating in a delay line the length of one period, with a
// lowpass in the loop that takes the highs out a little more on every turn. Each pitch is rendered once, in JS, and
// played back as a buffer.
export interface PluckedBody {
  hz: number
  decay: number
  gain: number
  // The share of the pitch the mode starts above and falls from, as the skin of a banjo does when it is struck.
  glide?: number
}

export interface PluckedString {
  // Seconds for the string to fall by 60 dB.
  decay: number
  // How much of the highs survive a turn of the loop: 0 is dull, 1 is the brightest the loop allows.
  brightness: number
  // Where along the string it is plucked, from 0 (nowhere, a bare burst) to 0.5 (the middle). Near the bridge is thin.
  pick: number
  // Detune in cents of each string that sounds together, one at 0 when absent. A mandolin course is two of them.
  courses?: number[]
  // The wood or the skin ringing under the string: a sine at a fixed pitch that dies away, whatever the note.
  body?: PluckedBody
  // Several of them, for an instrument that rings in more than one place.
  bodies?: PluckedBody[]
  // The snap of the pick or the tangent: a burst of noise rung through a resonator at this pitch.
  tick?: { hz: number; decay: number; gain: number }
  // Where along the string a pickup listens, as a share of the period: it puts a comb of notches in the sound.
  pickup?: number
  // How much the pick position drifts from one note to the next, as a share of the string.
  wander?: number
  // How many different renders of the same note take turns, so a repeat is not the same samples.
  variants?: number
  // How much a note dies sooner as it climbs, as an exponent on its distance from G3: 0 rings as long on every pitch.
  decayKey?: number
  // The drum head or the top under the string: resonances that color what the string gives them, each a peak at `hz`
  // of width hz / q, added to the sound at `gain` times the string.
  head?: { hz: number; q: number; gain: number }[]
  // Open strings that ring along with the note, as narrow resonators fed by the string: their pitches in Hz, the
  // seconds they take to fall by 60 dB, and how much of the string they take up.
  sympathetic?: { hz: number[]; decay: number; coupling: number }
  // The seconds a note takes to fade once its written length is over, in place of the short release of the voice.
  // The string keeps ringing meanwhile, until the same pitch is plucked again.
  letRing?: number
  // How many notes of the sound may ring at once, the oldest one fading when there are more.
  voices?: number
  // Seconds between two strings of a strummed chord.
  strum?: number
}

// The longest a note rings, so a long decay does not cost memory for a tail nobody hears.
const MAX_SECONDS = 2.5
const FADE = 0.01
// The level of the first quarter second, so a note is as loud as the next whatever the noise it starts from. The few
// samples of the burst that go over the peak are rounded off, which keeps the snap of the pick.
const TARGET_RMS = 0.26
const PEAK = 0.9

// A small seeded generator: the same note is always the same samples.
function random(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1
  }
}

// A velocity is rendered as one of three plucks, so a pitch costs at most three buffers.
const BUCKETS = [0.4, 0.7, 1]
const bucketOf = (velocity: number) => (velocity < 0.55 ? 0 : velocity < 0.85 ? 1 : 2)

const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

export const stringSeconds = (spec: PluckedString) => Math.min(Math.max(spec.decay, 0.2), MAX_SECONDS)

function string(
  into: Float32Array,
  spec: PluckedString,
  hz: number,
  sampleRate: number,
  next: () => number,
  velocity: number,
  pick: number,
) {
  const period = sampleRate / hz
  // The lowpass (1 - s) x[n] + s x[n-1] delays by s samples and the allpass tunes the rest of the period.
  const s = 0.5 * (1 - Math.min(Math.max(spec.brightness, 0), 1))
  const delay = period - s
  const length = Math.max(2, Math.floor(delay - 0.5))
  const fraction = delay - length
  const a = (1 - fraction) / (1 + fraction)
  const decay = spec.decay * Math.min(Math.max((freq(55) / hz) ** (spec.decayKey ?? 0), 0.5), 1.5)
  const gain = 10 ** (-3 / (Math.max(decay, 0.05) * hz))

  // A soft pluck starts from duller noise: the same lowpass that dulls the loop, applied once to the burst.
  const base = Math.min(0.9, 1.2 * (1 - Math.min(Math.max(spec.brightness, 0), 1)))
  // A gentle touch plucks with duller noise still, the full velocity keeps the burst as it is.
  const soft = base + (0.95 - base) * 0.8 * (1 - velocity)
  const noise = Float32Array.from({ length }, next)
  for (let i = 1; i < length; i++) noise[i] = (1 - soft) * noise[i] + soft * noise[i - 1]
  const line = new Float32Array(length)
  const lag = Math.round(Math.min(Math.max(pick, 0), 0.5) * length)
  let mean = 0
  for (let i = 0; i < length; i++) {
    line[i] = noise[i] - (lag > 0 ? noise[(i - lag + length) % length] : 0)
    mean += line[i]
  }
  mean /= length
  for (let i = 0; i < length; i++) line[i] -= mean

  let previous = 0
  let allpassIn = 0
  let allpassOut = 0
  for (let n = 0, i = 0; n < into.length; n++, i = i + 1 === length ? 0 : i + 1) {
    const out = line[i]
    into[n] += out
    const low = (1 - s) * out + s * previous
    previous = out
    const tuned = a * low + allpassIn - a * allpassOut
    allpassIn = low
    allpassOut = tuned
    line[i] = gain * tuned
  }
}

// A bandpass of two poles and two zeros at `hz` that falls by 60 dB in `t60` seconds, of unit gain at its pitch.
function resonate(input: Float32Array, hz: number, t60: number, sampleRate: number) {
  const r = 10 ** (-3 / (t60 * sampleRate))
  const theta = (2 * Math.PI * hz) / sampleRate
  const a1 = 2 * r * Math.cos(theta)
  const a2 = -r * r
  const b0 = ((1 - r) * Math.sqrt(1 + r * r - 2 * r * Math.cos(2 * theta))) / (2 * Math.sin(theta))
  const out = new Float32Array(input.length)
  let y1 = 0
  let y2 = 0
  for (let n = 0; n < input.length; n++) {
    const y = b0 * (input[n] - (n > 1 ? input[n - 2] : 0)) + a1 * y1 + a2 * y2
    y2 = y1
    y1 = y
    out[n] = y
  }
  return out
}

// A notch every 1/lag of the sampling rate: what a pickup hears of a string, read at a point along it.
function comb(samples: Float32Array, lag: number) {
  if (lag < 1) return
  for (let n = samples.length - 1; n >= lag; n--) samples[n] -= samples[n - lag]
}

// A decaying sine added to the string. With a glide the mode starts above its pitch and falls onto it.
function ring(samples: Float32Array, body: PluckedBody, strength: number, sampleRate: number) {
  const glide = body.glide ?? 0
  let phase = 0
  for (let n = 0; n < samples.length; n++) {
    const t = n / sampleRate
    const decay = Math.exp(-t / body.decay)
    samples[n] += strength * body.gain * Math.sin(phase) * decay
    phase += (2 * Math.PI * body.hz * (1 + glide * decay)) / sampleRate
  }
}

// Noise under a fast envelope, rung through a two-pole resonator at the pitch of the tick.
function knock(
  samples: Float32Array,
  tick: { hz: number; decay: number; gain: number },
  sampleRate: number,
  next: () => number,
) {
  const radius = 0.92
  const a1 = 2 * radius * Math.cos((2 * Math.PI * tick.hz) / sampleRate)
  const a2 = -radius * radius
  let y1 = 0
  let y2 = 0
  const length = Math.min(samples.length, Math.ceil(tick.decay * 8 * sampleRate))
  for (let n = 0; n < length; n++) {
    const y = (1 - radius) * next() * Math.exp(-n / sampleRate / tick.decay) + a1 * y1 + a2 * y2
    y2 = y1
    y1 = y
    samples[n] += tick.gain * 4 * y
  }
}

export function renderString(
  spec: PluckedString,
  midi: number,
  sampleRate: number,
  velocity = 1,
  variant = 0,
): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil(stringSeconds(spec) * sampleRate))
  const seed = midi * 7919 + 1 + variant * 104729
  const next = random(seed)
  const drift = random(seed ^ 0x5bd1e995)
  const base = freq(midi)
  const courses = spec.courses ?? [0]
  const touch = BUCKETS[bucketOf(velocity)]
  for (const cents of courses) {
    const pick = spec.pick + (spec.wander ? spec.wander * spec.pick * drift() : 0)
    string(out, spec, base * 2 ** (cents / 1200), sampleRate, next, touch, pick)
  }
  if (spec.pickup) comb(out, Math.round((spec.pickup * sampleRate) / base))
  if (spec.head || spec.sympathetic) {
    const dry = Float32Array.from(out)
    for (const mode of spec.head ?? []) {
      // A peak of width hz / q rings for q / (pi hz) seconds, 60 dB down in about 2.2 times that.
      const ring = resonate(dry, mode.hz, (2.2 * mode.q) / (Math.PI * mode.hz), sampleRate)
      for (let n = 0; n < out.length; n++) out[n] += mode.gain * ring[n]
    }
    if (spec.sympathetic) {
      for (const hz of spec.sympathetic.hz) {
        const ring = resonate(dry, hz, spec.sympathetic.decay, sampleRate)
        for (let n = 0; n < out.length; n++) out[n] += spec.sympathetic.coupling * ring[n]
      }
    }
  }
  const bodies = spec.bodies ?? (spec.body ? [spec.body] : [])
  for (const body of bodies) ring(out, body, Math.sqrt(courses.length) * (0.6 + 0.4 * touch), sampleRate)
  if (spec.tick) knock(out, spec.tick, sampleRate, drift)
  const head = Math.min(out.length, Math.round(sampleRate / 4))
  let energy = 0
  for (let n = 0; n < head; n++) energy += out[n] * out[n]
  const scale = TARGET_RMS / Math.sqrt(energy / head)
  const fade = Math.min(out.length, Math.round(FADE * sampleRate))
  for (let n = 0; n < out.length; n++) {
    const tail = n >= out.length - fade ? (out.length - 1 - n) / fade : 1
    out[n] = PEAK * Math.tanh((out[n] * scale) / PEAK) * tail
  }
  return out
}

// A string keeps at most this many buffers, and all the strings together this many bytes.
const MAX_CACHED = 128
const MAX_BYTES = 64 * 2 ** 20

interface Held {
  buffers: Map<string, AudioBuffer>
  key: string
  bytes: number
}

const cache = new WeakMap<PluckedString, Map<string, AudioBuffer>>()
const turns = new WeakMap<PluckedString, Map<string, number>>()
let held: Held[] = []
let heldBytes = 0

function forget(entry: Held) {
  entry.buffers.delete(entry.key)
  heldBytes -= entry.bytes
  held = held.filter((h) => h !== entry)
}

// Every pitch of a sound is rendered once per sample rate, velocity bucket and variant, and kept, the oldest ones go
// first. A repeat of a note takes the next variant, so the same pluck is not heard twice in a row.
export function pluckBuffer(ctx: BaseAudioContext, spec: PluckedString, midi: number, velocity = 1): AudioBuffer {
  let buffers = cache.get(spec)
  if (!buffers) cache.set(spec, (buffers = new Map()))
  const bucket = bucketOf(velocity)
  const note = `${midi}@${ctx.sampleRate}@${bucket}`
  const count = Math.max(1, Math.round(spec.variants ?? 1))
  let counters = turns.get(spec)
  if (!counters) turns.set(spec, (counters = new Map()))
  const turn = counters.get(note) ?? 0
  counters.set(note, (turn + 1) % count)
  const key = `${note}@${turn}`
  let buffer = buffers.get(key)
  if (!buffer) {
    const samples = renderString(spec, midi, ctx.sampleRate, velocity, turn)
    buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
    buffer.getChannelData(0).set(samples)
    const own = held.filter((h) => h.buffers === buffers)
    if (own.length >= MAX_CACHED) forget(own[0])
    const bytes = samples.length * 4
    while (held.length > 0 && heldBytes + bytes > MAX_BYTES) forget(held[0])
    buffers.set(key, buffer)
    held.push({ buffers, key, bytes })
    heldBytes += bytes
  }
  return buffer
}

// What the cache holds, for the tests.
export const pluckCacheBytes = () => heldBytes
