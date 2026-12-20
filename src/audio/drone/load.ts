import processorUrl from './processor.ts?worker&url'

export type DroneStatus = 'idle' | 'loading' | 'ready' | 'failed'

const loads = new WeakMap<BaseAudioContext, Promise<boolean>>()

export const droneUrl = () => new URL(processorUrl, import.meta.url).href

const report = (status: DroneStatus) => {
  if (typeof document !== 'undefined') document.documentElement.dataset.drone = status
}

export const createDroneNode = (ctx: BaseAudioContext) =>
  new AudioWorkletNode(ctx, 'drone', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] })

// Registers the processor once per context. A failure only disables the drone: the caller keeps playing the rest.
export function loadDrone(ctx: BaseAudioContext): Promise<boolean> {
  let load = loads.get(ctx)
  if (!load) {
    report('loading')
    load = Promise.resolve()
      .then(() => ctx.audioWorklet.addModule(droneUrl()))
      .then(() => {
        // A probe node proves the processor registered, then lets its processor end.
        const probe = createDroneNode(ctx)
        probe.port.postMessage({ type: 'dispose' })
        probe.disconnect()
        return true
      })
      .catch(() => false)
      .then((ok) => {
        if (!ok) loads.delete(ctx)
        report(ok ? 'ready' : 'failed')
        return ok
      })
    loads.set(ctx, load)
  }
  return load
}
