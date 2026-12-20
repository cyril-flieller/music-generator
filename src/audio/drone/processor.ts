import { DroneEngine, type DroneMessage } from './engine'

// Runs in the AudioWorkletGlobalScope, which the DOM lib does not describe.
declare class AudioWorkletProcessor {
  readonly port: MessagePort
}
declare function registerProcessor(name: string, ctor: new () => AudioWorkletProcessor): void
declare const sampleRate: number
declare const currentFrame: number

// A ping is answered once every message before it has reached the engine.
export type DroneCommand = DroneMessage | { type: 'dispose' } | { type: 'ping' }

class DroneProcessor extends AudioWorkletProcessor {
  private engine = new DroneEngine(sampleRate)
  private alive = true

  constructor() {
    super()
    this.port.onmessage = (e: MessageEvent<DroneCommand>) => {
      if (e.data.type === 'dispose') this.alive = false
      else if (e.data.type === 'ping') this.port.postMessage('pong')
      else this.engine.post(e.data)
    }
  }

  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const [left, right] = outputs[0]
    if (!left) return this.alive
    const input = inputs[0]
    this.engine.process(left, right ?? left, left.length, currentFrame, input?.[0], input?.[1] ?? input?.[0])
    return this.alive
  }
}

// A second addModule on the same context, or a hot reload, would otherwise throw on the duplicate name.
try {
  registerProcessor('drone', DroneProcessor)
} catch {
  // already registered
}
