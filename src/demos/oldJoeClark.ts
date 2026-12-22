import { demoSong, line, type FxEntry, type SceneSpec, type TrackSpec } from './build'

// Old Joe Clark, American traditional, after setting 53524 of The Session, https://thesession.org/tunes/14474 (A
// Mixolydian, with its chords: A, E and G). The abc marks no dynamic, slur or staccato, so the lines carry none. The
// A part and the B part are eight bars each, the bar written in eighths. The lead-in A of each repeat is the last beat
// of bar 8, so a part leads straight into the next one. The drums are left out, a bluegrass band has none: the guitar
// plays the boom-chick, the bass the two-beat root-fifth, banjo and mandolin trade the breaks.
const A_PART = `
  E5:4 E5:2 F5:2 G5:4 F5:4    E5:2 F5:2 E5:2 D5:2 C5:6 C5:2
  E5:4 E5:2 F5:2 G5:4 F5:4    E5:12 A4:4
  E5:4 E5:2 F5:2 G5:4 F5:4    E5:2 F5:2 E5:2 D5:2 C5:4 A4:2 B4:2
  A4:4 C5:4 B4:4 G4:4
`

const B_PART = `
  A4:4 A4:2 B4:2 A4:4 C5:2 D5:2    E5:2 F5:2 E5:2 D5:2 C5:2 B4:2 A4:4
  A4:4 A4:2 B4:2 C5:4 A4:4         G4:12 G4:4
  A4:4 A4:2 B4:2 A4:4 C5:2 D5:2    E5:2 F5:2 E5:2 D5:2 C5:2 B4:2 A4:4
  C5:2 B4:2 A4:2 C5:2 B4:2 A4:2 G4:4
`

// Bar 8 holds the A for three beats, then the lead-in of the part that follows. The last part holds it for the bar.
const a = line(`${A_PART} A4:12 A4:4`)
const b = line(`${B_PART} A4:12 A4:4`)
const lastB = line(`${B_PART} A4:16`)

const bar = (chord: string) => `${chord} ${chord}`
const split = (first: string, second: string) => `${first} ${second}`
const A = bar('1')
const E = bar('5:maj')
const G = bar('7')
const A_CHORDS = [A, A, A, E, A, A, split('1', '5:maj'), A].join(' ')
const B_CHORDS = [A, A, A, G, A, A, split('1', '5:maj'), A].join(' ')

const key = { key: 'A', mode: 'major-4', changes: 'half' }
const band = {
  ...key,
  rhythm: 'boomChick',
  sound: 'acousticGuitar',
  bass: { style: 'root-fifth', rhythm: 'country', sound: 'acousticBass' },
} as const

const dry: FxEntry[] = [{ type: 'reverb', space: 'room', level: 0.1 }]

const banjo = (notes: ReturnType<typeof line>, pan = 0): TrackSpec => ({
  name: 'Banjo',
  sound: 'banjo',
  notes,
  channel: { volume: 1.3, pan, fx: dry },
})
const mandolin = (notes: ReturnType<typeof line>, pan = 0): TrackSpec => ({
  name: 'Mandolin',
  sound: 'mandolin',
  notes,
  channel: { volume: 1.3, pan, fx: dry },
})

const scene = (chords: string, tracks: TrackSpec[]): SceneSpec => ({ ...band, chords, tracks })

export const oldJoeClark = () =>
  demoSong(
    'Old Joe Clark',
    168,
    [
      { name: 'Banjo, A part', scene: scene(A_CHORDS, [banjo(a)]), repeat: 2 },
      { name: 'Banjo, B part', scene: scene(B_CHORDS, [banjo(b)]), repeat: 2 },
      { name: 'Mandolin, A part', scene: scene(A_CHORDS, [mandolin(a)]), repeat: 2 },
      { name: 'Mandolin, B part', scene: scene(B_CHORDS, [mandolin(b)]), repeat: 2 },
      { name: 'Together, A part', scene: scene(A_CHORDS, [banjo(a, -0.25), mandolin(a, 0.25)]), repeat: 2 },
      { name: 'Together, B part', scene: scene(B_CHORDS, [banjo(b, -0.25), mandolin(b, 0.25)]) },
      { name: 'Last B part', scene: scene(B_CHORDS, [banjo(lastB, -0.25), mandolin(lastB, 0.25)]) },
    ],
    {
      mix: {
        master: 1.3,
        channels: {
          chords: { volume: 0.8, fx: [{ type: 'reverb', space: 'room', level: 0.1 }] },
          bass: { volume: 1.1, fx: [{ type: 'compressor', threshold: -16, ratio: 3.5, attack: 15, release: 150 }] },
        },
      },
    },
  )
