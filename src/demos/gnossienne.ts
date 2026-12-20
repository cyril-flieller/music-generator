import { demoSong, line, type SceneSpec, type TrackSpec } from './build'

// Satie, Gnossienne No. 1, after the Mutopia edition (https://www.mutopiaproject.org/ftp/SatieE/Gnossienne/no_1/no_1.ly).
// Satie wrote it without bar lines; the barring is the edition's. Grace notes are left out.
const ONE = line(`
  r:4 C5:2 Eb5:2 D5:4 C5:4   B4:16
  r:4 C5:2 Eb5:2 D5:4 C5:4   F5:16
  r:4 C5:2 Eb5:2 D5:4 C5:4   B4:8 G4:8
  G4:4 G4:10 r:2             G4:4 F4:28
`)

const TWO = line('Bb4:8 G4:8   Bb4:8 G4:8   G4:4 F4:28')

const THREE = line(`
  r:2 C5:2 D5:2 E5:2 F5:2 G5:2 B5:2 G5:2   F5:4 F5:12
  F5:8 E5:8   C5:8 B4:8   G4:4 F4:28
`)

const FOUR = line('r:4 C5:2 Eb5:2 D5:4 C5:4   B4:16   r:4 C5:2 Eb5:2 D5:4 C5:4   F5:16')

// F minor: Fm all along, with a C minor in theme one and B flat minor in theme two.
const piano = { key: 'F', mode: 'major-5', rhythm: 'lowChords', sound: 'piano' } as const
const melody = (notes: typeof ONE, sound = 'piano'): TrackSpec[] => [
  {
    name: 'Melody',
    sound,
    notes,
    channel: { volume: 0.9, pan: 0.1, fx: [{ type: 'reverb', space: 'hall', level: 0.42 }] },
  },
]

const one: SceneSpec = { ...piano, chords: '1 1 1 1 1 1 5 1 1', tracks: melody(ONE) }
const two: SceneSpec = { ...piano, chords: '4 4 1 1', tracks: melody(TWO) }
const three: SceneSpec = { ...piano, chords: '1 1 1 1 1 1', tracks: melody(THREE) }
const four: SceneSpec = { ...piano, chords: '1 1 1 1', drone: 'Ice cave', tracks: melody(FOUR) }

export const gnossienne = () =>
  demoSong(
    'Gnossienne No. 1',
    66,
    [
      { name: 'Theme one', scene: one, repeat: 2 },
      { name: 'Theme two', scene: two, repeat: 2 },
      { name: 'Theme three', scene: three, repeat: 2 },
      { name: 'Theme two again', scene: two, repeat: 2 },
      { name: 'Theme four', scene: four, repeat: 2 },
      { name: 'Theme two, third time', scene: two, repeat: 2 },
      { name: 'Theme three again', scene: three, repeat: 2 },
      { name: 'Theme two, last', scene: two, repeat: 2 },
    ],
    {
      mix: {
        channels: {
          chords: {
            volume: 0.55,
            fx: [
              { type: 'eq', low: 3, mid: -1, midFreq: 800, high: -3 },
              { type: 'reverb', space: 'hall', level: 0.38 },
            ],
          },
          drone: { volume: 0.55, fx: [{ type: 'reverb', space: 'hall', level: 0.5 }] },
        },
      },
    },
  )
