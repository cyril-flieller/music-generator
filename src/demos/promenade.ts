import { demoSong, line, type SceneSpec } from './build'

// Mussorgsky, Promenade (Pictures at an Exhibition), the way 70s prog bands played it. Melody and harmony read from the
// Mutopia edition: https://www.mutopiaproject.org/ftp/MussorgskyM/pictures-at-an-exhibition/
// The score alternates 5/4 and 6/4 and there is no such meter here, so its 139 beats run on in 4/4. The theme is the top
// voice of the piano, the chords are the ones sounding on every second beat, simplified to triads and a few sevenths.
// The edition marks no dynamic. Its slurs and tenuto dashes on the top voice are kept as legato, a note held to its full
// length, and the notes without either are left as they are.
// The arrangement is not in the score: it builds, one layer at a time, from the organ alone to the full band, each part
// 2 to 3 dB louder than the one before (e2e/demo-levels.spec.ts measures it).
const THEME = line(`
  G4:4~ F4:4~ Bb4:4~ C5:2~ F5:2~
  D5:4~ C5:2~ F5:2~ D5:4~ Bb4:4
  C5:4~ G4:4~ F4:4~ G4:4
  F4:4 Bb4:4 C5:2~ F5:2~ D5:4
  C5:2~ F5:2~ D5:4 Bb4:4 C5:4
  G4:4 F4:4 F4:4~ G4:4~
  D4:4~ F4:2~ G4:2~ C4:4~ G4:2~ A4:2~
  F4:4~ F5:4 D5:4 C5:2~ Bb4:2~
  F4:4 F4:4~ G4:4~ D4:4~
  F4:2~ G4:2~ Eb4:4~ Bb4:2~ C5:2~ Ab4:4~
  Ab5:4 F5:4 Eb5:2~ C#5:2~ Ab4:4
  Ab4:4 Bb4:4 Ab4:4 Bb4:2 C5:2
  Eb5:2 Bb4:2 Ab4:4 C#5:2 Eb5:2 F5:2 Ab5:2
  F#5:2 F5:2 Eb5:2 F#5:2 F5:2 C#5:2 Eb5:4
  Ab4:4 Bb4:4 Ab4:4 Bb4:2 C5:2
  Eb5:2 Bb4:2 C5:4 D5:4 C5:4
  D5:2 F5:2 G5:2 D5:2 C5:4 F5:2 G5:2
  A5:2 C6:2 Bb5:2 A5:2 G5:2 Bb5:2 A5:2 F5:2
  G5:4 A5:2 E5:2 F5:4 A5:4
  D5:4 A5:4 D5:4 F5:2 C5:2
  D5:4 F5:4 D5:4 F5:2 C5:2
  D5:4 C5:4 A4:4 Bb4:4
  C5:4 A4:4 Bb4:2 D5:2 C5:4
  A4:4 C5:4 F5:4 Eb5:2 D5:2
  C5:2 Bb4:2 C5:4 D5:4 F5:4
  G5:2 Bb5:2 F5:4 G5:4 F5:4
  Eb5:2 D5:2 C5:2 Bb4:2 C5:4 D5:4
  F5:4 G5:2 Bb5:2 F5:4 G5:4
  F5:4 G4:4 F4:4 G5:2 Bb5:2
  F5:4 G5:4 F5:4 G4:4
  F4:4 Bb4:4 C5:2 F5:2 D5:4
  C5:2 F5:2 D5:4 Bb4:4 C5:4
  G4:4 F4:4 G4:4 F4:4
  Bb4:4 C5:2 F5:2 D5:4 Bb4:4
  Eb5:4 C5:4 Bb4:4
`)

// A scene holds at most 16 chords, so the 35 bars are cut in chunks of 8, one for each part.
const CHORDS =
  '1 1 1 1 1 1 5 5 5 6 2:maj 1 1 1 1 1 5 1 1 1 b7:maj 1:min b7:maj:7 5:min:7 4:min b7:maj 4:min 1:min b7:maj:7 5:min:7 4:min 6 6 2:maj:7 5 2:maj 2:maj 1 6 6 6 6 6 5 2:maj 6 5 5 1 1 4 6 4 5 5 5 5 5 5 4 5 1 5 6 2:maj 6 6 1 2 1'.split(
    ' ',
  )

