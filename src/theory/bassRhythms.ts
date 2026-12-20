import type { BassStyle, Rhythm } from './bassTypes'
import { ALL_METERS, fitsMeter, type Meter, type MeterTagged } from './time'

const SIMPLE_METERS: readonly Meter[] = ['4/4', '3/4']
const EVERY_METER = ALL_METERS

export interface StyleRhythm extends MeterTagged {
  id: string
  name: string
}

// The own rhythms of a style. In a bar of three beats a walk has three quarters, a boogie three quarters or six
// eighths and a funk line its first three beats. Straight boogie eighths are the six eighths of a 6/8 bar.
export const STYLE_RHYTHMS: Partial<Record<BassStyle, StyleRhythm[]>> = {
  walking: [
    { id: 'quarters', name: 'Quarter notes', meters: EVERY_METER },
    { id: 'skips', name: 'Triplet skips', meters: SIMPLE_METERS },
    { id: 'halfTime', name: 'Half-time walk' },
  ],
  'two-feel': [
    { id: 'classic', name: 'Classic two-feel', meters: EVERY_METER },
    { id: 'dotted', name: 'Dotted push' },
    { id: 'skip', name: 'With triplet skip' },
  ],
  anticipation: [
    { id: 'push4', name: 'Push on the and of 4', meters: EVERY_METER },
    { id: 'tumbao', name: 'Tumbao' },
    { id: 'double', name: 'Double push' },
  ],
  boogie: [
    { id: 'straight', name: 'Straight eighths', meters: EVERY_METER },
    { id: 'shuffle', name: 'Shuffle eighths', meters: SIMPLE_METERS },
    { id: 'quarters', name: 'Quarter-note boogie', meters: SIMPLE_METERS },
  ],
  funk: [
    { id: 'mixed', name: 'Mixed (varies per bar)', meters: EVERY_METER },
    { id: 'classic', name: 'Classic 16ths', meters: EVERY_METER },
    { id: 'choppy', name: 'Choppy', meters: EVERY_METER },
    { id: 'syncopated', name: 'Syncopated', meters: EVERY_METER },
    { id: 'octaves', name: 'Slap octaves', meters: EVERY_METER },
    { id: 'sparse', name: 'Sparse', meters: EVERY_METER },
  ],
}

export const styleRhythmsFor = (style: BassStyle, meter?: Meter): StyleRhythm[] =>
  (STYLE_RHYTHMS[style] ?? []).filter((r) => fitsMeter(r, meter))

export const defaultStyleRhythm = (style: BassStyle, meter?: Meter) => styleRhythmsFor(style, meter)[0]?.id

const T = 1 / 3
const each = (pattern: [number, number][]) =>
  [0, 1, 2, 3].flatMap((b) => pattern.map(([start, dur]) => [b + start, dur] as [number, number]))
const rhythm = (name: string, genre: string, onsets: [number, number][], meters?: readonly Meter[]): Rhythm => ({
  name,
  genre,
  onsets,
  meters,
})

