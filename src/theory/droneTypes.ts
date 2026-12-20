// The stored shape of a drone patch. Sound parameters are normalized 0 to 100, their units live in the catalog.

export const DRONE_PARAMS = [
  'swLevel',
  'swVoices',
  'swDetune',
  'swShape',
  'hLevel',
  'hTilt',
  'hStretch',
  'gLevel',
  'gSize',
  'gDensity',
  'gScatter',
  'aLevel',
  'aColor',
  'aFlutter',
  'cutoff',
  'res',
  'drive',
  'width',
] as const
export type DroneParam = (typeof DRONE_PARAMS)[number]

// Corner order on the pad: top left, top right, bottom left, bottom right.
export type Corners = [number, number, number, number]

export const DRONE_LAYERS = ['swarm', 'harmonics', 'grain', 'air', 'filter'] as const
export type DroneLayer = (typeof DRONE_LAYERS)[number]

export const DRONE_LOCKS = [...DRONE_LAYERS, 'notes', 'motion'] as const
export type DroneLock = (typeof DRONE_LOCKS)[number]

export const DRONE_PATHS = ['still', 'orbit', 'wander', 'draw'] as const
export type DronePath = (typeof DRONE_PATHS)[number]

export const DRONE_FOLLOWS = ['key', 'shared', 'root'] as const
export type DroneFollow = (typeof DRONE_FOLLOWS)[number]

export const FILTER_TYPES = ['lowpass', 'bandpass', 'formant', 'comb'] as const
export type FilterType = (typeof FILTER_TYPES)[number]

export const GRAIN_SOURCES = ['harmonics', 'swarm', 'chords', 'track'] as const
export type GrainSource = (typeof GRAIN_SOURCES)[number]

export const WAVE_SHAPES = ['sine', 'triangle', 'square'] as const
export type WaveShape = (typeof WAVE_SHAPES)[number]

export const FOLLOW_SOURCES = ['kick', 'drums', 'bass', 'chords'] as const
export type FollowSource = (typeof FOLLOW_SOURCES)[number]

export const DRONE_DESTS = [
  'pitch',
  'swDetune',
  'hTilt',
  'gSize',
  'gScatter',
  'cutoff',
  'res',
  'drive',
  'width',
  'level',
] as const
export type DroneDest = (typeof DRONE_DESTS)[number]

// Lengths in bars a path, a fade or a synced cycle can take.
export const BAR_STEPS = [0.25, 0.5, 1, 2, 3, 4, 6, 8, 12, 16, 32] as const
export const GLIDE_STEPS = [0, 0.25, 0.5, 1, 2, 4] as const
export const FADE_STEPS = [0, ...BAR_STEPS] as const

export const PARTIALS = 16
export const DRONE_VOICES = 4
export const MAX_DRAW_POINTS = 64
export const MIN_OCTAVE = -1
export const MAX_OCTAVE = 2
export const MIN_SECONDS = 0.5
export const MAX_SECONDS = 120
export const MIN_RISE_MS = 1
export const MAX_RISE_MS = 400
export const MIN_FALL_MS = 40
export const MAX_FALL_MS = 2500

export type Point = [number, number]

export interface DronePathState {
  mode: DronePath
  bars: number
  size: number
  drawn: Point[] | null
}

export interface DroneNotes {
  follow: DroneFollow
  voices: [boolean, boolean, boolean, boolean]
  octave: number
  glide: number
  fadeIn: number
  fadeOut: number
}

export interface DroneCycle {
  sync: boolean
  bars: number
  seconds: number
}

export interface DroneWave extends DroneCycle {
  shape: WaveShape
  skew: number
}

export interface DroneDrift extends DroneCycle {
  smooth: number
}

export interface DroneFollowMod {
  source: FollowSource
  rise: number
  fall: number
}

export interface DroneMods {
  waves: [DroneWave, DroneWave]
  drift: DroneDrift
  follow: DroneFollowMod
}

// One map per modulator, in the order Wave 1, Wave 2, Drift, Follow. Amounts go from -100 to 100, zero is absent.
export type DroneRoutes = [
  Partial<Record<DroneDest, number>>,
  Partial<Record<DroneDest, number>>,
  Partial<Record<DroneDest, number>>,
  Partial<Record<DroneDest, number>>,
]

export interface SceneDrone {
  preset: string
  corners: Record<DroneParam, Corners>
  offsets: Partial<Record<DroneParam, number>>
  puck: Point
  path: DronePathState
  partials: number[]
  layers: Record<DroneLayer, boolean>
  locks: Record<DroneLock, boolean>
  notes: DroneNotes
  filter: FilterType
  grain: { source: GrainSource; track: number | null }
  mods: DroneMods
  routes: DroneRoutes
}
