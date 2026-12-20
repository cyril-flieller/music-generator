import { demoSong, line, type SceneSpec } from './build'

// Mozart, Eine kleine Nachtmusik K. 525, first movement, bars 1 to 10. Notes from the Mutopia edition:
// https://www.mutopiaproject.org/ftp/MozartWA/KV525/eine-kleine-nachtmusik-mvt1/
// The first violin and the viola are the score's, the harmony follows its bass. Trills and grace notes are left out.
const CALL = line(`
  G5:4 r:2 D5:2 G5:4 r:2 D5:2    G5:2 D5:2 G5:2 B5:2 D6:4 r:4
  C6:4 r:2 A5:2 C6:4 r:2 A5:2    C6:2 A5:2 F#5:2 A5:2 D5:4 r:4
`)

const CALL_VIOLA = line(`
  G4:4 r:2 D4:2 G4:4 r:2 D4:2    G4:2 D4:2 G4:2 B4:2 D5:4 r:4
  C5:4 r:2 A4:2 C5:4 r:2 A4:2    C5:2 A4:2 F#4:2 A4:2 D4:4 r:4
`)

const ANSWER = line(`
  G5:2 r:2 G5:6 B5:2 A5:2 G5:2    A5:2 F#5:2 F#5:6 A5:2 C6:2 F#5:2
  A5:2 G5:2 G5:6 B5:2 A5:2 G5:2   A5:2 F#5:2 F#5:6 A5:2 C6:2 F#5:2
`)

const ANSWER_VIOLA = line(`
  G4:2 G4:2 G4:2 G4:2 G4:2 G4:2 G4:2 G4:2    A4:2 A4:2 A4:2 A4:2 A4:2 C5:2 F#4:2 A4:2
  G4:2 G4:2 G4:2 G4:2 G4:2 G4:2 G4:2 G4:2    A4:2 A4:2 A4:2 A4:2 A4:2 C5:2 F#4:2 A4:2
`)

const LEAD_IN = line(`
  G5:2 G5:2 F#5:2 E5:1 F#5:1 G5:2 G5:2 A5:2 G5:1 A5:1
  B5:2 B5:2 C6:2 B5:1 C6:1 D6:4 r:4
`)

const key = { key: 'G', mode: 'major-0' }
const strings = {
  ...key,
  rhythm: 'quarters',
  sound: 'strings',
  bass: { style: 'root-fifth', rhythm: 'quarters', sound: 'upright' },
} as const

const call: SceneSpec = {
  ...strings,
  chords: '1 1 5:7 5:7',
  tracks: [{ name: 'Violin', sound: 'violin', notes: CALL }],
}

const tutti: SceneSpec = {
  ...call,
  rhythm: 'eighths',
  tracks: [
    { name: 'Violin', sound: 'violin', notes: CALL, channel: { pan: -0.3 } },
    { name: 'Viola', sound: 'cello', notes: CALL_VIOLA, channel: { volume: 0.7, pan: 0.3 } },
  ],
}

const answer: SceneSpec = {
  ...strings,
  chords: '1 5:7 1 5:7',
  rhythm: 'eighths',
  tracks: [
    { name: 'Violin', sound: 'violin', notes: ANSWER, channel: { pan: -0.3 } },
    { name: 'Viola', sound: 'cello', notes: ANSWER_VIOLA, channel: { volume: 0.7, pan: 0.3 } },
  ],
}

const leadIn: SceneSpec = {
  ...strings,
  chords: '1 5 1 5',
  changes: 'half',
  tracks: [{ name: 'Violin', sound: 'violin', notes: LEAD_IN }],
}

export const nachtmusik = () =>
  demoSong('Eine kleine Nachtmusik', 132, [
    { name: 'Call', scene: call },
    { name: 'Tutti', scene: tutti },
    { name: 'Answer', scene: answer },
    { name: 'Lead-in', scene: leadIn },
  ])
