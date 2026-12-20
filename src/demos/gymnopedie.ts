import { demoSong, line, type SceneSpec } from './build'

// Satie, Gymnopedie No. 1. In D major the two chords are IVmaj7 and Imaj7, rocking every bar in 3/4.
const ROCK = '4:7 1:7 4:7 1:7 4:7 1:7 4:7 1:7'

const FIRST = line(`
  r:4 F#5:4 A5:4   G5:4 F#5:4 C#5:4   B4:4 C#5:4 D5:4   A4:12
  F#4:48
`)

const SECOND = line(`
  r:4 F#5:4 A5:4   G5:4 F#5:4 C#5:4   B4:4 C#5:4 D5:4   A4:12
  C#5:12           F#5:12             E5:24
`)

const piano = { key: 'D', mode: 'major-0', meter: '3/4', rhythm: 'waltz34', sound: 'keys' } as const

const intro: SceneSpec = { ...piano, chords: '4:7 1:7 4:7 1:7' }

const first: SceneSpec = {
  ...piano,
  chords: ROCK,
  tracks: [{ name: 'Melody', sound: 'vibes', notes: FIRST }],
}

const second: SceneSpec = {
  ...piano,
  chords: ROCK,
  drone: 'Halo',
  tracks: [{ name: 'Melody', sound: 'flute', notes: SECOND, channel: { volume: 0.8 } }],
}

const outro: SceneSpec = {
  ...piano,
  chords: '4:7 1:7 4:7 1',
  rhythm: 'sustain',
  sound: 'epiano',
  tracks: [{ name: 'Melody', sound: 'vibes', notes: line('r:36 D5:12') }],
}

export const gymnopedie = () =>
  demoSong('Gymnopedie No. 1', 72, [
    { name: 'Intro', scene: intro },
    { name: 'First phrase', scene: first },
    { name: 'Second phrase', scene: second },
    { name: 'First phrase again', scene: first },
    { name: 'Outro', scene: outro },
  ])
