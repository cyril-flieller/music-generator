import { demoSong, line, at, type FxEntry, type SceneSpec, type TrackSpec } from './build'
import type { MelodyNote } from '../theory/melody'

// Saint-Saens, Danse macabre, Op. 40 (1874), first published by Durand, Schoenewerk et Cie., Paris, 1875 (IMSLP lists
// plate D. S. & Cie. 2140 for the score and 2148 for the one the engraving below is set from,
// https://imslp.org/wiki/Danse_macabre,_Op.40_(Saint-Saëns,_Camille)). Two sources, read against each other:
//  - the full orchestral score scanned at https://archive.org/details/DanseMacabre (DanseMacabre-Orchestra.pdf, 52 pages,
//    uploaded from cantorion.org, no publisher on the scan), read note by note off the images;
//  - the LilyPond engraving of the Durand score by Le Concert (le-concert.pagesperso-orange.fr, file
//    166-StSaens-DanseMacabre-lily.zip, as archived on web.archive.org in October 2023), which gives the bar numbers and
//    the letters A to N and which the written lines below were checked against, bar by bar, except the waltz cello,
//    which comes from the scan alone.
// Neither source prints a metronome mark. The only tempo words are "Mouvement modere de Valse" (page 1) and "largamente"
// on the solo violin (bar 49), so the bpm values here are a choice.
// Parts, with the bars of the score:
//  - Midnight, bars 1 to 32: the harp strikes D twelve times, the horn holds D under it, the pizzicato basses walk
//    D A C F# A C E flat D from bar 18, and the solo violin, its E string tuned down to E flat, plays the A and E flat
//    tritone and the open A and D fifths from bar 25.
//  - Waltz theme, bars 33 to 48: the flute, then the violins an octave higher, over the held cello and bassoon.
//  - Second theme, bars 49 to 64: the solo violin's falling line, largamente, over pizzicato basses.
//  - Dies irae, bars 173 to 189 (letter D): the flutes and bassoons, in the major, over the harp's thirds and the tuba's
//    held E. The trumpet statement that follows is not transcribed.
//  - Appassionato, bars 205 to 220 (letter E, five sharps): the solo violin's tune over the harp arpeggios.
//  - Bones, bars 308 to 315 (letter I is bar 309): the xylophone's last two notes and the solo violin's chords come back.
//  - Dawn, bars 470 to 477: the violin's fading D and E flat, then the D to G minor cadence.
// Pitches are the sounding ones: the horns in G are read a fourth down. The accidentals follow the key signatures, so a
// plain E is E flat in the G minor parts.
// Kept from the score: f, p, pp and "meno p" (read as pp), the accent of the appassionato, the slurs, the staccato
// dots and the tenuto quarters of the flute (as legato). Not kept: the ornaments, the pizzicato inner strings, the
// oboes and clarinets of the Dies irae, the other woodwinds and the horns and trumpets apart from the held D, the timpani and the percussion. The chords are read off the
// bass and the harp, one to a bar. The strings of the score are not transcribed, so the pad under every part is an
// arrangement choice, one sound at one level throughout. The beamed D and E flat of the last page are the fingered
// tremolo of the score, sixteenths.

const merge = (...lines: MelodyNote[][]) => lines.flat().sort((a, b) => a.step - b.step || a.midi - b.midi)

const up = (notes: MelodyNote[], semitones: number) => notes.map((n) => ({ ...n, midi: n.midi + semitones }))

// Every track sounds in the same hall, whatever the part, so only its level moves from one part to the next.
const HALL: FxEntry[] = [{ type: 'reverb', space: 'hall', level: 0.3 }]

