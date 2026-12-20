import { demoSong, line, type SceneSpec, type TrackSpec } from './build'

// Pachelbel's Canon in D. One chord per half bar, so the eight chords of the ground fill four bars. Each
// violin plays the same lines as the one before it, one ground later.
const LINES = [
  line('F#5:8 E5:8 D5:8 C#5:8 B4:8 A4:8 B4:8 C#5:8'),
  line('D5:8 C#5:8 B4:8 A4:8 G4:8 F#4:8 G4:8 E4:8'),
  line('D4:4 F#4:4 A4:4 G4:4 F#4:4 D4:4 F#4:4 E4:4 D4:4 B3:4 D4:4 A4:4 G4:4 B4:4 A4:4 G4:4'),
  line(`
    D5:2 C#5:2 D5:2 D4:2 C#4:2 A4:2 E4:2 F#4:2 D4:2 D5:2 C#5:2 B4:2 C#5:2 F#5:2 A5:2 B5:2
    G5:2 F#5:2 E5:2 G5:2 F#5:2 E5:2 D5:2 C#5:2 B4:2 A4:2 G4:2 F#4:2 E4:2 G4:2 F#4:2 E4:2
  `),
]

const VIOLINS = [
  { sound: 'flute', channel: { volume: 0.8, pan: -0.4 } },
  { sound: 'reed', channel: { volume: 0.7, pan: 0.4 } },
  { sound: 'vibes', channel: { volume: 0.7, pan: 0 } },
]

// The violins playing lines[i] each, the first violin first. A null leaves that violin out.
const violins = (lines: (number | null)[]): TrackSpec[] =>
  lines.flatMap((n, v) => (n === null ? [] : [{ name: `Violin ${v + 1}`, notes: LINES[n], ...VIOLINS[v] }]))

const ground = { key: 'D', mode: 'major-0', chords: '1 5 6 3 4 1 4 5', changes: 'half' }
const cello = { style: 'pedal', rhythm: 'whole', sound: 'upright' } as const

const scene = (rhythm: string, sound: string, lines: (number | null)[], drone?: string): SceneSpec => ({
  ...ground,
  rhythm,
  sound,
  bass: cello,
  drone,
  tracks: violins(lines),
})

export const canon = () =>
  demoSong('Canon in D', 92, [
    { name: 'Ground', scene: scene('arpQuarters', 'harp', []) },
    { name: 'Theme', scene: scene('arpQuarters', 'harp', [0]) },
    { name: 'Canon', scene: scene('arpUp', 'harp', [1, 0]) },
    { name: 'Eighths', scene: scene('alberti', 'harp', [2, 1, 0]) },
    { name: 'Sixteenths', scene: scene('arpSixteenths', 'harp', [3, 2, 1]) },
    { name: 'Finale', scene: scene('sustain', 'strings', [0, 3, 2], 'Halo'), repeat: 2 },
  ])