const BAR_RHYTHMS: Record<string, Rhythm> = {
  whole: rhythm('Whole notes', 'Basics', [[0, 4]], ALL_METERS),
  halves: rhythm('Half notes', 'Basics', [
    [0, 2],
    [2, 2],
  ]),
  quarters: rhythm('Quarter notes', 'Basics', each([[0, 1]])),
  eighths: rhythm(
    'Driving eighths',
    'Basics',
    each([
      [0, 0.5],
      [0.5, 0.5],
    ]),
  ),
  sixteenths: rhythm(
    'Straight 16ths',
    'Basics',
    each([
      [0, 0.25],
      [0.25, 0.25],
      [0.5, 0.25],
      [0.75, 0.25],
    ]),
  ),
  ballad: rhythm('Ballad', 'Pop', [
    [0, 3],
    [3, 1],
  ]),
  rock: rhythm('Rock push', 'Rock', [
    [0, 1.5],
    [1.5, 0.5],
    [2, 1],
    [3, 0.5],
    [3.5, 0.5],
  ]),
  pump: rhythm('Pumping eighths', 'Rock', [
    [0, 0.5],
    [0.5, 0.5],
    [1, 0.5],
    [2, 0.5],
    [2.5, 0.5],
    [3, 0.5],
  ]),
  anticipation: rhythm('Anticipation', 'Rock', [
    [0, 2],
    [2, 1.5],
    [3.5, 0.5],
  ]),
  gallop: rhythm(
    'Gallop',
    'Metal',
    each([
      [0, 0.5],
      [0.5, 0.25],
      [0.75, 0.25],
    ]),
  ),
  reverseGallop: rhythm(
    'Reverse gallop',
    'Metal',
    each([
      [0, 0.25],
      [0.25, 0.25],
      [0.5, 0.5],
    ]),
  ),
  pop: rhythm('Syncopated pop', 'Pop', [
    [0, 0.75],
    [0.75, 0.75],
    [1.5, 1],
    [2.5, 0.5],
    [3, 1],
  ]),
  charleston: rhythm('Charleston', 'Pop', [
    [0, 1.5],
    [1.5, 2.5],
  ]),
  motown: rhythm('Motown', 'Soul / funk', [
    [0, 0.75],
    [0.75, 0.25],
    [1.5, 0.5],
    [2, 0.75],
    [2.75, 0.25],
    [3.5, 0.5],
  ]),
  funk: rhythm('Funk 16ths', 'Soul / funk', [
    [0, 0.5],
    [0.75, 0.25],
    [1.5, 0.25],
    [1.75, 0.25],
    [2, 0.5],
    [2.75, 0.25],
    [3.25, 0.25],
    [3.5, 0.5],
  ]),
  slap: rhythm('Slap funk', 'Soul / funk', [
    [0, 0.25],
    [0.5, 0.25],
    [0.75, 0.25],
    [1.5, 0.5],
    [2.25, 0.25],
    [2.5, 0.25],
    [3, 0.5],
    [3.75, 0.25],
  ]),
  neoSoul: rhythm('Laid-back neo-soul', 'Soul / funk', [
    [0, 1.25],
    [1.75, 0.75],
    [2.75, 1.25],
  ]),
  disco: rhythm(
    'Disco offbeat',
    'Dance',
    each([
      [0, 0.25],
      [0.5, 0.5],
    ]),
  ),
  house: rhythm('House offbeats', 'Dance', each([[0.5, 0.5]])),
  boomBap: rhythm('Boom bap', 'Hip-hop', [
    [0, 0.75],
    [0.75, 0.75],
    [2.5, 0.5],
    [3, 0.5],
  ]),
  trap: rhythm('Trap slide', 'Hip-hop', [
    [0, 1.5],
    [1.75, 0.25],
    [2.5, 1.5],
  ]),
  shuffle: rhythm(
    'Shuffle',
    'Blues / jazz',
    each([
      [0, 2 * T],
      [2 * T, T],
    ]),
  ),
  swing: rhythm('Two-feel swing', 'Blues / jazz', [
    [0, 1 + 2 * T],
    [1 + 2 * T, T],
    [2, 1 + 2 * T],
    [3 + 2 * T, T],
  ]),
  triplets: rhythm(
    'Quarter triplets',
    'Blues / jazz',
    [0, 1, 2, 3, 4, 5].map((k) => [k * 2 * T, 2 * T]),
  ),
  country: rhythm('Country two-step', 'Country / folk', [
    [0, 1],
    [2, 1],
  ]),
  train: rhythm(
    'Train beat',
    'Country / folk',
    each([
      [0, 0.5],
      [0.5, 0.25],
      [0.75, 0.25],
    ])
      .slice(0, 6)
      .concat([
        [2, 1],
        [3, 1],
      ]),
  ),
  bossa: rhythm('Bossa nova', 'Latin', [
    [0, 1.5],
    [1.5, 0.5],
    [2, 1.5],
    [3.5, 0.5],
  ]),
  tresillo: rhythm('Tresillo 3-3-2', 'Latin', [
    [0, 1.5],
    [1.5, 1.5],
    [3, 1],
  ]),
  habanera: rhythm('Habanera', 'Latin', [
    [0, 1.5],
    [1.5, 0.5],
    [2, 1],
    [3, 1],
  ]),
  tumbao: rhythm('Tumbao', 'Latin', [
    [1.5, 1.5],
    [3, 1],
  ]),
  samba: rhythm(
    'Samba',
    'Latin',
    each([
      [0, 0.75],
      [0.75, 0.25],
    ]),
  ),
  reggae: rhythm('Reggae one-drop', 'Reggae / afro', [
    [0.5, 0.5],
    [1, 1],
    [2.5, 0.5],
    [3, 0.5],
    [3.5, 0.5],
  ]),
  afrobeat: rhythm('Afrobeat', 'Reggae / afro', [
    [0, 0.5],
    [0.75, 0.5],
    [1.5, 0.5],
    [2.5, 0.25],
    [2.75, 0.75],
    [3.5, 0.5],
  ]),
}

