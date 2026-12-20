import type { SceneDrone } from '../../theory/droneTypes'
import { trackBus, type Bus } from '../fx'
import type { DroneEvent } from '../transport'
import { channelInput, context, startTime } from '../graph'
import { STOP_FADE } from './engine'
import type { DroneCommand } from './processor'
import { createDroneNode, loadDrone } from './load'

// Messages sent before the worklet is ready wait here. A drone only needs its latest state, so the list stays short.
const MAX_WAITING = 64

let node: AudioWorkletNode | null = null
let loading: Promise<boolean> | null = null
let waiting: DroneCommand[] = []
let disposal: ReturnType<typeof setTimeout> | null = null
// The channel the grain records, wired into the worklet input. One at a time, never the drone itself.
let tapped: { from: AudioNode; to: AudioWorkletNode } | null = null
let wanted: Bus | null = null

const sourceBus = (patch: SceneDrone): Bus | null =>
  patch.grain.source === 'chords'
    ? 'chords'
    : patch.grain.source === 'track' && patch.grain.track !== null
      ? trackBus(patch.grain.track)
      : null

// Brings the tap in line with the wanted channel and the current node. A dropped track strip comes back as a new
// input node, which is wired again here.
function retap() {
  const from = node && wanted ? channelInput(wanted) : null
  if (tapped && (tapped.from !== from || tapped.to !== node)) {
    try {
      tapped.from.disconnect(tapped.to)
    } catch {
      // the strip is gone already
    }
    tapped = null
  }
  if (node && from && !tapped) {
    from.connect(node)
    tapped = { from, to: node }
  }
}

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
    retap()
    return true
  })
}

export function sendDrone(event: DroneEvent, delay: number) {
  if (disposal !== null) {
    clearTimeout(disposal)
    disposal = null
  }
  ensure()
  if (event.type === 'patch') {
    wanted = sourceBus(event.patch)
    retap()
  }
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
      retap()
    },
    (STOP_FADE + 0.1) * 1000,
  )
}