const MIDNIGHT = {
  harp: line('f D4:12 D4:12 D4:12 D4:12 D4:12 D4:12 D4:12 D4:12 D4:12 D4:12 D4:12 D4:12'),
  horn: line('p D4:192'),
  basses: line('pp r:204 D3:4. r:8 A3:4. r:8 C3:4. r:8 F#3:4. r:8 A2:4. r:8 C3:4. r:8 Eb3:4. r:8 D3:4. r:8'),
  fiddle: merge(
    line(`
      f r:288 Eb5:12 A4:12 Eb5:8 Eb5:4 A4:8 A4:4
      Eb5:2 Eb5:2 Eb5:4. A4:4. Eb5:2 Eb5:2 Eb5:4. A4:4.
      Eb5:4. A4:4. Eb5:4. A4:4. Eb5:4. A4:4.
    `),
    line(`
      f r:288 A4:12 D4:12 A4:8 A4:4 D4:8 D4:4
      A4:2 A4:2 A4:4. D4:4. A4:2 A4:2 A4:4. D4:4.
      A4:4. D4:4. A4:4. D4:4. A4:4. D4:4.
    `),
  ),
}

const FLUTE_BARS = `
  r:4 G4:2. Bb4:2. G4:2. A4:2.
  Bb4:4~ A4:2. Bb4:2. G4:2. Bb4:2.
  ( A4:2 G4:2 ) G4:2. Bb4:2. G4:2. A4:2.
  Bb4:4~ A4:2. Bb4:2. G4:2. Bb4:2.
  Ab4:2. r:2 Ab4:2. C5:2. Ab4:2. Bb4:2.
  C5:4~ Bb4:2. C5:2. Ab4:2. C5:2.
  ( Bb4:2 Ab4:2 ) Ab4:2. C5:2. Ab4:2. Bb4:2.
  C5:4~ Ab4:2. C5:2. Bb4:2. Ab4:2.
`

const WALTZ = {
  flute: line(`p ${FLUTE_BARS} G4:4. r:8`),
  violin: at(up(line(`pp ${FLUTE_BARS}`), 12), 96),
  cello: line('r:12 pp G2:36 F2:48'),
  bassoon: line('r:96 pp G2:48 F2:48'),
}

const SECOND = {
  fiddle: line(`
    f r:8 D4:4
    G4:8 G4:4
    F4:8 F4:4
    E4:8 E4:4
    Eb4:8 Eb4:4
    D4:4 E4:4 G4:4
    F#4:4 E4:4 D4:4
    E4:8 E4:4
    F#4:4 r:4 D4:4
    G4:8 G4:4
    F4:8 F4:4
    E4:8 E4:4
    Eb4:8 Eb4:4
    D4:4 G4:4 Bb4:4
    A4:4 F#4:4 D4:4
    F#4:8 E4:4
  `),
  basses: line(
    `pp r:12 ${'G2 G2 G2 G2 G2 A2 A2 D3 G2 G2 G2 G2 G2 A2 A2'
      .split(' ')
      .map((p) => `${p}:4. r:8`)
      .join(' ')}`,
  ),
}

// The tune as the bassoons play it. The flutes sound two octaves above, and the first bassoon and the harp take the
// thirds above. The oboes, which double the tune an octave under the flutes, and the clarinets are left out.
const DIES_BARS = `
  E4:4. r:4 C#4:4.
  B3:4. r:4 C#4:4.
  A3:4. r:4 B3:4.
  G#3:4. r:4 A3:4.
  A3:4. r:4 C#4:4.
  C#4:4. r:4 D4:4.
  C#4:4. B3:4. A3:4.
  C#4:4. r:4 B3:4.
  B3:4. r:4 D4:4.
  C#4:4. r:4 D4:4.
  B3:4. r:4 C#4:4.
  A3:4. r:4 B3:4.
  B3:4. r:4 D4:4.
  D4:4. r:4 E4:4.
  D4:4. C#4:4. B3:4.
  D4:4. r:4 C#4:4.
  C#4:4. r:8
`

