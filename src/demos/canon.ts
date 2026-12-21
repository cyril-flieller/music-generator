import { demoSong, line, type FxEntry, type SceneSpec, type TrackSpec } from './build'

// Pachelbel, Canon per 3 Violini e Basso, from the Mutopia Project edition:
// https://www.mutopiaproject.org/ftp/PachelbelJ/Canon_per_3_Violini_e_Basso/
// The cello plays the eight notes of the ground, one a beat, and every violin plays the same line two bars after the
// one before. Here each note is twice as long as in the score, so the ground (two bars in the score) is four bars with
// one chord per half bar, and the 32nd notes of the score land on the 16th grid. The score is 28 grounds long: the
// cello alone, then the violins one after the other, and a last chord.
// The edition marks no dynamic and no slur. Its one staccato dot, on the last sixteenth of bar 44, is written as a note
// of half the length followed by a rest, so every violin plays it.

// The first violin, one entry per ground from the second one. The second violin plays line n on ground n + 1, the
// third on ground n + 2.
const LINES = [
  // 1
  'F#5:8 E5:8 D5:8 C#5:8 B4:8 A4:8 B4:8 C#5:8',
  // 2
  'D5:8 C#5:8 B4:8 A4:8 G4:8 F#4:8 G4:8 E4:8',
  // 3
  'D4:4 F#4:4 A4:4 G4:4 F#4:4 D4:4 F#4:4 E4:4 D4:4 B3:4 D4:4 A4:4 G4:4 B4:4 A4:4 G4:4',
  // 4
  'F#4:4 D4:4 E4:4 C#5:4 D5:4 F#5:4 A5:4 A4:4 B4:4 G4:4 A4:4 F#4:4 D4:4 D5:4 D5:6 C#5:2',
  // 5
  'D5:2 C#5:2 D5:2 D4:2 C#4:2 A4:2 E4:2 F#4:2 D4:2 D5:2 C#5:2 B4:2 C#5:2 F#5:2 A5:2 B5:2 G5:2 F#5:2 E5:2 G5:2 F#5:2 E5:2 D5:2 C#5:2 B4:2 A4:2 G4:2 F#4:2 E4:2 G4:2 F#4:2 E4:2',
  // 6
  'D4:2 E4:2 F#4:2 G4:2 A4:2 E4:2 A4:2 G4:2 F#4:2 B4:2 A4:2 G4:2 A4:2 G4:2 F#4:2 E4:2 D4:2 B3:2 B4:2 C#5:2 D5:2 C#5:2 B4:2 A4:2 G4:2 F#4:2 E4:2 B4:2 A4:2 B4:2 A4:2 G4:2',
  // 7
  'F#4:4 F#5:4 E5:8 r:4 D5:4 F#5:8 B5:8 A5:8 B5:8 C#6:8',
  // 8
  'D6:4 D5:4 C#5:8 r:4 B4:4 D5:8 D5:12 D5:4 D5:4 G5:4 E5:4 A5:4',
  // 9
  'A5:2 F#5:1 G5:1 A5:2 F#5:1 G5:1 A5:1 A4:1 B4:1 C#5:1 D5:1 E5:1 F#5:1 G5:1 F#5:2 D5:1 E5:1 F#5:2 F#4:1 G4:1 A4:1 B4:1 A4:1 G4:1 A4:1 F#4:1 G4:1 A4:1 G4:2 B4:1 A4:1 G4:2 F#4:1 E4:1 F#4:1 E4:1 D4:1 E4:1 F#4:1 G4:1 A4:1 B4:1 G4:2 B4:1 A4:1 B4:2 C#5:1 D5:1 A4:1 B4:1 C#5:1 D5:1 E5:1 F#5:1 G5:1 A5:1',
  // 10
  'F#5:2 D5:1 E5:1 F#5:2 E5:1 D5:1 E5:1 C#5:1 D5:1 E5:1 F#5:1 E5:1 D5:1 C#5:1 D5:2 B4:1 C#5:1 D5:2 D4:1 E4:1 F#4:1 G4:1 F#4:1 E4:1 F#4:1 D5:1 C#5:1 D5:1 B4:2 D5:1 C#5:1 B4:2 A4:1 G4:1 A4:1 G4:1 F#4:1 G4:1 A4:1 B4:1 C#5:1 D5:1 B4:2 D5:1 C#5:1 D5:2 C#5:1 B4:1 C#5:1 D5:1 E5:1 D5:1 C#5:1 D5:1 B4:1 C#5:1',
  // 11
  'D5:4 r:4 C#5:4 r:4 B4:4 r:4 D5:4 r:4 D4:4 r:4 D4:4 r:4 D4:4 r:4 E4:4',
  // 12
  'r:4 A4:4 r:4 A4:4 r:4 F#4:4 r:4 A4:4 r:4 G4:4 r:4 F#4:4 r:4 G4:4 r:4 E5:4',
  // 13
  'F#5:2 F#4:2 G4:2 F#4:2 E4:2 E5:2 F#5:2 E5:2 D5:2 F#4:2 D4:2 B4:2 A4:2 A3:2 G3:2 A3:2 B3:2 B4:2 C#5:2 B4:2 A4:2 A3:2 G3:2 A3:2 B3:2 B4:2 A4:2 B4:2 C#5:2 C#4:2 B3:2 C#4:2',
  // 14
  'D4:2 D5:2 E5:2 D5:2 C#5:2 C#4:2 D4:2 C#4:2 B3:2 B4:2 A4:2 B4:2 C#5:2 C#4:2 F#4:2 E4:2 D4:2 D5:2 E5:2 G5:2 F#5:2 F#4:2 A4:2 F#5:2 D5:2 G5:2 F#5:2 G5:2 E5:2 A4:2 G4:2 A4:2',
  // 15
  'F#4:2 A4:2 A4:2 A4:2 A4:2 A4:2 A4:2 A4:2 F#4:2 F#4:2 F#4:2 F#4:2 F#4:2 F#4:2 A4:2 A4:2 G4:2 G4:2 G4:2 D5:2 D5:2 D5:2 D5:2 D5:2 D5:2 D5:2 B4:2 B4:2 A4:2 A4:2 E5:2 C#5:2',
  // 16
  'A4:2 F#5:2 F#5:2 F#5:2 E5:2 E5:2 E5:2 E5:2 D5:2 D5:2 D5:2 D5:2 A5:2 A5:2 A5:2 A5:2 B5:2 B5:2 B5:2 B5:2 A5:2 A5:2 A5:2 A5:2 B5:2 B5:2 B5:2 B5:2 C#6:2 C#5:2 C#5:2 C#5:2',
  // 17
  'D5:2 D4:1 E4:1 F#4:2 D4:2 C#4:2 C#5:1 D5:1 E5:2 C#5:2 B4:2 B3:1 C#4:1 D4:2 B3:2 C#4:2 A4:1 G4:1 F#4:2 E4:2 D4:2 G4:1 F#4:1 E4:2 G4:2 F#4:2 D4:1 E4:1 F#4:2 A4:2 G4:2 B4:1 A4:1 G4:2 F#4:2 E4:2 A4:1 G4:1 F#4:2 E4:2',
  // 18
  'F#4:2 D5:1 C#5:1 D5:2 F#4:2 A4:2 A4:1 B4:1 C#5:2 A4:2 F#4:2 D5:1 E5:1 F#5:2 D5:2 F#5:2 F#5:1 E5:1 D5:2 C#5:2 B4:2 B4:1 A4:1 B4:2 C#5:2 D5:2 F#5:1 E5:1 D5:2 F#5:2 G5:2 D5:1 C#5:1 B4:2 B4:2 A4:2 E4:2 A4:2 A4:2',
  // 19
  'A4:12 A4:4 D4:12 A4:4 G4:8 A4:8 G4:4 D4:4 D4:6 C#4:2',
  // 20
  'D4:4 D5:4 C#5:8 B4:8 A4:8 D4:6 E4:2 F#4:8 B4:8 E4:6 E4:2',
  // 21
  'F#4:6 F#5:2 F#5:2 G5:2 F#5:2 E5:2 D5:6 D5:2 D5:2 E5:2 D5:2 C#5:2 B4:8 D5:8 D5:2 C5:2 B4:2 C5:2 A4:6 A4:1 r:1',
  // 22
  'A4:6 A5:2 A5:2 B5:2 A5:2 G5:2 F#5:6 F#5:2 F#5:2 G5:2 F#5:2 E5:2 D5:2 C5:2 B4:2 C5:2 A4:6 A4:2 G4:4 D5:4 C#5:6 C#5:2',
  // 23
  'D5:4 D5:8 C#5:8 B4:8 A4:8 G4:8 F#4:10 E4:2 E4:8',
  // 24
  'F#4:4 F#5:8 E5:4 D5:4 D6:8 C6:4 B5:8 D6:4 A5:4 B5:8 A5:8',
  // 25
  'A5:8 A4:6 G4:2 F#4:8 F#5:6 E5:2 D5:12 D5:4 D5:8 C#5:8',
  // 26
  'D5:4 D4:4 C#4:4 C#5:4 B4:4 B3:4 A3:4 A4:4 G4:4 G5:4 F#5:4 F#4:4 E4:4 B4:4 E4:4 E5:4',
  // 27
  'F#5:4 F#4:4 E4:4 E5:4 D5:4 D4:4 C#4:4 C#5:4 B4:4 B5:4 A5:4 A4:4 G4:6 E5:2 A4:4 A4:4',
]