const WALTZ_GENRE = 'Waltz'
const COMPOUND_GENRE = 'Compound'

const WALTZ_RHYTHMS: Record<string, Rhythm> = {
  waltzBass: rhythm('Waltz root, held', WALTZ_GENRE, [[0, 3]], ['3/4']),
  waltzBass13: rhythm(
    'Waltz on 1 and 3',
    WALTZ_GENRE,
    [
      [0, 2],
      [2, 1],
    ],
    ['3/4'],
  ),
  waltzQuarters: rhythm(
    'Waltz quarters',
    WALTZ_GENRE,
    [
      [0, 1],
      [1, 1],
      [2, 1],
    ],
    ['3/4'],
  ),
}

const COMPOUND_RHYTHMS: Record<string, Rhythm> = {
  bass68: rhythm(
    '6/8 dotted quarters',
    COMPOUND_GENRE,
    [
      [0, 1.5],
      [1.5, 1.5],
    ],
    ['6/8'],
  ),
  bass68Rock: rhythm(
    '6/8 rock ballad',
    COMPOUND_GENRE,
    [
      [0, 1],
      [1, 0.5],
      [1.5, 1],
      [2.5, 0.5],
    ],
    ['6/8'],
  ),
}

const PHRASE_GENRE = 'Phrases'

// A phrase gives each chord of the progression a bar rhythm of its own, in turn: chord i plays step i % length.
const phrase = (name: string, ids: string[]): Rhythm => {
  const steps = ids.map((id) => BAR_RHYTHMS[id])
  const meters = ALL_METERS.filter((m) => steps.every((r) => fitsMeter(r, m)))
  return { name, genre: PHRASE_GENRE, onsets: steps[0].onsets, steps, meters }
}

export const RHYTHMS: Record<string, Rhythm> = {
  ...BAR_RHYTHMS,
  ...WALTZ_RHYTHMS,
  ...COMPOUND_RHYTHMS,
  phraseSteadyPush: phrase('Phrase: steady then push', ['quarters', 'rock']),
  phraseCallResponse: phrase('Phrase: call and response', ['pump', 'halves']),
  phraseBuild: phrase('Phrase: 4-bar build', ['whole', 'halves', 'quarters', 'eighths']),
  phrasePickup: phrase('Phrase: steady, syncopated, sparse, pickup', ['quarters', 'pop', 'ballad', 'anticipation']),
}

// The bar rhythm of a chord: the rhythm itself, or the step of its phrase that falls on the chord.
export const rhythmFor = (rhythm: Rhythm, chordIndex: number): Rhythm =>
  rhythm.steps ? rhythm.steps[chordIndex % rhythm.steps.length] : rhythm
