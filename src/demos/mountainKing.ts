import { demoSong, doubleTime, line, type SceneSpec } from './build'

// Grieg, In the Hall of the Mountain King (Peer Gynt), bars 2 to 5 and 10 to 13 of the Mutopia edition:
// https://www.mutopiaproject.org/ftp/GriegE/O46/Dans_l_antre_du_roi_de_la_montagne/
// The theme in B minor, then on F#, two octaves above the score. The score has only bass octaves there, the chords are read off the
// melody. B harmonic minor holds both the minor tonic and the major dominant.
// The edition marks pp and staccato (sempre staccato) on every note, and an accent on the notes it accents, all kept
// here: the staccato is written as notes of half the length followed by a rest.
// The left hand of the edition marks pp at the same bar, which the chords take. Its staccato dots are not kept.
const THEME = line(`
  pp B3:1 r:1 C#4:1 r:1 D4:1 r:1 E4:1 r:1 F#4:1^ r:1 D4:1 r:1 F#4:2 r:2      E#4:1^ r:1 C#4:1 r:1 E#4:2 r:2 E4:1^ r:1 C4:1 r:1 E4:2 r:2
  B3:1 r:1 C#4:1 r:1 D4:1 r:1 E4:1 r:1 F#4:1^ r:1 D4:1 r:1 F#4:1 r:1 B4:1 r:1   A4:1 r:1 F#4:1 r:1 D4:1 r:1 F#4:1 r:1 A4:8^
  F#4:1 r:1 G#4:1 r:1 A#4:1 r:1 B4:1 r:1 C#5:1^ r:1 A#4:1 r:1 C#5:2 r:2      D5:1^ r:1 A#4:1 r:1 D5:2 r:2 C#5:1^ r:1 A#4:1 r:1 C#5:2 r:2
  F#4:1 r:1 G#4:1 r:1 A#4:1 r:1 B4:1 r:1 C#5:1^ r:1 A#4:1 r:1 C#5:2 r:2      D5:1^ r:1 A#4:1 r:1 D5:2 r:2 C#5:8^
`)

// The tempo of a song is fixed, so the chase speeds up by playing the theme twice as fast.
const FAST = doubleTime(THEME)

const harmony = { key: 'B', mode: 'harmonic-0', chords: 'pp 1 5:7 1 1:7 5 5 5 5' }

const cave: SceneSpec = {
  ...harmony,
  rhythm: 'halves',
  sound: 'pluck',
  bass: { style: 'pedal', rhythm: 'quarters', sound: 'upright' },
  tracks: [
    {
      name: 'Bassoon',
      sound: 'reed',
      notes: THEME,
      transpose: -12,
      channel: { volume: 0.9, fx: [{ type: 'reverb', space: 'hall', level: 0.3 }] },
    },
  ],
}

const stir: SceneSpec = {
  ...harmony,
  rhythm: 'quarters',
  sound: 'pluck',
  bass: { style: 'pedal', rhythm: 'quarters', sound: 'upright' },
  drums: { pattern: 'tom', kit: 'acoustic' },
  tracks: [
    {
      name: 'Bassoon',
      sound: 'reed',
      notes: THEME,
      transpose: -12,
      channel: { volume: 0.85, pan: -0.3, fx: [{ type: 'reverb', space: 'hall', level: 0.25 }] },
    },
    {
      name: 'Marimba',
      sound: 'marimba',
      notes: THEME,
      channel: { volume: 0.8, pan: 0.3, fx: [{ type: 'reverb', space: 'room', level: 0.2 }] },
    },
  ],
}

const fast = { ...harmony, changes: 'half' }

const chase: SceneSpec = {
  ...fast,
  rhythm: 'rockEighths',
  sound: 'brass',
  bass: { style: 'octave', rhythm: 'pump', sound: 'picked' },
  drums: { pattern: 'rockDrive', kit: 'rock' },
  tracks: [
    {
      name: 'Lead',
      sound: 'overdrive',
      notes: FAST,
      channel: { volume: 0.8, fx: [{ type: 'reverb', space: 'room', level: 0.12 }] },
    },
  ],
}

const fall: SceneSpec = {
  ...fast,
  rhythm: 'sixteenths',
  sound: 'organ',
  bass: { style: 'octave', rhythm: 'sixteenths', sound: 'picked' },
  drums: { pattern: 'metal', kit: 'rock' },
  drone: 'Engine room',
  tracks: [
    {
      name: 'Lead',
      sound: 'overdrive',
      notes: FAST,
      channel: { volume: 0.7, pan: -0.25, fx: [{ type: 'reverb', space: 'room', level: 0.12 }] },
    },
    {
      name: 'Lead high',
      sound: 'sawLead',
      notes: FAST,
      transpose: 12,
      channel: { volume: 0.5, pan: 0.25, fx: [{ type: 'reverb', space: 'room', level: 0.12 }] },
    },
  ],
}

const end: SceneSpec = {
  key: 'B',
  mode: 'harmonic-0',
  chords: '1',
  rhythm: 'sustain',
  sound: 'brass',
  bass: { style: 'pedal', rhythm: 'whole', sound: 'picked' },
  drums: { pattern: 'metal', kit: 'rock' },
  tracks: [
    {
      name: 'Lead',
      sound: 'overdrive',
      notes: line('B4:4'),
      channel: { volume: 0.8, fx: [{ type: 'reverb', space: 'room', level: 0.15 }] },
    },
  ],
}

export const mountainKing = () =>
  demoSong(
    'In the Hall of the Mountain King',
    120,
    [
      { name: 'Cave', scene: cave },
      { name: 'Trolls stir', scene: stir },
      { name: 'Chase', scene: chase, repeat: 2 },
      { name: 'Mountain falls', scene: fall, repeat: 2 },
      { name: 'Last hit', scene: end },
    ],
    {
      mix: {
        channels: {
          chords: { volume: 0.75, fx: [{ type: 'reverb', space: 'room', level: 0.15 }] },
          bass: { volume: 1.05, fx: [{ type: 'compressor', threshold: -16, ratio: 4, attack: 15, release: 150 }] },
          drums: {
            volume: 1,
            fx: [
              { type: 'compressor', threshold: -24, ratio: 5, attack: 30, release: 120 },
              { type: 'reverb', space: 'room', level: 0.1 },
            ],
          },
          drone: { volume: 0.7, fx: [{ type: 'reverb', space: 'hall', level: 0.35 }] },
        },
      },
    },
  )
