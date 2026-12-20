import { demoSong, line, type FxEntry, type SceneSpec } from './build'

// Korobeiniki, the Russian folk song known as the Tetris theme. Melody from The Session, https://thesession.org/tunes/13747
// (its D minor setting for the tune, its E minor one for the slow part, both moved to A). The tabs have no chords, those
// are ours: A harmonic minor gives the E major of bar 1.
// The tabs mark no dynamic, slur or articulation, so the lines carry none.
const THEME = line(`
  E5:4 B4:2 C5:2 D5:4 C5:2 B4:2   A4:4 A4:2 C5:2 E5:4 D5:2 C5:2
  B4:6 C5:2 D5:4 E5:4             C5:4 A4:4 A4:4 r:4
  D5:6 F5:2 A5:4 G5:2 F5:2    E5:6 C5:2 E5:4 D5:2 C5:2
  B4:4 B4:2 C5:2 D5:4 E5:4        C5:4 A4:4 A4:4 r:4
`)

const BRIDGE = line(`
  E5:8 C5:8  D5:8 B4:8  C5:8 A4:8  G#4:12 r:4
  E5:8 C5:8  D5:8 B4:8  C5:4 E5:4 A5:2 A5:2 G#5:8 r:12
`)

const theme = { key: 'A', mode: 'harmonic-0', chords: '5 1 5 1 4 1 5 1' }
const bridge = { key: 'A', mode: 'harmonic-0', chords: '1 5:7 1 5 1 5:7 1 5' }
const dry: FxEntry[] = [{ type: 'reverb', space: 'room', level: 0.1 }]
const bass = { style: 'octave', rhythm: 'pump', sound: 'synth' } as const

const intro: SceneSpec = {
  ...theme,
  rhythm: 'arpSixteenths',
  sound: 'pluck',
  bass,
  drums: { pattern: 'halfTime', kit: 'rock' },
  tracks: [{ name: 'Lead', sound: 'squareLead', notes: THEME, channel: { volume: 0.8, fx: dry } }],
}

const verse: SceneSpec = {
  ...theme,
  rhythm: 'rockEighths',
  sound: 'clav',
  bass,
  drums: { pattern: 'rockDrive', kit: 'rock' },
  tracks: [{ name: 'Lead', sound: 'squareLead', notes: THEME, channel: { volume: 0.8, fx: dry } }],
}

const middle: SceneSpec = {
  ...bridge,
  rhythm: 'sustain',
  sound: 'strings',
  bass: { style: 'root-fifth', rhythm: 'halves', sound: 'synth' },
  drums: { pattern: 'halfTime', kit: 'rock' },
  tracks: [
    {
      name: 'Flute',
      sound: 'flute',
      notes: BRIDGE,
      channel: { volume: 0.85, fx: [{ type: 'reverb', space: 'room', level: 0.2 }] },
    },
  ],
}

const finale: SceneSpec = {
  ...theme,
  rhythm: 'rockEighths',
  sound: 'organ',
  bass,
  drums: { pattern: 'punk', kit: 'rock' },
  tracks: [
    { name: 'Lead', sound: 'squareLead', notes: THEME, channel: { volume: 0.7, pan: -0.3, fx: dry } },
    {
      name: 'Lead octave',
      sound: 'sawLead',
      notes: THEME,
      transpose: -12,
      channel: { volume: 0.6, pan: 0.3, fx: dry },
    },
  ],
}

export const korobeiniki = () =>
  demoSong(
    'Korobeiniki',
    144,
    [
      { name: 'Intro', scene: intro },
      { name: 'Theme', scene: verse, repeat: 2 },
      { name: 'Bridge', scene: middle },
      { name: 'Finale', scene: finale, repeat: 2 },
    ],
    {
      mix: {
        channels: {
          chords: { volume: 0.8, fx: [{ type: 'reverb', space: 'room', level: 0.12 }] },
          bass: { volume: 1, fx: [{ type: 'compressor', threshold: -18, ratio: 4, attack: 15, release: 150 }] },
          drums: {
            volume: 1,
            fx: [
              { type: 'compressor', threshold: -24, ratio: 5, attack: 30, release: 120 },
              { type: 'reverb', space: 'room', level: 0.08 },
            ],
          },
        },
      },
    },
  )