// The last chord of the score, one note for each violin.
const LAST = ['A4:8', 'F#5:8', 'D5:8']
const STEPS = 64
const HALL: FxEntry[] = [{ type: 'reverb', space: 'hall', level: 0.3 }]
const VIOLINS = [
  { sound: 'violin', channel: { volume: 0.8, pan: -0.5, fx: HALL } },
  { sound: 'violin', channel: { volume: 0.72, pan: -0.3, fx: HALL } },
  { sound: 'violin', channel: { volume: 0.65, pan: -0.1, fx: HALL } },
]

// What each violin plays over grounds from to to, the violins that have not come in yet left out.
function violins(from: number, to: number): TrackSpec[] {
  return VIOLINS.flatMap((violin, v) => {
    const notes = []
    for (let g = from; g <= to; g++) {
      const text = g === LINES.length + 1 ? LAST[v] : LINES[g - v - 1]
      if (g - v >= 1 && text) notes.push(...line(text, (g - from) * STEPS))
    }
    return notes.length > 0 ? [{ name: `Violin ${v + 1}`, notes, ...violin }] : []
  })
}

const ground = '1 5 6 3 4 1 4 5'
const cello = { style: 'pedal', rhythm: 'whole', sound: 'upright' } as const

// A part of the grounds from to to, the chords of the ground once for each.
const part = (
  name: string,
  from: number,
  to: number,
  rhythm: string,
  sound = 'harp',
  drone?: string,
): { name: string; scene: SceneSpec } => ({
  name,
  scene: {
    key: 'D',
    mode: 'major-0',
    chords: Array(to - from + 1)
      .fill(ground)
      .join(' '),
    changes: 'half',
    rhythm,
    sound,
    bass: cello,
    drone,
    tracks: violins(from, to),
  },
})

