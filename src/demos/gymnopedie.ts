import { demoSong, line, type FxEntry, type SceneSpec, type TrackSpec } from './build'

// Satie, Gymnopedie No. 1, after the Mutopia edition (https://www.mutopiaproject.org/ftp/SatieE/gymnopedie_1/gymnopedie_1.ly).
// A low bass note on the first beat, the chord on the second held through the third. The bass is the score's, so the
// pedal D stays under the chords of the third phrase. The piece is played twice, with its two endings.
const ROCK = '4:7 1:7 4:7 1:7 f 4:7 1:7 4:7 1:7'

// The melody carries the markings of the top staff: pp, the hairpins and the slurs. The staff marks no dynamic at the
// start of the second phrase and after it, so pp stays in force and is restated there. The chords carry those of the
// inner voice: f at bar 9, pp at bar 13 and p at bar 22 of the score, the last holding through the endings. The bars
// before the f are unmarked. The bass staff has no markings.
const FIRST = line('r:4 pp ( < F#5:4 A5:4 G5:4 F#5:4 C#5:4 B4:4 ! C#5:4 > D5:4 A4:12 ! F#4:48 )')

const SECOND = line('r:4 pp ( < F#5:4 A5:4 G5:4 F#5:4 C#5:4 B4:4 C#5:4 ! D5:4 > A4:12 C#5:12 F#5:12 ! E4:36 )')

const THIRD = line(`
  pp ( < A4:4 B4:4 C5:4   E5:4 D5:4 B4:4   D5:4 C5:4 ! B4:4   > D5:20 ! ) ( < D5:4
  E5:4 F5:4 G5:4   A5:4 C5:4 ! D5:4   > E5:4 D5:4 B4:4   ! D5:20 ) D5:4
`)

const END_ONE = line(
  'pp ( < G5:12 ! F#5:12   B4:4 A4:4 B4:4   C#5:4 D5:4 E5:4   C#5:4 > D5:4 E5:4   F#4:12   ! C5:12 )   D5:12',
)
const END_TWO = line(
  'pp ( < G5:12 ! F5:12   B4:4 C5:4 F5:4   E5:4 D5:4 C5:4   E5:4 D5:4 > C5:4   F4:12   C5:12   ! D5:12 )',
)

const bars = (pitches: string) =>
  line(
    pitches
      .split(' ')
      .map((p) => `${p}:12`)
      .join(' '),
  )
const BASS = {
  rock: bars('G2 D2 G2 D2 G2 D2 G2 D2'),
  second: bars('G2 D2 G2 D2 F#2 B1 E2 E2 D2'),
  third: bars('A1 D2 D2 D2 D2 D2 D2 D2 D2 D2'),
  endOne: bars('E2 F#2 B1 E2 E2 E2 A2 D2'),
  endTwo: bars('E2 E2 E2 E2 E2 E2 A2 D2'),
}

const hall = (level: number): FxEntry[] => [{ type: 'reverb', space: 'hall', level }]
const piano = { key: 'D', mode: 'major-0', meter: '3/4', rhythm: 'heldTwo34', sound: 'piano' } as const
const tracks = (melody: typeof FIRST | null, bass: typeof FIRST): TrackSpec[] => [
  ...(melody
    ? [
        {
          name: 'Melody',
          sound: 'piano',
          notes: melody,
          channel: { volume: 0.9, pan: 0.1, fx: hall(0.4) },
        },
      ]
    : []),
  {
    name: 'Bass',
    sound: 'piano',
    notes: bass,
    channel: { volume: 0.7, pan: -0.15, fx: hall(0.35) },
  },
]

const intro: SceneSpec = { ...piano, chords: '4:7 1:7 4:7 1:7', tracks: tracks(null, bars('G2 D2 G2 D2')) }
const first: SceneSpec = { ...piano, chords: ROCK, tracks: tracks(FIRST, BASS.rock) }
const second: SceneSpec = {
  ...piano,
  chords: 'pp 4:7 1:7 4:7 1:7 3 6 2 2:7 1:min',
  tracks: tracks(SECOND, BASS.second),
}
const third: SceneSpec = {
  ...piano,
  chords: 'p 5:min 2:7 2:7 5:min 1:maj:dom7 1:min:dom7 5:min 2:7 5:min 1:maj:dom7',
  tracks: tracks(THIRD, BASS.third),
}
const endOne: SceneSpec = { ...piano, chords: 'p 2 3 6 5 3 2:7 5:min:7 1', tracks: tracks(END_ONE, BASS.endOne) }
const endTwo: SceneSpec = {
  ...piano,
  chords: 'p 2 1:min b3:maj 5:min b3:maj 2:7 5:min:7 1:min',
  tracks: tracks(END_TWO, BASS.endTwo),
}

export const gymnopedie = () =>
  demoSong(
    'Gymnopedie No. 1',
    72,
    [
      { name: 'Intro', scene: intro },
      { name: 'First phrase', scene: first },
      { name: 'Second phrase', scene: second },
      { name: 'Third phrase', scene: third },
      { name: 'First ending', scene: endOne },
      { name: 'First phrase again', scene: first },
      { name: 'Second phrase again', scene: second },
      { name: 'Third phrase again', scene: third },
      { name: 'Second ending', scene: endTwo },
    ],
    {
      mix: {
        channels: {
          chords: {
            volume: 0.55,
            fx: [
              { type: 'eq', low: 3, mid: -1, midFreq: 800, high: -3 },
              { type: 'reverb', space: 'hall', level: 0.35 },
            ],
          },
        },
      },
    },
  )
