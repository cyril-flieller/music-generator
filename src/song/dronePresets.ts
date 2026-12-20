import type { DroneParam, SceneDrone } from '../theory/droneTypes'
import { defaultDrone } from './scene'

type Table = Record<DroneParam, [number, number, number, number]>

export interface DronePreset {
  name: string
  // The names of the four textures, in corner order.
  corners: [string, string, string, string]
  patch: () => SceneDrone
}

// A preset is a whole patch. Locks are the player's, they survive a preset change.
const build =
  (name: string, corners: Table, patch: Omit<Partial<SceneDrone>, 'corners' | 'preset'>) => (): SceneDrone => ({
    ...defaultDrone(),
    ...patch,
    preset: name,
    corners,
    offsets: {},
  })

const BOWED_METAL: Table = {
  swLevel: [40, 58, 30, 66],
  swVoices: [10, 34, 6, 48],
  swDetune: [6, 18, 4, 40],
  swShape: [30, 70, 18, 96],
  hLevel: [70, 62, 92, 74],
  hTilt: [44, 70, 84, 92],
  hStretch: [22, 38, 74, 96],
  gLevel: [20, 46, 30, 84],
  gSize: [80, 64, 40, 12],
  gDensity: [24, 52, 44, 90],
  gScatter: [6, 12, 40, 70],
  aLevel: [44, 18, 12, 52],
  aColor: [66, 74, 88, 94],
  aFlutter: [30, 12, 8, 70],
  cutoff: [56, 70, 86, 92],
  res: [30, 54, 70, 80],
  drive: [0, 14, 8, 46],
  width: [52, 66, 90, 78],
}

const ENGINE_ROOM: Table = {
  swLevel: [76, 84, 92, 96],
  swVoices: [30, 48, 70, 96],
  swDetune: [10, 22, 40, 84],
  swShape: [62, 74, 86, 98],
  hLevel: [40, 52, 36, 30],
  hTilt: [10, 22, 34, 50],
  hStretch: [0, 2, 8, 20],
  gLevel: [6, 14, 30, 56],
  gSize: [60, 46, 30, 14],
  gDensity: [30, 50, 70, 96],
  gScatter: [0, 2, 8, 24],
  aLevel: [20, 26, 38, 58],
  aColor: [8, 14, 24, 40],
  aFlutter: [40, 54, 70, 96],
  cutoff: [22, 30, 44, 64],
  res: [20, 26, 34, 48],
  drive: [30, 46, 66, 96],
  width: [20, 30, 46, 70],
}

const RADIO_FOG: Table = {
  swLevel: [70, 40, 30, 52],
  swVoices: [4, 8, 30, 60],
  swDetune: [2, 6, 30, 70],
  swShape: [0, 4, 40, 84],
  hLevel: [30, 70, 22, 30],
  hTilt: [50, 90, 40, 70],
  hStretch: [0, 8, 30, 62],
  gLevel: [10, 30, 70, 92],
  gSize: [70, 30, 20, 8],
  gDensity: [20, 30, 80, 98],
  gScatter: [0, 36, 60, 96],
  aLevel: [24, 30, 76, 92],
  aColor: [50, 84, 64, 92],
  aFlutter: [10, 24, 80, 96],
  cutoff: [60, 78, 52, 70],
  res: [44, 70, 36, 60],
  drive: [4, 10, 24, 60],
  width: [30, 46, 80, 100],
}

export const DRONE_PRESETS: DronePreset[] = [
  { name: 'Slow tide', corners: ['Calm', 'Glass', 'Swarm', 'Storm'], patch: defaultDrone },
  {
    name: 'Bowed metal',
    corners: ['Breath', 'Bow', 'Plate', 'Scrape'],
    patch: build('Bowed metal', BOWED_METAL, {
      puck: [0.3, 0.3],
      path: { mode: 'orbit', bars: 12, size: 30, drawn: null },
      partials: [80, 20, 66, 12, 54, 40, 10, 48, 30, 8, 36, 22, 6, 26, 14, 18],
      notes: { follow: 'key', voices: [true, true, true, false], octave: 1, glide: 2, fadeIn: 6, fadeOut: 12 },
      filter: 'comb',
    }),
  },
  {
    name: 'Engine room',
    corners: ['Idle', 'Hum', 'Load', 'Overrun'],
    patch: build('Engine room', ENGINE_ROOM, {
      puck: [0.4, 0.5],
      path: { mode: 'wander', bars: 4, size: 40, drawn: null },
      partials: [100, 80, 60, 50, 40, 34, 28, 22, 18, 14, 12, 10, 8, 6, 5, 4],
      notes: { follow: 'root', voices: [false, true, true, true], octave: -1, glide: 0.5, fadeIn: 2, fadeOut: 4 },
      filter: 'lowpass',
    }),
  },
  {
    name: 'Radio fog',
    corners: ['Carrier', 'Whistle', 'Static', 'Jam'],
    patch: build('Radio fog', RADIO_FOG, {
      puck: [0.25, 0.35],
      path: { mode: 'wander', bars: 16, size: 60, drawn: null },
      partials: [90, 10, 50, 6, 30, 4, 20, 3, 12, 2, 8, 2, 6, 1, 4, 1],
      notes: { follow: 'shared', voices: [true, true, false, true], octave: 0, glide: 1, fadeIn: 8, fadeOut: 8 },
      filter: 'bandpass',
    }),
  },
]

export const presetByName = (name: string) => DRONE_PRESETS.find((p) => p.name === name)

// The preset patch with the player's locks kept.
export function applyPreset(current: SceneDrone, name: string): SceneDrone {
  const preset = presetByName(name)
  return preset ? { ...preset.patch(), locks: current.locks } : current
}
