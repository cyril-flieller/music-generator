// Runs in the AudioWorkletGlobalScope, which the DOM lib does not describe.
declare class AudioWorkletProcessor {
  readonly port: MessagePort
}
declare function registerProcessor(name: string, ctor: new () => AudioWorkletProcessor): void
declare const sampleRate: number

const TAU = Math.PI * 2

class DroneProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'frequency', defaultValue: 110, minValue: 20, maxValue: 2000, automationRate: 'k-rate' },
      { name: 'level', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ]
  }

  private phase = 0

  process(_inputs: Float32Array[][], outputs: Float32Array[][], params: Record<string, Float32Array>): boolean {
    const out = outputs[0]
    const left = out[0]
    if (!left) return true
    const step = (TAU * params.frequency[0]) / sampleRate
    const level = params.level[0]
    let phase = this.phase
    for (let i = 0; i < left.length; i++) {
      left[i] = Math.sin(phase) * level
      phase += step
      if (phase >= TAU) phase -= TAU
    }
    this.phase = phase
    for (let c = 1; c < out.length; c++) out[c].set(left)
    return true
  }
}

// A second addModule on the same context, or a hot reload, would otherwise throw on the duplicate name.
try {
  registerProcessor('drone', DroneProcessor)
} catch {
  // already registered
}
