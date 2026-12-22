// A plucked string by Karplus-Strong: a burst of noise circulating in a delay line the length of one period, with a
// lowpass in the loop that takes the highs out a little more on every turn. Each pitch is rendered once, in JS, and
// played back as a buffer.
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
  body?: { hz: number; decay: number; gain: number }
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

const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

export const stringSeconds = (spec: PluckedString) => Math.min(Math.max(spec.decay, 0.2), MAX_SECONDS)

function string(into: Float32Array, spec: PluckedString, hz: number, sampleRate: number, next: () => number) {
  const period = sampleRate / hz
  // The lowpass (1 - s) x[n] + s x[n-1] delays by s samples and the allpass tunes the rest of the period.
  const s = 0.5 * (1 - Math.min(Math.max(spec.brightness, 0), 1))
  const delay = period - s
  const length = Math.max(2, Math.floor(delay - 0.5))
  const fraction = delay - length
  const a = (1 - fraction) / (1 + fraction)
  const gain = 10 ** (-3 / (Math.max(spec.decay, 0.05) * hz))

  // A soft pluck starts from duller noise: the same lowpass that dulls the loop, applied once to the burst.
  const soft = Math.min(0.9, 1.2 * (1 - Math.min(Math.max(spec.brightness, 0), 1)))
  const noise = Float32Array.from({ length }, next)
  for (let i = 1; i < length; i++) noise[i] = (1 - soft) * noise[i] + soft * noise[i - 1]
  const line = new Float32Array(length)
  const lag = Math.round(Math.min(Math.max(spec.pick, 0), 0.5) * length)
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

export function renderString(spec: PluckedString, midi: number, sampleRate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil(stringSeconds(spec) * sampleRate))
  const next = random(midi * 7919 + 1)
  const base = freq(midi)
  const courses = spec.courses ?? [0]
  for (const cents of courses) string(out, spec, base * 2 ** (cents / 1200), sampleRate, next)
  if (spec.body) {
    const { hz, decay, gain } = spec.body
    const strength = gain * Math.sqrt(courses.length)
    for (let n = 0; n < out.length; n++) {
      const t = n / sampleRate
      out[n] += strength * Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / decay)
    }
  }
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

const MAX_CACHED = 128
const cache = new WeakMap<PluckedString, Map<string, AudioBuffer>>()

// Every pitch of a sound is rendered once per sample rate and kept, the oldest ones go first.
export function pluckBuffer(ctx: BaseAudioContext, spec: PluckedString, midi: number): AudioBuffer {
  let buffers = cache.get(spec)
  if (!buffers) cache.set(spec, (buffers = new Map()))
  const key = `${midi}@${ctx.sampleRate}`
  let buffer = buffers.get(key)
  if (!buffer) {
    const samples = renderString(spec, midi, ctx.sampleRate)
    buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
    buffer.getChannelData(0).set(samples)
    if (buffers.size >= MAX_CACHED) buffers.delete(buffers.keys().next().value as string)
    buffers.set(key, buffer)
  }
  return buffer
}