const DIES_THIRDS = `
  E4:4. r:4 E4:4.
  D4:4. r:4 E4:4.
  C#4:4. r:4 D4:4.
  B3:4. r:4 C#4:4.
  C#4:4. r:4 E4:4.
  E4:4. r:4 F4:4.
  E4:4. D4:4. C#4:4.
  E4:4. r:4 D4:4.
  D4:4. r:4 F4:4.
  E4:4. r:4 F4:4.
  D4:4. r:4 E4:4.
  C#4:4. r:4 D4:4.
  D4:4. r:4 F4:4.
  F4:4. r:4 G4:4.
  F4:4. E4:4. D4:4.
  F4:4. r:4 E4:4.
  E4:4. r:8
`

const DIES = (() => {
  const tune = line(`p ${DIES_BARS}`)
  const thirds = line(`p ${DIES_THIRDS}`)
  return {
    flutes: up(tune, 24),
    bassoons: tune,
    harp: merge(tune, thirds).filter((n) => n.step >= 8),
    tuba: line('p E2:88 r:8 E2:88'),
  }
})()

const APPASSIONATO = {
  fiddle: line(`
    f r:8 ( F#4:4
    B4:8 B4:4 ) ( A#4:8 A#4:4 ) ( A4:8 A4:4 ) ( G4:8^ G4:4 )
    F#4:4 G4:4 B4:4 A4:4 G4:4 F#4:4
    ( G4:8 G4:4 ) B4:12 B4:4 r:8 r:12
    r:8 ( F#4:4
    B4:8 B4:4 ) ( A#4:8 A#4:4 ) ( A4:8 A4:4 ) ( G4:8^ G4:4 )
  `),
}

const BONES = {
  xylophone: line('p Eb4:4 r:8 D4:4'),
  basses: line('p r:12 D3:4. r:8 r:12 r:12 r:8 D3:4. Db3:4. Db3:4.'),
  fiddle: merge(
    line(`
      f r:12 r:8 A4:4.
      Eb5:2 Eb5:2 Eb5:4 A4:4.
      Eb5:2 A4:2 Eb5:2 A4:2 Eb5:2 A4:2
      Eb5:4. A4:4. r:4
      r:8 Db4:4.
      Db4:2. Db4:2. Db4:4. Db4:4.
      Db4:2. Db4:2. Db4:2. Db4:2. Db4:2. Db4:2.
    `),
    line(`
      f r:12 r:8 D4:4.
      A4:2 A4:2 A4:4 D4:4.
      A4:2 D4:2 A4:2 D4:2 A4:2 D4:2
      A4:4. D4:4.
    `),
  ),
}

const DAWN = {
  fiddle: line(`p > ( ${'D4:1 Eb4:1 '.repeat(18)} ) pp D4:2`),
  basses: line('pp r:44 G2:4. A2:4. Bb2:4. G2:4. D3:4. r:8 D3:4. r:8 G2:4.'),
}

const track = (
  name: string,
  sound: string,
  notes: MelodyNote[],
  volume: number,
  pan: number,
  fx: FxEntry[] = HALL,
): TrackSpec => ({
  name,
  sound,
  notes,
  channel: { volume, pan, fx },
})

const G_MINOR = { key: 'G', mode: 'harmonic-0', meter: '3/4' } as const
const B_MAJOR = { key: 'B', mode: 'major-0', meter: '3/4' } as const
const E_MAJOR = { key: 'E', mode: 'major-0', meter: '3/4' } as const
const PAD = { sound: 'tuttiStrings', drone: 'Bowed metal' } as const

const midnight: SceneSpec = {
  ...G_MINOR,
  ...PAD,
  changes: 'double',
  chords: 'pp 5 5 5 5 5 5 5 5 5:7 5:7 5:7 5:7 5 5 5 5',
  rhythm: 'sustain',
  tracks: [
    track('Harp', 'guitar', MIDNIGHT.harp, 0.8, -0.5),
    track('Horn', 'horn', MIDNIGHT.horn, 0.5, 0.4),
    track('Cellos and basses', 'guitar', MIDNIGHT.basses, 0.8, 0.35),
    track('Solo violin', 'violin', MIDNIGHT.fiddle, 0.8, -0.1),
  ],
}

