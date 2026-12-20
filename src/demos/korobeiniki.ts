import { demoSong, line, type SceneSpec } from './build'

// Korobeiniki, the Russian folk song known as the Tetris theme. A harmonic minor gives the E major of bar 1.
const THEME = line(`
  E5:4 B4:2 C5:2 D5:4 C5:2 B4:2   A4:4 A4:2 C5:2 E5:4 D5:2 C5:2
  B4:6 C5:2 D5:4 E5:4             C5:4 A4:4 A4:8
  r:2 D5:4 F5:2 A5:4 G5:2 F5:2    E5:6 C5:2 E5:4 D5:2 C5:2
  B4:4 B4:2 C5:2 D5:4 E5:4        C5:4 A4:4 A4:4 r:4
`)

const BRIDGE = line(`
  E5:8 C5:8  D5:8 B4:8  C5:8 A4:8  G#4:8 B4:8
  E5:8 C5:8  D5:8 B4:8  C5:4 E5:4 A5:8  G#5:16
`)

const theme = { key: 'A', mode: 'harmonic-0', chords: '5 1 5 1 4 1 5 1' }
const bridge = { key: 'A', mode: 'harmonic-0', chords: '1 5:7 1 5 1 5:7 1 5' }
const bass = { style: 'octave', rhythm: 'pump', sound: 'synth' } as const

const intro: SceneSpec = {
  ...theme,
  rhythm: 'arpSixteenths',
  sound: 'pluck',
  tracks: [{ name: 'Lead', sound: 'squareLead', notes: THEME, channel: { volume: 0.8 } }],
}

const verse: SceneSpec = {
  ...theme,
  rhythm: 'rockEighths',
  sound: 'clav',
  bass,
  drums: { pattern: 'rockDrive', kit: 'rock' },
  tracks: [{ name: 'Lead', sound: 'squareLead', notes: THEME, channel: { volume: 0.8 } }],
}

const middle: SceneSpec = {
  ...bridge,
  rhythm: 'sustain',
  sound: 'strings',
  bass: { style: 'root-fifth', rhythm: 'halves', sound: 'synth' },
  drums: { pattern: 'halfTime', kit: 'rock' },
  tracks: [{ name: 'Flute', sound: 'flute', notes: BRIDGE }],
}

const finale: SceneSpec = {
  ...theme,
  rhythm: 'rockEighths',
  sound: 'organ',
  bass,
  drums: { pattern: 'punk', kit: 'rock' },
  tracks: [
    { name: 'Lead', sound: 'squareLead', notes: THEME, channel: { volume: 0.7, pan: -0.3 } },
    { name: 'Lead octave', sound: 'sawLead', notes: THEME, transpose: -12, channel: { volume: 0.6, pan: 0.3 } },
  ],
}

export const korobeiniki = () =>
  demoSong('Korobeiniki', 144, [
    { name: 'Intro', scene: intro },
    { name: 'Theme', scene: verse, repeat: 2 },
    { name: 'Bridge', scene: middle },
    { name: 'Finale', scene: finale, repeat: 2 },
  ])
