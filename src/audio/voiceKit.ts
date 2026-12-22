// What a synthesis engine is given to play one note.
export interface Voice {
  ctx: AudioContext
  // Where the sound goes in, ahead of the filter and the envelope of the note.
  input: AudioNode
  // The master, for what has to bypass the envelope: a click, a pop.
  out: AudioNode
  // The gain of the note once the velocity is in.
  peak: number
  // A detune in cents that follows the vibrato of the instrument, when it has one.
  vibrato: GainNode | null
  midi: number
  start: number
  end: number
  release: number
  velocity: number
}

export const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
export const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1)

// The time constant of an exponential that falls by 60 dB in `t60` seconds.
export const tau = (t60: number) => Math.max(t60, 0.002) / Math.log(1000)

const noises = new WeakMap<BaseAudioContext, AudioBuffer>()

// One second of noise from a fixed seed, so a click or a breath is the same on every render.
export function noiseBuffer(ctx: BaseAudioContext) {
  let buffer = noises.get(ctx)
  if (!buffer) {
    buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate), ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let seed = 0x1badb002
    for (let i = 0; i < data.length; i++) {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      data[i] = (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1
    }
    noises.set(ctx, buffer)
  }
  return buffer
}

// A burst of noise through a filter into `into`, falling by 60 dB in `t60` seconds. Where the burst starts in the
// noise depends on the note, so two notes do not carry the same grain.
export function burst(
  voice: Voice,
  into: AudioNode,
  options: { type: BiquadFilterType; hz: number; q?: number; gain: number; t60: number; offset?: number },
): AudioScheduledSourceNode {
  const { ctx, start } = voice
  const source = ctx.createBufferSource()
  source.buffer = noiseBuffer(ctx)
  const filter = ctx.createBiquadFilter()
  filter.type = options.type
  filter.frequency.value = options.hz
  filter.Q.value = options.q ?? 0.7
  const env = ctx.createGain()
  env.gain.setValueAtTime(options.gain, start)
  env.gain.setTargetAtTime(0, start, tau(options.t60))
  source.connect(filter).connect(env).connect(into)
  source.start(start, (options.offset ?? 0) % 0.5)
  source.stop(start + options.t60 * 1.5 + 0.05)
  return source
}
