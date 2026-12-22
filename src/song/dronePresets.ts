import type { DroneParam, SceneDrone, WaveShape } from '../theory/droneTypes'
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
  gScatter: [4, 8, 12, 30],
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
  swLevel: [88, 66, 58, 74],
  swVoices: [4, 8, 30, 60],
  swDetune: [2, 6, 30, 70],
  swShape: [0, 4, 40, 84],
  hLevel: [58, 88, 46, 54],
  hTilt: [50, 90, 40, 70],
  hStretch: [0, 8, 30, 62],
  gLevel: [10, 30, 70, 92],
  gSize: [70, 30, 20, 8],
  gDensity: [20, 30, 80, 98],
  gScatter: [0, 8, 12, 30],
  aLevel: [24, 30, 76, 92],
  aColor: [50, 84, 64, 92],
  aFlutter: [10, 24, 80, 96],
  cutoff: [38, 54, 34, 50],
  res: [20, 40, 16, 34],
  drive: [24, 30, 40, 64],
  width: [30, 46, 80, 100],
}

// Formant filter on bright harmonics: the vowel moves with the cutoff, which wave 1 sweeps slowly.
const CHOIR_LOFT: Table = {
  swLevel: [54, 64, 48, 70],
  swVoices: [16, 30, 10, 40],
  swDetune: [10, 20, 8, 30],
  swShape: [20, 40, 10, 56],
  hLevel: [80, 70, 92, 76],
  hTilt: [40, 56, 30, 62],
  hStretch: [0, 4, 0, 12],
  gLevel: [8, 24, 14, 40],
  gSize: [80, 60, 70, 40],
  gDensity: [20, 34, 26, 50],
  gScatter: [0, 4, 0, 12],
  aLevel: [26, 40, 18, 48],
  aColor: [60, 72, 52, 80],
  aFlutter: [10, 20, 6, 34],
  cutoff: [38, 58, 30, 70],
  res: [24, 36, 20, 40],
  drive: [44, 52, 40, 62],
  width: [50, 70, 40, 84],
}

// A dark swarm the kick pushes down: Follow on the kick ducks the level and closes the filter a little.
const SIDECHAIN: Table = {
  swLevel: [84, 90, 76, 96],
  swVoices: [40, 60, 30, 84],
  swDetune: [20, 34, 14, 60],
  swShape: [70, 84, 56, 96],
  hLevel: [30, 20, 44, 30],
  hTilt: [20, 30, 10, 40],
  hStretch: [0, 0, 0, 6],
  gLevel: [0, 6, 0, 20],
  gSize: [50, 40, 50, 30],
  gDensity: [30, 40, 30, 60],
  gScatter: [0, 0, 0, 8],
  aLevel: [6, 12, 4, 24],
  aColor: [30, 40, 20, 56],
  aFlutter: [10, 20, 6, 40],
  cutoff: [34, 52, 26, 66],
  res: [20, 34, 14, 50],
  drive: [20, 40, 10, 64],
  width: [60, 80, 50, 96],
}

// Stretched high partials and a fine, scattered grain over bright air, an octave up: cold and glassy.
const ICE_CAVE: Table = {
  swLevel: [10, 20, 6, 30],
  swVoices: [6, 12, 4, 20],
  swDetune: [4, 10, 2, 16],
  swShape: [0, 10, 0, 20],
  hLevel: [70, 84, 60, 90],
  hTilt: [70, 84, 60, 96],
  hStretch: [10, 20, 6, 40],
  gLevel: [36, 56, 24, 76],
  gSize: [30, 16, 40, 8],
  gDensity: [40, 60, 30, 84],
  gScatter: [0, 4, 0, 8],
  aLevel: [30, 44, 20, 56],
  aColor: [80, 90, 74, 96],
  aFlutter: [20, 30, 10, 50],
  cutoff: [78, 90, 70, 96],
  res: [30, 44, 20, 56],
  drive: [0, 0, 0, 10],
  width: [70, 90, 60, 100],
}

// Long grains of the swarm with drift on the pitch: a worn loop that wobbles.
const WORN_TAPE: Table = {
  swLevel: [50, 60, 40, 70],
  swVoices: [12, 20, 8, 30],
  swDetune: [10, 20, 6, 30],
  swShape: [40, 56, 30, 70],
  hLevel: [40, 30, 50, 34],
  hTilt: [20, 30, 14, 40],
  hStretch: [0, 6, 0, 14],
  gLevel: [50, 66, 40, 80],
  gSize: [94, 84, 90, 70],
  gDensity: [10, 20, 8, 30],
  gScatter: [0, 4, 0, 10],
  aLevel: [30, 40, 24, 50],
  aColor: [20, 30, 14, 40],
  aFlutter: [40, 56, 30, 70],
  cutoff: [40, 50, 34, 60],
  res: [10, 20, 6, 30],
  drive: [20, 34, 14, 50],
  width: [30, 40, 24, 56],
}

