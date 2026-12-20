import type { DroneEvent } from '../transport'
import { context, startTime } from '../graph'
import { STOP_FADE } from './engine'
import type { DroneCommand } from './processor'
import { createDroneNode, loadDrone } from './load'

// Messages sent before the worklet is ready wait here. A drone only needs its latest state, so the list stays short.
const MAX_WAITING = 64

let node: AudioWorkletNode | null = null
let loading: Promise<boolean> | null = null
let waiting: DroneCommand[] = []
let disposal: ReturnType<typeof setTimeout> | null = null

const post = (cmd: DroneCommand) => {
  if (node) node.port.postMessage(cmd)
  else {
    waiting.push(cmd)
    if (waiting.length > MAX_WAITING) waiting = waiting.slice(-MAX_WAITING)
  }
}

function ensure() {
  if (node || loading) return
  const { ctx, master } = context('drone')
  loading = loadDrone(ctx).then((ok) => {
    loading = null
    if (!ok || node) return ok
    node = createDroneNode(ctx)
    node.connect(master)
    waiting.forEach((cmd) => node!.port.postMessage(cmd))
    waiting = []
    return true
  })
}

export function sendDrone(event: DroneEvent, delay: number) {
  if (disposal !== null) {
    clearTimeout(disposal)
    disposal = null
  }
  ensure()
  post({ ...event, at: startTime(delay) })
}

// Fades out in STOP_FADE, then frees the worklet node. The next event builds a new one.
export function stopDrone() {
  waiting = []
  if (!node) return
  node.port.postMessage({ type: 'stop' } satisfies DroneCommand)
  if (disposal !== null) clearTimeout(disposal)
  disposal = setTimeout(
    () => {
      disposal = null
      if (!node) return
      node.port.postMessage({ type: 'dispose' } satisfies DroneCommand)
      node.disconnect()
      node = null
    },
    (STOP_FADE + 0.1) * 1000,
  )
}
