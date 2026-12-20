import { demoSong, line, type SceneSpec, type TrackSpec } from './build'

// Greensleeves, the traditional English tune. Melody and chords read off the Mutopia hymn tune setting for four voices:
// https://www.mutopiaproject.org/ftp/Traditional/greensleeves/
// The score is in E minor, here it is moved up a fourth to A minor in 6/8, two chords a bar. E is the major chord on
// the fifth, borrowed from outside the natural minor, and the F# in bar 7 is the dorian sixth.
// The score marks no dynamic and one slur, on the dotted eighth and the sixteenth of the last refrain line, kept here.
const VERSE_TUNE = `
  C5:4 D5:2 E5:3 F5:1 E5:2    D5:4 B4:2 G4:3 A4:1 B4:2    C5:4 A4:2 A4:3 G#4:1 A4:2    B4:6 E4:4 A4:2
  C5:4 D5:2 E5:3 F5:1 E5:2    D5:4 B4:2 G4:3 A4:1 B4:2    C5:3 B4:1 A4:2 G#4:3 F#4:1 G#4:2    A4:6 A4:4
`

// The refrain ends on a pickup that brings the verse back in, the last one leaves it out.
const REFRAIN_TUNE = `
  G5:6 G5:3 F#5:1 E5:2    D5:4 B4:2 G4:3 A4:1 B4:2    C5:4 A4:2 A4:3 G#4:1 A4:2    B4:4 G#4:2 E4:4 r:2
  G5:6 G5:3 F5:1 E5:2    D5:4 B4:2 ( G4:3 A4:1 ) B4:2    C5:3 B4:1 A4:2 G#4:3 F#4:1 G#4:2    A4:6 A4:4
`

const VERSE = line(VERSE_TUNE)
const REFRAIN = line(`${REFRAIN_TUNE} A4:2`)
const LAST_REFRAIN = line(REFRAIN_TUNE)

const verseChords = '1 3 7 7 1 4 5:maj 1 1 3 7 7 1 5:maj 1 1'
const refrainChords = '5 3 7 7 1 4 5:maj 5:maj 5 3 7 7 1 5:maj 1 1'

const song = { key: 'A', mode: 'major-5', meter: '6/8', changes: 'half' } as const
const ballad = {
  ...song,
  rhythm: 'arp68',
  sound: 'pluck',
  bass: { style: 'root-fifth', rhythm: 'bass68', sound: 'finger' },
  drums: { pattern: 'sixEightBallad', kit: 'vintage' },
} as const
const full = {
  ...song,
  rhythm: 'strum68',
  sound: 'pluck',
  bass: { style: 'root-fifth', rhythm: 'bass68Rock', sound: 'picked' },
  drums: { pattern: 'sixEight', kit: 'rock' },
  drone: 'Choir loft',
} as const

const voice = (notes: typeof VERSE): TrackSpec[] => [
  {
    name: 'Voice',
    sound: 'reed',
    notes,
    channel: { volume: 0.8, pan: 0.1, fx: [{ type: 'reverb', space: 'hall', level: 0.3 }] },
  },
]
const organ = (notes: typeof VERSE): TrackSpec[] => [
  {
    name: 'Organ lead',
    sound: 'organ',
    notes,
    transpose: 12,
    channel: { volume: 0.7, pan: -0.1, fx: [{ type: 'reverb', space: 'hall', level: 0.3 }] },
  },
  {
    name: 'Voice',
    sound: 'reed',
    notes,
    channel: { volume: 0.6, pan: 0.3, fx: [{ type: 'reverb', space: 'hall', level: 0.3 }] },
  },
]

const intro: SceneSpec = {
  ...song,
  chords: '1 3 7 7 1 4 5:maj 1',
  rhythm: 'arp68',
  sound: 'pluck',
  bass: ballad.bass,
}
const verse: SceneSpec = { ...ballad, chords: verseChords, tracks: voice(VERSE) }
const refrain: SceneSpec = { ...ballad, chords: refrainChords, tracks: voice(REFRAIN) }
const fullVerse: SceneSpec = { ...full, chords: verseChords, tracks: organ(VERSE) }
const fullRefrain: SceneSpec = { ...full, chords: refrainChords, tracks: organ(LAST_REFRAIN) }

const outro: SceneSpec = {
  key: 'A',
  mode: 'major-5',
  meter: '6/8',
  chords: '4 5:maj 1 1',
  rhythm: 'arp68',
  sound: 'pluck',
  bass: { style: 'pedal', rhythm: 'whole', sound: 'finger' },
}

export const greensleeves = () =>
  demoSong(
    'Greensleeves',
    120,
    [
      { name: 'Intro', scene: intro },
      { name: 'Verse', scene: verse },
      { name: 'Refrain', scene: refrain },
      { name: 'Full verse', scene: fullVerse },
      { name: 'Full refrain', scene: fullRefrain },
      { name: 'Outro', scene: outro },
    ],
    {
      mix: {
        channels: {
          chords: { volume: 0.85, fx: [{ type: 'reverb', space: 'hall', level: 0.22 }] },
          bass: { volume: 0.9, fx: [{ type: 'compressor', threshold: -18, ratio: 2, attack: 20, release: 250 }] },
          drums: {
            volume: 0.6,
            fx: [
              { type: 'compressor', threshold: -18, ratio: 2, attack: 20, release: 250 },
              { type: 'reverb', space: 'room', level: 0.15 },
            ],
          },
          drone: { volume: 0.7, fx: [{ type: 'reverb', space: 'hall', level: 0.45 }] },
        },
      },
    },
  )