const waltz: SceneSpec = {
  ...G_MINOR,
  ...PAD,
  chords: 'pp 1 1 1 1 b7:min b7:min b7:min b7:min 1 1 1 1 b7:min b7:min b7:min b7:min',
  rhythm: 'waltz34',
  tracks: [
    track('Flute', 'flute', WALTZ.flute, 0.7, 0.15),
    track('Violin I', 'detache', WALTZ.violin, 0.6, -0.45),
    track('Cello', 'cello', WALTZ.cello, 0.55, 0.4),
    track('Bassoon', 'bassoon', WALTZ.bassoon, 0.5, 0.3),
  ],
}

const second: SceneSpec = {
  ...G_MINOR,
  ...PAD,
  chords: 'pp 1 1 1 1 1 1 5 5 5 1 1 1 1 1 5 5',
  rhythm: 'waltz34',
  tracks: [
    track('Solo violin', 'violin', SECOND.fiddle, 0.8, -0.1),
    track('Cellos and basses', 'guitar', SECOND.basses, 0.55, 0.35),
  ],
}

const dies: SceneSpec = {
  ...E_MAJOR,
  ...PAD,
  changes: 'double',
  chords: 'pp 1 1 1 1 1 1 1 1 1',
  rhythm: 'sustain',
  tracks: [
    track('Flutes', 'flute', DIES.flutes, 0.46, 0.2),
    track('Bassoons', 'bassoon', DIES.bassoons, 0.46, 0.3),
    track('Harp', 'guitar', DIES.harp, 0.46, -0.5),
    track('Tuba', 'bassoon', DIES.tuba, 0.46, 0.4),
  ],
}

const appassionato: SceneSpec = {
  ...B_MAJOR,
  ...PAD,
  chords: 'pp 1 1 1 1 b6:maj b6:maj b6:maj b6:maj 1 1 1 1 b6:maj b6:maj b6:maj b6:maj',
  rhythm: 'arpWaltz',
  tracks: [track('Solo violin', 'violin', APPASSIONATO.fiddle, 0.8, -0.1)],
}

const bones: SceneSpec = {
  ...G_MINOR,
  ...PAD,
  chords: 'pp 1 5 5 5 5 5 5 5',
  rhythm: 'waltz34',
  tracks: [
    track('Xylophone', 'marimba', BONES.xylophone, 1.1, 0.3, [
      { type: 'pingpong', division: '1/8', feedback: 0.3, mix: 0.2 },
      { type: 'reverb', space: 'hall', level: 0.3 },
    ]),
    track('Cellos and basses', 'guitar', BONES.basses, 1.2, 0.35),
    track('Solo violin', 'violin', BONES.fiddle, 0.5, -0.1),
  ],
}

const dawn: SceneSpec = {
  ...G_MINOR,
  ...PAD,
  chords: 'pp 1 1 1 1 1 5 5 1',
  rhythm: 'sustain',
  tracks: [
    track('Solo violin', 'violin', DAWN.fiddle, 0.95, -0.1),
    track('Cellos and basses', 'guitar', DAWN.basses, 0.7, 0.35),
  ],
}

export const danseMacabre = () =>
  demoSong(
    'Danse macabre',
    138,
    [
      { name: 'Midnight', scene: midnight },
      { name: 'Waltz theme', scene: waltz },
      { name: 'Second theme', bpm: 120, scene: second },
      { name: 'Dies irae', scene: dies },
      { name: 'Appassionato', scene: appassionato },
      { name: 'Bones', scene: bones },
      { name: 'Dawn', scene: dawn },
    ],
    {
      mix: {
        channels: {
          chords: { volume: 0.5, fx: [{ type: 'reverb', space: 'hall', level: 0.35 }] },
          drone: { volume: 0.5, fx: [{ type: 'reverb', space: 'hall', level: 0.5 }] },
        },
      },
    },
  )
