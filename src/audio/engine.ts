import { isTrackBus, trackBus, type Mix, type TrackBus } from './fx'
import { dropStrip, stripBuses } from './graph'
import { commitMix, completeMix, getMix, removeChannel, setSolo } from './mixStore'
import { stopAll } from './voice'

// The parts of the mix that also own sound: a track that goes away takes its voices, its strip and its solo with it.
function dropTrack(bus: TrackBus) {
  stopAll([bus])
  dropStrip(bus)
  setSolo(bus, false)
}

// Replaces the whole mix, which is what a load and an undo do. The strips are never rebuilt: the effect lists go
// through the reconciler like any other change. Track strips that the new mix does not know are torn down, the
// ones it knows are built lazily the next time they play.
export function setMix(next: Mix) {
  const mix = completeMix(next)
  const known = new Set([...Object.keys(getMix().channels), ...stripBuses()])
  for (const bus of known) if (isTrackBus(bus) && !mix.channels[bus]) dropTrack(bus)
  commitMix(mix)
}

export function disposeTrack(id: number) {
  const bus = trackBus(id)
  dropTrack(bus)
  removeChannel(bus)
}