// The lowest voice alone, a rounded sine-ish swarm under a closed low pass: weight without detail.
const SUB_FLOOR: Table = {
  swLevel: [80, 86, 76, 92],
  swVoices: [4, 10, 6, 16],
  swDetune: [4, 8, 6, 14],
  swShape: [0, 4, 0, 12],
  hLevel: [40, 50, 30, 56],
  hTilt: [0, 6, 0, 14],
  hStretch: [0, 0, 0, 0],
  gLevel: [0, 0, 0, 0],
  gSize: [50, 50, 50, 50],
  gDensity: [30, 30, 30, 30],
  gScatter: [0, 0, 0, 0],
  aLevel: [0, 4, 0, 10],
  aColor: [10, 14, 6, 20],
  aFlutter: [0, 10, 0, 20],
  cutoff: [20, 28, 18, 34],
  res: [10, 20, 6, 30],
  drive: [20, 30, 24, 40],
  width: [0, 10, 0, 20],
}

// Octave-up harmonics through a resonant comb, the cutoff moving with two crossed waves: a ringing halo.
const HALO: Table = {
  swLevel: [20, 34, 14, 44],
  swVoices: [10, 20, 6, 30],
  swDetune: [6, 14, 4, 24],
  swShape: [10, 20, 6, 30],
  hLevel: [76, 86, 66, 92],
  hTilt: [50, 64, 40, 76],
  hStretch: [6, 14, 4, 24],
  gLevel: [24, 40, 16, 56],
  gSize: [60, 40, 70, 24],
  gDensity: [30, 50, 20, 70],
  gScatter: [2, 6, 2, 10],
  aLevel: [16, 26, 10, 36],
  aColor: [70, 80, 60, 90],
  aFlutter: [6, 14, 4, 24],
  cutoff: [60, 70, 54, 80],
  res: [56, 70, 46, 80],
  drive: [0, 4, 0, 12],
  width: [60, 80, 50, 94],
}

// A steady reed: plain harmonics, a few swarm voices barely detuned and a low pass that rounds the top, nothing moves.
const PIPE_DRONE: Table = {
  swLevel: [60, 56, 70, 66],
  swVoices: [10, 8, 4, 16],
  swDetune: [6, 4, 2, 12],
  swShape: [45, 36, 30, 60],
  hLevel: [70, 60, 50, 80],
  hTilt: [60, 50, 40, 70],
  hStretch: [0, 0, 0, 0],
  gLevel: [0, 0, 0, 0],
  gSize: [50, 50, 50, 50],
  gDensity: [30, 30, 30, 30],
  gScatter: [0, 0, 0, 0],
  aLevel: [10, 20, 4, 24],
  aColor: [50, 40, 30, 60],
  aFlutter: [0, 6, 0, 14],
  cutoff: [50, 42, 38, 62],
  res: [30, 20, 24, 46],
  drive: [14, 8, 6, 30],
  width: [30, 50, 20, 40],
}

const BASE_MODS = defaultDrone().mods
const wave = (shape: WaveShape, bars: number, skew = 50) => ({ shape, sync: true, bars, seconds: 8, skew })