const BAR = 16
const CHUNK = 8
const chunk = (n: number) => ({
  key: 'Bb',
  mode: 'major-0',
  changes: 'half',
  chords: CHORDS.slice(n * CHUNK * 2, (n + 1) * CHUNK * 2).join(' '),
  theme: THEME.filter((note) => note.step >= n * CHUNK * BAR && note.step < (n + 1) * CHUNK * BAR).map((note) => ({
    ...note,
    step: note.step - n * CHUNK * BAR,
  })),
})

const organ = (n: number): SceneSpec => {
  const { theme, ...key } = chunk(n)
  return {
    ...key,
    rhythm: 'sustain',
    sound: 'organ',
    tracks: [
      {
        name: 'Organ lead',
        sound: 'organ',
        notes: theme,
        channel: { volume: 1.5, fx: [{ type: 'reverb', space: 'hall', level: 0.3 }] },
      },
    ],
  }
}

const band = (n: number): SceneSpec => {
  const { theme, ...key } = chunk(n)
  return {
    ...key,
    rhythm: 'sustain',
    sound: 'organ',
    bass: { style: 'pedal', rhythm: 'halves', sound: 'synth' },
    tracks: [
      {
        name: 'Moog',
        sound: 'sawLead',
        notes: theme,
        channel: { volume: 0.75, fx: [{ type: 'reverb', space: 'room', level: 0.12 }] },
      },
    ],
  }
}

const solo = (n: number): SceneSpec => {
  const { theme, ...key } = chunk(n)
  return {
    ...key,
    rhythm: 'arpSixteenths',
    sound: 'glass',
    bass: { style: 'octave', rhythm: 'pump', sound: 'synth' },
    drums: { pattern: 'breakbeat', kit: 'vintage' },
    drone: 'Engine room',
    tracks: [
      {
        name: 'Moog',
        sound: 'squareLead',
        notes: theme,
        transpose: 12,
        channel: {
          volume: 0.2,
          pan: -0.3,
          fx: [
            { type: 'pingpong', division: '1/8.', feedback: 0.4, tone: 3000, mix: 0.22 },
            { type: 'reverb', space: 'room', level: 0.1 },
          ],
        },
      },
      {
        name: 'Moog low',
        sound: 'sawLead',
        notes: theme,
        channel: { volume: 0.3, pan: 0.3, fx: [{ type: 'reverb', space: 'room', level: 0.1 }] },
      },
    ],
  }
}

const gate = (n: number, lead: number, pattern: string): SceneSpec => {
  const { theme, ...key } = chunk(n)
  return {
    ...key,
    rhythm: 'sustain',
    sound: 'brass',
    bass: { style: 'pedal', rhythm: 'halves', sound: 'synth' },
    drums: { pattern, kit: 'rock' },
    drone: 'Halo',
    tracks: [
      {
        name: 'Lead',
        sound: 'overdrive',
        notes: theme,
        channel: { volume: lead, fx: [{ type: 'reverb', space: 'hall', level: 0.3 }] },
      },
      {
        name: 'Organ',
        sound: 'reed',
        notes: theme,
        transpose: -12,
        channel: { volume: lead - 0.1, fx: [{ type: 'reverb', space: 'hall', level: 0.3 }] },
      },
    ],
  }
}

export const promenade = () =>
  demoSong(
    'Promenade',
    112,
    [
      { name: 'Organ', scene: organ(0) },
      { name: 'Band', scene: band(1) },
      { name: 'Moog solo', scene: solo(2) },
      { name: 'Great gate', scene: gate(3, 0.9, 'halfTime') },
      { name: 'Finale', scene: gate(4, 1.2, 'rockDrive') },
    ],
    {
      mix: {
        channels: {
          chords: { volume: 0.8, fx: [{ type: 'reverb', space: 'room', level: 0.15 }] },
          bass: { volume: 1, fx: [{ type: 'compressor', threshold: -16, ratio: 4, attack: 15, release: 150 }] },
          drums: {
            volume: 0.8,
            fx: [
              { type: 'compressor', threshold: -24, ratio: 5, attack: 30, release: 120 },
              { type: 'reverb', space: 'room', level: 0.1 },
            ],
          },
          drone: { volume: 0.6, fx: [{ type: 'reverb', space: 'hall', level: 0.4 }] },
        },
      },
    },
  )
