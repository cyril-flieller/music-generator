import { demoSong, line, type SceneSpec, type TrackSpec } from './build'

// Tri Martolod, Breton traditional, after the abc setting in A minor with chords on The Session
// (https://thesession.org/tunes/23345#setting47712). The two strains are kept, the instrumental one and the sung
// one: the instrumental riff that opens the setting is left out, and so is the 3/4 bar of its second ending, the
// first ending serves every time. The sung strain carries no chord in the setting, it takes those of the first.
// The triplets of the sung strain are set in 32nds. The setting marks no dynamic, slur or staccato.
const STRAIN = {
  bars: 'A4:4 A4:2 A4:2 G4:4 C5:2 B4:2   A4:4 A4:2 G4:1 F#4:1 E4:2 F4:2 G4:2 E4:2   A4:4 A4:2 A4:2 G4:4 C5:2 B4:2',
  end: 'A4:4 G4:4 A4:2 E4:2 E4:2 E4:2',
}

const SUNG = {
  bars: 'A4:4 A4:1.5 B4:1.5 A4:1 G4:4 C5:2 B4:2   A4:4 A4:2 G4:1 F#4:1 E4:2 F4:2 G4:2 E4:2   A4:4 A4:1.5 B4:1.5 A4:1 G4:2 G4:2 C5:2 B4:2',
  end: 'A4:2 A4:2 G4:2 A4:4 E4:2 E4:2 E4:2',
}

const instrumental = `${STRAIN.bars}   ${STRAIN.end}`
const sung = `${SUNG.bars}   ${SUNG.end}`
const INSTRUMENTAL = line(instrumental)
const SUNG_LINE = line(sung)

// Am, G, F and E (the major chord on the fifth), a chord per beat as the setting sets them.
const CHORDS = '1 1 7 7 6 6 5:maj 5:maj 1 1 7 7 6 7 1 1'

const key = { key: 'A', mode: 'major-5', changes: 'beat' } as const
const band = {
  ...key,
  rhythm: 'folkStrum',
  sound: 'pluck',
  bass: { style: 'root-fifth', rhythm: 'quarters', sound: 'picked' },
} as const

const flute = (notes: ReturnType<typeof line>, volume = 0.85): TrackSpec => ({
  name: 'Flute',
  sound: 'flute',
  notes,
  channel: { volume, fx: [{ type: 'reverb', space: 'room', level: 0.2 }] },
})
const bombarde = (notes: ReturnType<typeof line>, volume = 0.6): TrackSpec => ({
  name: 'Bombarde',
  sound: 'bombarde',
  notes,
  transpose: 12,
  channel: { volume, pan: 0.3, fx: [{ type: 'reverb', space: 'room', level: 0.15 }] },
})
const bagpipe = (notes: ReturnType<typeof line>): TrackSpec => ({
  name: 'Bagpipe',
  sound: 'bagpipe',
  notes,
  transpose: 12,
  channel: { volume: 0.55, pan: -0.3, fx: [{ type: 'reverb', space: 'room', level: 0.15 }] },
})

const scene = (spec: Omit<SceneSpec, 'chords' | 'key' | 'mode'>): SceneSpec => ({ ...key, ...spec, chords: CHORDS })

const intro = scene({
  rhythm: 'sustain',
  sound: 'harp',
  bass: { style: 'root-fifth', rhythm: 'halves', sound: 'picked' },
  drone: 'Pipe drone',
  tracks: [flute(INSTRUMENTAL, 1)],
})

const verse = (notes: ReturnType<typeof line>) => scene({ ...band, tracks: [flute(notes)] })

const dance = (notes: ReturnType<typeof line>) =>
  scene({
    ...band,
    drums: { pattern: 'train', kit: 'acoustic' },
    tracks: [flute(notes), bombarde(notes)],
  })

const last = (notes: ReturnType<typeof line>) =>
  scene({
    ...band,
    rhythm: 'rockEighths',
    drums: { pattern: 'rockDrive', kit: 'rock' },
    drone: 'Pipe drone',
    tracks: [flute(notes), bombarde(notes), bagpipe(notes)],
  })

const end: SceneSpec = {
  key: 'A',
  mode: 'major-5',
  chords: '1',
  rhythm: 'singleHit',
  sound: 'pluck',
  bass: { style: 'pedal', rhythm: 'whole', sound: 'picked' },
  tracks: [flute(line('A4:16')), bombarde(line('A4:16'), 1)],
}

export const triMartolod = () =>
  demoSong(
    'Tri Martolod',
    112,
    [
      { name: 'Intro', scene: intro },
      { name: 'Verse', scene: verse(INSTRUMENTAL) },
      { name: 'Sung', scene: verse(SUNG_LINE) },
      { name: 'Dance', scene: dance(INSTRUMENTAL) },
      { name: 'Dance sung', scene: dance(SUNG_LINE) },
      { name: 'Last time', scene: last(INSTRUMENTAL) },
      { name: 'Last time sung', scene: last(SUNG_LINE), repeat: 2 },
      { name: 'End', scene: end },
    ],
    {
      mix: {
        channels: {
          chords: { volume: 0.8, fx: [{ type: 'reverb', space: 'room', level: 0.15 }] },
          bass: { volume: 1.05, fx: [{ type: 'compressor', threshold: -16, ratio: 3.5, attack: 15, release: 150 }] },
          drums: {
            volume: 0.9,
            fx: [
              { type: 'compressor', threshold: -24, ratio: 5, attack: 30, release: 120 },
              { type: 'reverb', space: 'room', level: 0.1 },
            ],
          },
          drone: { volume: 0.6, fx: [{ type: 'reverb', space: 'room', level: 0.15 }] },
        },
      },
    },
  )
