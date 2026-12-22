export type Call = [method: 'set' | 'ramp' | 'target' | 'exp', value: number, time: number, constant?: number]

export class FakeParam {
  value = 0
  calls: Call[] = []
  setValueAtTime(v: number, t: number) {
    this.calls.push(['set', v, t])
    return this
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.calls.push(['ramp', v, t])
    return this
  }
  exponentialRampToValueAtTime(v: number, t: number) {
    this.calls.push(['exp', v, t])
    return this
  }
  setTargetAtTime(v: number, t: number, c: number) {
    this.calls.push(['target', v, t, c])
    return this
  }
  // The value the param is set to first, whether by assignment or by a call.
  get first() {
    return this.calls.find(([m]) => m === 'set')?.[1] ?? this.value
  }
}

export class FakeNode {
  type = ''
  loop = false
  buffer: unknown = null
  wave: unknown = null
  curve: unknown = null
  frequency = new FakeParam()
  gain = new FakeParam()
  detune = new FakeParam()
  Q = new FakeParam()
  to: unknown[] = []
  started: number[] = []
  stopped: number[] = []
  onended: (() => void) | null = null
  readonly kind: string
  constructor(kind: string) {
    this.kind = kind
  }
  connect<T>(target: T): T {
    this.to.push(target)
    return target
  }
  disconnect() {}
  start(t = 0) {
    this.started.push(t)
  }
  stop(t = 0) {
    this.stopped.push(t)
  }
  setPeriodicWave(wave: unknown) {
    this.wave = wave
  }
}

export interface FakeContext {
  ctx: AudioContext
  nodes: FakeNode[]
  of: (kind: string) => FakeNode[]
}

export function fakeContext(sampleRate = 48000): FakeContext {
  const nodes: FakeNode[] = []
  const make = (kind: string) => () => {
    const n = new FakeNode(kind)
    nodes.push(n)
    return n
  }
  const ctx = {
    sampleRate,
    currentTime: 0,
    createGain: make('gain'),
    createOscillator: make('oscillator'),
    createBiquadFilter: make('biquad'),
    createBufferSource: make('bufferSource'),
    createWaveShaper: make('shaper'),
    createBuffer: (_: number, length: number, rate: number) => {
      const data = new Float32Array(length)
      return { length, sampleRate: rate, getChannelData: () => data }
    },
    createPeriodicWave: (real: Float32Array, imag: Float32Array) => ({ real, imag }),
  }
  return { ctx: ctx as unknown as AudioContext, nodes, of: (kind) => nodes.filter((n) => n.kind === kind) }
}

// The cents between two frequencies.
export const cents = (a: number, b: number) => 1200 * Math.log2(a / b)

// The seconds a param takes to fall by 60 dB when its first setTargetAtTime goes to zero.
export function t60Of(param: FakeParam) {
  const target = param.calls.find(([m]) => m === 'target')
  return target?.[3] === undefined ? Infinity : target[3] * Math.log(1000)
}