export const DRONE_PRESETS: DronePreset[] = [
  { name: 'Slow tide', corners: ['Calm', 'Glass', 'Swarm', 'Storm'], patch: defaultDrone },
  {
    name: 'Bowed metal',
    corners: ['Breath', 'Bow', 'Plate', 'Scrape'],
    patch: build('Bowed metal', BOWED_METAL, {
      puck: [0.3, 0.3],
      path: { mode: 'orbit', bars: 12, size: 30, drawn: null },
      partials: [80, 20, 66, 12, 10, 40, 10, 48, 30, 8, 10, 22, 6, 10, 6, 18],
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
  {
    name: 'Choir loft',
    corners: ['Hum', 'Ah', 'Oo', 'Ee'],
    patch: build('Choir loft', CHOIR_LOFT, {
      puck: [0.4, 0.4],
      path: { mode: 'orbit', bars: 16, size: 24, drawn: null },
      partials: [100, 70, 54, 40, 50, 30, 22, 26, 14, 10, 12, 6, 8, 4, 4, 2],
      notes: { follow: 'shared', voices: [true, true, true, true], octave: 0, glide: 2, fadeIn: 8, fadeOut: 8 },
      filter: 'formant',
      mods: { ...BASE_MODS, waves: [wave('sine', 8), wave('triangle', 3)] },
      routes: [{ cutoff: 40 }, { width: 20 }, { pitch: 6 }, {}],
    }),
  },
  {
    name: 'Sidechain',
    corners: ['Soft', 'Wide', 'Dark', 'Hard'],
    patch: build('Sidechain', SIDECHAIN, {
      puck: [0.5, 0.5],
      path: { mode: 'still', bars: 8, size: 40, drawn: null },
      partials: [100, 50, 34, 24, 18, 14, 10, 8, 6, 5, 4, 3, 2, 2, 1, 1],
      layers: { swarm: true, harmonics: true, grain: false, air: true, filter: true },
      notes: { follow: 'shared', voices: [true, true, true, true], octave: 0, glide: 0.25, fadeIn: 1, fadeOut: 2 },
      filter: 'lowpass',
      mods: { ...BASE_MODS, follow: { source: 'kick', rise: 4, fall: 320 } },
      routes: [{}, {}, {}, { level: -80, cutoff: -24 }],
    }),
  },
  {
    name: 'Ice cave',
    corners: ['Frost', 'Glint', 'Drip', 'Shatter'],
    patch: build('Ice cave', ICE_CAVE, {
      puck: [0.3, 0.4],
      path: { mode: 'wander', bars: 12, size: 50, drawn: null },
      partials: [60, 20, 70, 10, 8, 30, 8, 60, 20, 6, 10, 10, 8, 4, 6, 16],
      notes: { follow: 'key', voices: [true, true, true, false], octave: 1, glide: 1, fadeIn: 6, fadeOut: 12 },
      filter: 'lowpass',
      grain: { source: 'harmonics', track: null },
      mods: { ...BASE_MODS, waves: [wave('triangle', 6, 30), wave('sine', 2)] },
      routes: [{ gSize: -30 }, {}, { hTilt: 16 }, {}],
    }),
  },
  {
    name: 'Worn tape',
    corners: ['Clean', 'Warble', 'Hiss', 'Chewed'],
    patch: build('Worn tape', WORN_TAPE, {
      puck: [0.3, 0.3],
      path: { mode: 'orbit', bars: 8, size: 30, drawn: null },
      partials: [100, 40, 60, 20, 8, 10, 20, 6, 10, 4, 6, 2, 4, 1, 2, 1],
      notes: { follow: 'shared', voices: [true, true, true, true], octave: 0, glide: 1, fadeIn: 4, fadeOut: 8 },
      filter: 'lowpass',
      grain: { source: 'swarm', track: null },
      mods: {
        ...BASE_MODS,
        waves: [wave('sine', 1), BASE_MODS.waves[1]],
        drift: { sync: false, bars: 8, seconds: 6, smooth: 60 },
      },
      routes: [{ pitch: 4 }, {}, { pitch: 12, cutoff: 16 }, {}],
    }),
  },
  {
    name: 'Sub floor',
    corners: ['Round', 'Warm', 'Deep', 'Growl'],
    patch: build('Sub floor', SUB_FLOOR, {
      puck: [0.3, 0.5],
      path: { mode: 'still', bars: 8, size: 30, drawn: null },
      partials: [100, 30, 10, 4, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      layers: { swarm: true, harmonics: true, grain: false, air: false, filter: true },
      notes: { follow: 'root', voices: [false, false, false, true], octave: -1, glide: 0.5, fadeIn: 2, fadeOut: 4 },
      filter: 'lowpass',
      mods: { ...BASE_MODS, waves: [wave('sine', 4), BASE_MODS.waves[1]] },
      routes: [{ cutoff: 14 }, {}, {}, {}],
    }),
  },
  {
    name: 'Halo',
    corners: ['Glow', 'Ring', 'Bloom', 'Flare'],
    patch: build('Halo', HALO, {
      puck: [0.4, 0.3],
      path: { mode: 'orbit', bars: 32, size: 40, drawn: null },
      partials: [70, 100, 30, 80, 8, 50, 10, 40, 6, 8, 4, 16, 2, 4, 1, 6],
      notes: { follow: 'key', voices: [true, true, true, false], octave: 1, glide: 4, fadeIn: 12, fadeOut: 16 },
      filter: 'comb',
      mods: { ...BASE_MODS, waves: [wave('sine', 16), wave('triangle', 6, 70)] },
      routes: [{ cutoff: 30 }, { cutoff: -18, res: 14 }, { width: 20 }, {}],
    }),
  },
  {
    name: 'Pipe drone',
    corners: ['Reed', 'Bag', 'Hum', 'Buzz'],
    patch: build('Pipe drone', PIPE_DRONE, {
      puck: [0.3, 0.3],
      path: { mode: 'still', bars: 8, size: 30, drawn: null },
      partials: [100, 84, 72, 56, 6, 38, 8, 24, 10, 4, 4, 14, 3, 3, 3, 6],
      layers: { swarm: true, harmonics: true, grain: false, air: true, filter: true },
      notes: { follow: 'key', voices: [false, true, true, true], octave: 0, glide: 0.25, fadeIn: 2, fadeOut: 4 },
      filter: 'lowpass',
    }),
  },
]

export const presetByName = (name: string) => DRONE_PRESETS.find((p) => p.name === name)

// The preset patch with the player's locks kept.
export function applyPreset(current: SceneDrone, name: string): SceneDrone {
  const preset = presetByName(name)
  return preset ? { ...preset.patch(), locks: current.locks } : current
}
