import { pulseCount, type Meter, type MeterTagged } from './time'

export const DRUM_VOICES = ['crash', 'ride', 'openHat', 'closedHat', 'tom', 'clap', 'rim', 'snare', 'kick'] as const
export type DrumVoice = (typeof DRUM_VOICES)[number]

export const VOICE_LABELS: Record<DrumVoice, string> = {
  crash: 'Crash',
  ride: 'Ride',
  openHat: 'Open hat',
  closedHat: 'Closed hat',
  tom: 'Tom',
  clap: 'Clap',
  rim: 'Rim',
  snare: 'Snare',
  kick: 'Kick',
}

// The usual short names of a drum machine's voices.
export const VOICE_ABBREVIATIONS: Record<DrumVoice, string> = {
  crash: 'CR',
  ride: 'RD',
  openHat: 'OH',
  closedHat: 'CH',
  tom: 'TM',
  clap: 'CP',
  rim: 'RS',
  snare: 'SD',
  kick: 'BD',
}

export type Hit = '.' | 'g' | 'x' | 'X'

export interface DrumPattern extends MeterTagged {
  name: string
  genre: string
  steps: number
  rows: Partial<Record<DrumVoice, string>>
}

const p = (
  name: string,
  genre: string,
  rows: Partial<Record<DrumVoice, string>>,
  meters?: readonly Meter[],
): DrumPattern => {
  const steps = Math.max(...Object.values(rows).map((r) => r!.length))
  return { name, genre, steps, rows, meters }
}

const EIGHTH_HATS = 'x.x.x.x.x.x.x.x.'
const SIXTEENTH_HATS = 'xoxoxoxoxoxoxoxo'
const BACKBEAT = '....x.......x...'

