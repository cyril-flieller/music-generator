import type { FixedBus } from '../audio/fx'

export const MODULE_NAMES: Record<FixedBus, string> = {
  chords: 'Chords',
  bass: 'Bass',
  drums: 'Drums',
  melody: 'Melody',
  drone: 'Drone',
}

const TRACK_NAME = 'Piano roll'

export const defaultTrackName = (id: number) => `${TRACK_NAME} ${id}`

// A track whose name was cleared is shown under the kind of module it is.
export const trackLabel = (name: string) => name || TRACK_NAME
