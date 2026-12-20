import { demoSong, line, type SceneSpec, type TrackSpec } from './build'

// La jument de Michao, Breton traditional, after a MuseScore flute transcription with chords
// (https://musescore.com/user/28594606/scores/5379282). The transcription marks no dynamic, slur or articulation, so the
// lines carry none. Barred in 4/4 with a few lengths evened out so each line
// fills two bars, its pickup ending the line before.
const BODY = {
  verse: 'E4:3 F#4:1 E4:2 D4:2 E4:4 A4:2 G4:1 F#4:1   E4:1 E4:1 E4:1 F#4:1 E4:2 D4:2',
  refrain: 'E4:1 F#4:1 G4:1 G4:1 F#4:1 E4:1 D4:2 D4:2 G4:2 G4:1 G4:3   A4:1 A4:1 G4:1 F#4:1 E4:2 D4:2',
  neuf: 'E4:3 F#4:1 E4:2 D4:2 E4:3 E4:1 E4:1 E4:1 E4:1 F#4:1   G4:2 G4:2 E4:1 E4:1 E4:1 D4:1',
  poulain: 'E4:2 E4:2 E4:1 F#4:1 G4:1 E4:1 D4:2 D4:2 G4:1 G4:1 G4:1 G4:1   A4:2 A4:2 E4:1 E4:1 E4:1 D4:1',
  hiver: 'E4:1 E4:1 E4:1 A4:2 G4:2 F#4:4 F#4:1 E4:1 E4:1 E4:1 F#4:1   G4:2 G4:2 E4:1 E4:1 E4:1 D4:1',
}

const PICKUP = {
  verse: 'A4:1 G4:2 F#4:2',
  refrain: 'E4:2 E4:1 E4:1 E4:2',
  poulain: 'E4:1 E4:1 E4:1 E4:1 E4:1',
  hiver: 'E4:1 A4:2 G4:2 E4:1',
}

// Each line closes on a held E, then the pickup of the line that follows.
const lineOf = (body: string, next: string | null) => {
  const pickup = next ? next.split(' ').reduce((n, t) => n + Number(t.split(':')[1]), 0) : 0
  return `${body} E4:${8 - pickup}${next ? ` ${next}` : ''}`
}

type Line = keyof typeof BODY
const lines = (...pairs: [Line, keyof typeof PICKUP | null][]) =>
  line(pairs.map(([body, next]) => lineOf(BODY[body], next ? PICKUP[next] : null)).join(' '))

// E minor, a chord per beat as the transcription sets them: Em, D and C.
const CHORDS: Record<Line, string> = {
  verse: '1 7 1 7 1 7 1 1',
  refrain: '1 1 7 7 6 7 1 1',
  neuf: '1 7 1 1 1 7 1 1',
  poulain: '1 1 7 7 6 7 1 1',
  hiver: '1 7 7 7 6 7 1 1',
}

const key = { key: 'E', mode: 'major-5', changes: 'beat' }
const band = {
  ...key,
  rhythm: 'folkStrum',
  sound: 'pluck',
  bass: { style: 'root-fifth', rhythm: 'quarters', sound: 'picked' },
} as const

const voice = (notes: ReturnType<typeof line>): TrackSpec => ({
  name: 'Voice',
  sound: 'flute',
  notes,
  channel: { volume: 0.85, fx: [{ type: 'reverb', space: 'room', level: 0.2 }] },
})
const bombarde = (notes: ReturnType<typeof line>, volume = 0.6): TrackSpec => ({
  name: 'Bombarde',
  sound: 'bombarde',
  notes,
  transpose: 12,
  channel: { volume, pan: 0.3, fx: [{ type: 'reverb', space: 'room', level: 0.15 }] },
})

const scene = (which: Line[], spec: Omit<SceneSpec, 'chords' | 'key' | 'mode'>): SceneSpec => ({
  ...key,
  ...spec,
  chords: which.map((l) => CHORDS[l]).join(' '),
})

