import { demoSong, doubleTime, line, type SceneSpec } from './build'

// In the Hall of the Mountain King (Grieg, Peer Gynt). The theme in B minor, then again on F#. B harmonic
// minor holds both the minor tonic and the major dominant.
const THEME = line(`
  B3:2 C#4:2 D4:2 E4:2 F#4:2 D4:2 F#4:4      E#4:2 C#4:2 E#4:4 E4:2 C4:2 E4:4
  B3:2 C#4:2 D4:2 E4:2 F#4:2 D4:2 F#4:2 B4:2  A4:2 F#4:2 D4:2 F#4:2 A4:8
  F#4:2 G#4:2 A#4:2 B4:2 C#5:2 A#4:2 C#5:4   B#4:2 G#4:2 B#4:4 B4:2 G4:2 B4:4
  F#4:2 G#4:2 A#4:2 B4:2 C#5:2 A#4:2 C#5:2 F#5:2  E5:2 C#5:2 A#4:2 C#5:2 E5:8
`)

// The tempo of a song is fixed, so the chase speeds up by playing the theme twice as fast.
const FAST = doubleTime(THEME)

const harmony = { key: 'B', mode: 'harmonic-0', chords: '1 5 1 1:7 5 5 5 5:7' }

const cave: SceneSpec = {
  ...harmony,
  rhythm: 'halves',
  sound: 'pluck',
  bass: { style: 'pedal', rhythm: 'quarters', sound: 'upright' },
  tracks: [{ name: 'Bassoon', sound: 'reed', notes: THEME, transpose: -12 }],
}

const stir: SceneSpec = {
  ...harmony,
  rhythm: 'quarters',
  sound: 'pluck',
  bass: { style: 'pedal', rhythm: 'eighths', sound: 'upright' },
  drums: { pattern: 'tom', kit: 'acoustic' },
  tracks: [
    { name: 'Bassoon', sound: 'reed', notes: THEME, transpose: -12, channel: { pan: -0.3 } },
    { name: 'Marimba', sound: 'marimba', notes: THEME, channel: { volume: 0.8, pan: 0.3 } },
  ],
}

const fast = { ...harmony, changes: 'half' }

const chase: SceneSpec = {
  ...fast,
  rhythm: 'rockEighths',
  sound: 'brass',
  bass: { style: 'octave', rhythm: 'pump', sound: 'picked' },
  drums: { pattern: 'rockDrive', kit: 'rock' },
  tracks: [{ name: 'Lead', sound: 'overdrive', notes: FAST, channel: { volume: 0.8 } }],
}

const fall: SceneSpec = {
  ...fast,
  rhythm: 'sixteenths',
  sound: 'organ',
  bass: { style: 'octave', rhythm: 'sixteenths', sound: 'picked' },
  drums: { pattern: 'metal', kit: 'rock' },
  drone: 'Engine room',
  tracks: [
    { name: 'Lead', sound: 'overdrive', notes: FAST, channel: { volume: 0.7, pan: -0.25 } },
    { name: 'Lead high', sound: 'sawLead', notes: FAST, transpose: 12, channel: { volume: 0.5, pan: 0.25 } },
  ],
}

const end: SceneSpec = {
  key: 'B',
  mode: 'harmonic-0',
  chords: '1',
  rhythm: 'singleHit',
  sound: 'brass',
  bass: { style: 'pedal', rhythm: 'whole', sound: 'picked' },
  tracks: [{ name: 'Lead', sound: 'overdrive', notes: line('B4:4'), channel: { volume: 0.8 } }],
}

export const mountainKing = () =>
  demoSong('In the Hall of the Mountain King', 120, [
    { name: 'Cave', scene: cave },
    { name: 'Trolls stir', scene: stir },
    { name: 'Chase', scene: chase, repeat: 2 },
    { name: 'Mountain falls', scene: fall, repeat: 2 },
    { name: 'Last hit', scene: end },
  ])
