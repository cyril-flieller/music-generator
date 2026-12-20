import { demoSong, line, type SceneSpec } from './build'

// House of the Rising Sun, the traditional tune, simplified. A minor in 6/8 with one chord per bar. D and E
// are major, borrowed from outside the mode.
const VERSE = '1 3 4:maj 6 1 3 5:maj 5:maj 1 3 4:maj 6 1 5:maj 1 5:maj'

const TUNE = line(`
  r:8 E4:2 A4:2    C5:6 C5:4 C5:2    D5:6 A4:6         A4:12
  r:8 A4:2 A4:2    C5:6 E5:4 E5:2    E5:6 D5:4 B4:2    B4:12
  r:8 E4:2 A4:2    C5:6 C5:4 C5:2    D5:6 A4:6         A4:6 C5:4 A4:2
  A4:6 C5:4 A4:2   G#4:6 B4:6        A4:12             r:12
`)

const song = { key: 'A', mode: 'major-5', meter: '6/8' } as const

const intro: SceneSpec = { ...song, chords: '1 3 4:maj 6 1 3 5:maj 5:maj', rhythm: 'arp68', sound: 'pluck' }

const verse: SceneSpec = {
  ...song,
  chords: VERSE,
  rhythm: 'arp68',
  sound: 'pluck',
  bass: { style: 'root-fifth', rhythm: 'bass68', sound: 'finger' },
  drums: { pattern: 'sixEightBallad', kit: 'vintage' },
  tracks: [{ name: 'Voice', sound: 'reed', notes: TUNE }],
}

const organ: SceneSpec = {
  ...song,
  chords: VERSE,
  rhythm: 'pulse68',
  sound: 'organ',
  bass: { style: 'root-fifth', rhythm: 'bass68', sound: 'finger' },
  drums: { pattern: 'sixEight', kit: 'vintage' },
  tracks: [{ name: 'Organ lead', sound: 'lead', notes: TUNE, transpose: 12, channel: { volume: 0.7 } }],
}

const last: SceneSpec = {
  ...song,
  chords: VERSE,
  rhythm: 'strum68',
  sound: 'pluck',
  bass: { style: 'root-fifth', rhythm: 'bass68Rock', sound: 'picked' },
  drums: { pattern: 'sixEight', kit: 'rock' },
  drone: 'Choir loft',
  tracks: [{ name: 'Voice', sound: 'reed', notes: TUNE }],
}

const outro: SceneSpec = {
  ...song,
  chords: '1 3 4:maj 6 1',
  rhythm: 'arp68',
  sound: 'pluck',
  bass: { style: 'pedal', rhythm: 'whole', sound: 'finger' },
}

export const risingSun = () =>
  demoSong('House of the Rising Sun', 120, [
    { name: 'Intro', scene: intro },
    { name: 'Verse', scene: verse, repeat: 2 },
    { name: 'Organ', scene: organ },
    { name: 'Last verse', scene: last },
    { name: 'Outro', scene: outro },
  ])