const intro = scene(['refrain', 'refrain'], {
  rhythm: 'sustain',
  sound: 'accordion',
  drone: 'Bowed metal',
  bass: band.bass,
  tracks: [bombarde(lines(['refrain', 'refrain'], ['refrain', 'verse']))],
})

const verse = scene(['verse', 'verse'], {
  ...band,
  drums: { pattern: 'train', kit: 'acoustic' },
  tracks: [voice(lines(['verse', 'verse'], ['verse', 'refrain']))],
})

const refrain = scene(['refrain', 'refrain'], {
  ...band,
  rhythm: 'rockEighths',
  drums: { pattern: 'rockDrive', kit: 'rock' },
  tracks: [
    voice(lines(['refrain', 'refrain'], ['refrain', 'verse'])),
    bombarde(lines(['refrain', 'refrain'], ['refrain', 'verse'])),
  ],
})

const neuf = scene(['neuf', 'poulain'], {
  ...band,
  drums: { pattern: 'train', kit: 'acoustic' },
  tracks: [voice(lines(['neuf', 'poulain'], ['poulain', 'poulain']))],
})

const poulain = scene(['poulain', 'hiver'], {
  ...band,
  rhythm: 'rockEighths',
  drums: { pattern: 'rockDrive', kit: 'rock' },
  tracks: [
    voice(lines(['poulain', 'hiver'], ['hiver', 'hiver'])),
    bombarde(lines(['poulain', 'hiver'], ['hiver', 'hiver'])),
  ],
})

const hiver = scene(['hiver', 'verse'], {
  ...band,
  rhythm: 'rockEighths',
  drums: { pattern: 'rockDrive', kit: 'rock' },
  drone: 'Bowed metal',
  tracks: [
    {
      name: 'Bagpipe',
      sound: 'bagpipe',
      notes: lines(['hiver', 'verse'], ['verse', 'refrain']),
      transpose: 12,
      channel: { volume: 0.55, pan: -0.3, fx: [{ type: 'reverb', space: 'room', level: 0.15 }] },
    },
    voice(lines(['hiver', 'verse'], ['verse', 'refrain'])),
  ],
})

const last = scene(['refrain', 'refrain'], {
  ...band,
  rhythm: 'rockEighths',
  drums: { pattern: 'rockDrive', kit: 'rock' },
  tracks: [
    voice(lines(['refrain', 'refrain'], ['refrain', null])),
    bombarde(lines(['refrain', 'refrain'], ['refrain', null])),
  ],
})

const end: SceneSpec = {
  key: 'E',
  mode: 'major-5',
  chords: '1',
  rhythm: 'singleHit',
  sound: 'pluck',
  bass: { style: 'pedal', rhythm: 'whole', sound: 'picked' },
  tracks: [voice(line('E4:16')), bombarde(line('E4:16'), 1)],
}

export const michao = () =>
  demoSong(
    'La jument de Michao',
    120,
    [
      { name: 'Intro', scene: intro },
      { name: 'Verse', scene: verse },
      { name: 'Refrain', scene: refrain },
      { name: 'Nine years', scene: neuf },
      { name: 'The foal', scene: poulain },
      { name: 'Winter', scene: hiver },
      { name: 'Last refrain', scene: last, repeat: 2 },
      { name: 'End', scene: end },
    ],
    {
      mix: {
        channels: {
          chords: { volume: 0.8, fx: [{ type: 'reverb', space: 'room', level: 0.15 }] },
          bass: { volume: 1.05, fx: [{ type: 'compressor', threshold: -16, ratio: 3.5, attack: 15, release: 150 }] },
          drums: {
            volume: 1,
            fx: [
              { type: 'compressor', threshold: -24, ratio: 5, attack: 30, release: 120 },
              { type: 'reverb', space: 'room', level: 0.1 },
            ],
          },
          drone: { volume: 0.6, fx: [{ type: 'reverb', space: 'hall', level: 0.35 }] },
        },
      },
    },
  )