export const DRUM_PATTERNS: Record<string, DrumPattern> = {
  rock: p('Basic rock', 'Rock', { kick: 'x.......x.x.....', snare: BACKBEAT, closedHat: EIGHTH_HATS }),
  rockDrive: p('Driving rock', 'Rock', {
    kick: 'x......xx.x.....',
    snare: BACKBEAT,
    closedHat: EIGHTH_HATS,
    crash: 'x...............',
  }),
  halfTime: p('Half-time', 'Rock', { kick: 'x.........x.....', snare: '........x.......', closedHat: EIGHTH_HATS }),
  punk: p('Punk', 'Rock', { kick: 'x...x...x...x...', snare: '..x...x...x...x.', crash: 'x...............' }),
  metal: p('Double kick', 'Metal', { kick: 'xxxxxxxxxxxxxxxx', snare: BACKBEAT, crash: 'x.......x.......' }),
  ballad: p('Pop ballad', 'Pop', { kick: 'x.....x.x.......', snare: BACKBEAT, closedHat: SIXTEENTH_HATS }),
  pop: p('Pop groove', 'Pop', {
    kick: 'x..x..x...x.....',
    snare: BACKBEAT,
    clap: '............x...',
    closedHat: EIGHTH_HATS,
  }),
  motown: p('Motown', 'Soul / funk', {
    kick: 'x...x...x...x...',
    snare: BACKBEAT,
    closedHat: EIGHTH_HATS,
    rim: 'x.x.x.x.x.x.x.x.',
  }),
  funk: p('Funk', 'Soul / funk', {
    kick: 'x..x..x...x.....',
    snare: '....x..o.o..x..o',
    closedHat: SIXTEENTH_HATS,
    openHat: '.......x........',
  }),
  breakbeat: p('Breakbeat', 'Soul / funk', {
    kick: 'x.x.......xx....',
    snare: '....x..o.o..x..o',
    closedHat: EIGHTH_HATS,
  }),
  fourFloor: p('Four on the floor', 'Dance', { kick: 'x...x...x...x...', closedHat: EIGHTH_HATS, clap: BACKBEAT }),
  disco: p('Disco', 'Dance', {
    kick: 'x...x...x...x...',
    snare: BACKBEAT,
    closedHat: 'x...x...x...x...',
    openHat: '..x...x...x...x.',
  }),
  house: p('House', 'Dance', {
    kick: 'x...x...x...x...',
    clap: BACKBEAT,
    closedHat: 'x.xxx.xxx.xxx.xx',
    openHat: '..x...x...x...x.',
  }),
  boomBap: p('Boom bap', 'Hip-hop', { kick: 'x......x.x......', snare: BACKBEAT, closedHat: EIGHTH_HATS }),
  trap: p('Trap', 'Hip-hop', {
    kick: 'x......x..x.....',
    snare: '........x.......',
    clap: '........x.......',
    closedHat: 'x.x.x.xxx.x.xxxx',
  }),
  lofi: p('Lo-fi', 'Hip-hop', {
    kick: 'x.....x...x.....',
    snare: BACKBEAT,
    closedHat: 'o.o.o.o.o.o.o.o.',
    rim: '.......o........',
  }),
  shuffle: p('Shuffle', 'Blues / jazz', { kick: 'x.....x.....', snare: '...x.....x..', closedHat: 'x.xx.xx.xx.x' }),
  swing: p('Jazz swing', 'Blues / jazz', {
    ride: 'x..x.xx..x.x',
    closedHat: '...x.....x..',
    kick: 'o..o..o..o..',
  }),
  brush: p('Jazz ballad', 'Blues / jazz', { ride: 'x..x..x..x..', rim: '...x.....x..', kick: 'o.....o.....' }),
  train: p('Train beat', 'Country / folk', { kick: 'x...x...x...x...', snare: 'oxoxoxoxoxoxoxox' }),
  twoStep: p('Country two-step', 'Country / folk', {
    kick: 'x.......x.......',
    snare: BACKBEAT,
    closedHat: EIGHTH_HATS,
  }),
  bossa: p('Bossa nova', 'Latin', { kick: 'x..xx..xx..xx..x', rim: 'x..x..x...x..x..', closedHat: EIGHTH_HATS }),
  samba: p('Samba', 'Latin', { kick: 'x..xx..xx..xx..x', closedHat: SIXTEENTH_HATS, rim: 'x.x..x.x..x.x..x' }),
  tresillo: p('Tresillo', 'Latin', { kick: 'x..x..x.x..x..x.', rim: '....x.......x...', closedHat: EIGHTH_HATS }),
  reggae: p('Reggae one-drop', 'Reggae / afro', {
    kick: '........x.......',
    rim: '........x.......',
    closedHat: '..x...x...x...x.',
  }),
  afrobeat: p('Afrobeat', 'Reggae / afro', {
    kick: 'x.....x.x...x...',
    snare: '....x..o....x.o.',
    closedHat: 'x.xxx.xxx.xxx.xx',
    openHat: '.......x.......x',
  }),
  tom: p('Tribal toms', 'Reggae / afro', { kick: 'x.....x...x.....', tom: '..x.x...x.x.x.xx', closedHat: EIGHTH_HATS }),
  waltz: p('Waltz', 'Waltz', { kick: 'x...........', snare: '....x...x...', closedHat: 'x.x.x.x.x.x.' }, ['3/4']),
  waltzBrush: p('Waltz brush', 'Waltz', { ride: 'x...x.x.x...', snare: '....o...o...', kick: 'o...........' }, ['3/4']),
  jazzWaltz: p(
    'Jazz waltz',
    'Blues / jazz',
    { ride: 'x...x.x.x...', closedHat: '....x...x...', kick: 'o...........', snare: '..........o.' },
    ['3/4'],
  ),
  waltzBallad: p('Waltz ballad', 'Pop', { kick: 'x.....x.....', snare: '........x...', closedHat: 'x.x.x.x.x.x.' }, [
    '3/4',
  ]),
  waltzToms: p('Toms waltz', 'Waltz', { kick: 'x...........', tom: '....x...x.o.' }, ['3/4']),
  countryWaltz: p(
    'Country waltz',
    'Country / folk',
    { kick: 'x...........', rim: '....x...x...', closedHat: 'x...x...x...' },
    ['3/4'],
  ),
  minuet: p('Minuet', 'Waltz', { kick: 'x...........', closedHat: 'x...o...o...' }, ['3/4']),
  oomPahPah: p('Oom-pah-pah', 'Waltz', { kick: 'x...........', snare: '....x...x.o.', crash: 'x...........' }, ['3/4']),
  bolero: p('Bolero snare', 'Latin', { snare: 'x.xxx.xxx.x.' }, ['3/4']),
  mazurka: p('Mazurka', 'Waltz', { kick: 'x...........', snare: '........x...', closedHat: 'x..xx...x...' }, ['3/4']),
  sixEight: p('6/8', 'Compound', { kick: 'x...........', snare: '......x.....', closedHat: 'x.x.x.x.x.x.' }, ['6/8']),
  sixEightBallad: p(
    '6/8 ballad',
    'Compound',
    { kick: 'x.......x...', rim: '......x.....', closedHat: 'x.o.o.x.o.o.' },
    ['6/8'],
  ),
  sixEightRock: p(
    '6/8 rock',
    'Rock',
    { kick: 'x...x.......', snare: '......x.....', closedHat: 'x.x.x.x.x.x.', crash: 'x...........' },
    ['6/8'],
  ),
  sixEightBlues: p('6/8 blues', 'Blues / jazz', { ride: 'x.x.x.x.x.x.', kick: 'x.....o.....', snare: '....o.x...o.' }, [
    '6/8',
  ]),
  sixEightDoowop: p('Doo-wop 6/8', 'Soul / funk', { kick: 'x.......x...', snare: 'o.o.o.x.o.o.' }, ['6/8']),
  bembe: p('Bembe bell', 'Latin', { ride: 'x.x.xx.x.x.x', closedHat: 'x..x..x..x..', kick: 'x.....x.....' }, ['6/8']),
  jig: p('Celtic jig', 'Country / folk', { kick: 'x...........', tom: 'x.o.o.x.o.o.' }, ['6/8']),
  sixEightMarch: p('6/8 march', 'Compound', { kick: 'x.....x.....', snare: '..x.x...x.x.' }, ['6/8']),
}

const STRONG: DrumVoice[] = ['kick', 'snare', 'clap', 'crash']

function level(voice: DrumVoice, ch: string | undefined, step: number, perPulse: number): Hit {
  if (ch === 'o') return 'g'
  if (ch !== 'x') return '.'
  return STRONG.includes(voice) || step % perPulse === 0 ? 'X' : 'x'
}

// The steps of a pattern are spread over the bar of the meter it plays in, the first one it is written for by default.
// The first step of each felt beat is accented.
export function patternRows(
  pattern: DrumPattern,
  meter: Meter | undefined = pattern.meters?.[0],
): Record<DrumVoice, Hit[]> {
  const perPulse = pattern.steps / pulseCount(meter)
  return Object.fromEntries(
    DRUM_VOICES.map((v) => {
      const row = pattern.rows[v] ?? ''
      return [v, Array.from({ length: pattern.steps }, (_, k) => level(v, row[k], k, perPulse))]
    }),
  ) as Record<DrumVoice, Hit[]>
}

const NEXT: Record<Hit, Hit> = { '.': 'x', x: 'X', X: 'g', g: '.' }

export const nextHit = (hit: Hit) => NEXT[hit]

export const velocity = (hit: Hit) => (hit === 'X' ? 1 : hit === 'x' ? 0.7 : 0.35)