export const canon = () =>
  demoSong(
    'Canon in D',
    110,
    [
      part('Ground', 0, 0, 'arpQuarters'),
      part('Theme', 1, 1, 'arpQuarters'),
      part('Canon', 2, 2, 'arpUp'),
      part('Eighths', 3, 4, 'alberti'),
      part('Sixteenths', 5, 6, 'arpQuarters'),
      part('Wide leaps', 7, 8, 'arpUp'),
      part('Thirty-seconds', 9, 10, 'arpQuarters'),
      part('Staccato', 11, 12, 'alberti'),
      part('Sixteenths again', 13, 14, 'arpQuarters'),
      part('Repeated notes', 15, 16, 'arpUp'),
      part('Running eighths', 17, 18, 'alberti'),
      part('Long notes', 19, 20, 'arpQuarters'),
      part('Dotted', 21, 22, 'arpUp'),
      part('Slow', 23, 24, 'sustain', 'strings', 'Halo'),
      part('Octaves', 25, 26, 'sustain', 'strings', 'Halo'),
      part('Finale', 27, 27, 'sustain', 'strings', 'Halo'),
      part('End', 28, 28, 'singleHit', 'strings'),
    ],
    {
      mix: {
        channels: {
          chords: { volume: 0.65, fx: [{ type: 'reverb', space: 'hall', level: 0.25 }] },
          bass: {
            volume: 0.9,
            pan: 0.45,
            fx: [
              { type: 'compressor', threshold: -18, ratio: 2, attack: 20, release: 250 },
              { type: 'reverb', space: 'hall', level: 0.12 },
            ],
          },
          drone: { volume: 0.6, fx: [{ type: 'reverb', space: 'hall', level: 0.45 }] },
        },
      },
    },
  )
