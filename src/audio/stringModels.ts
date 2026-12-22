import type { PluckedString } from './pluck'

// Every number that shapes the banjo and the mandolin sits in a table with where it comes from. A value that has no
// source is marked as such and is a placeholder until one is found.
export interface Sourced {
  value: number
  source: string
}

export const UNSOURCED = 'tuned by ear and level, no source'

const GUIDE = 'Politzer, Pickers Guide to Acoustics of the Banjo, https://arxiv.org/abs/2104.02480'
const POT = 'Politzer, Banjo Rim Height and Sound in the Pot, https://arxiv.org/abs/1608.04620'
const RING =
  'Politzer, Inharmonic Partials and Banjo Ring, https://www.its.caltech.edu/~politzer/banjo-ring/inharmonic-partials-banjo-ring.pdf'
const WOODHOUSE =
  'Woodhouse, Politzer and Mansour, Acta Acustica 5, 15 (2021), https://doi.org/10.1051/aacus/2021009, abstract'
const PLUCKS =
  'measured from four-pluck-comparison.mp3, http://www.its.caltech.edu/~politzer/pickers-guide/four-pluck-comparison.mp3, banjo plucks at 17.20 s and 19.02 s'
const TUNING_BANJO =
  'open G tuning gDGBD, https://en.wikipedia.org/wiki/Five-string_banjo (secondary), octaves unverified'
const TUNING_MANDOLIN =
  'four double courses G3 D4 A4 E5, Cohen and Rossing in the Springer Handbook of Acoustics (abstract) and Wikipedia Mandolin'

const unsourced = (value: number): Sourced => ({ value, source: UNSOURCED })
const sourced = (value: number, source: string): Sourced => ({ value, source })
const pitch = (midi: number, source: string): Sourced => sourced(440 * 2 ** ((midi - 69) / 12), source)

export type Table = Record<string, Sourced>

export const BANJO: Table = {
  decay: sourced(1.8, `${PLUCKS}: time to fall by 60 dB 1.34 s and 1.76 s on 129 Hz and 257 Hz, against 0.6 s before`),
  decayKey: sourced(0, `${PLUCKS}: no fall with pitch between the two plucks`),
  brightness: sourced(
    0.97,
    `${GUIDE} section V and VI: all harmonics have comparable sustain, so the loop barely low-passes`,
  ),
  pick: unsourced(0.09),
  'head1.hz': sourced(175, `${POT}, 150 to 200 Hz, lowest pot resonance`),
  'head1.q': unsourced(3),
  'head1.gain': unsourced(1),
  'head2.hz': sourced(650, `${WOODHOUSE}: formant between 500 and 800 Hz`),
  'head2.q': unsourced(3),
  'head2.gain': unsourced(1.6),
  'head3.hz': sourced(900, `${POT}, around 900 Hz, pot resonance`),
  'head3.q': unsourced(4),
  'head3.gain': unsourced(1.2),
  'head4.hz': sourced(3500, `${GUIDE} section IV, extra formant at the bridge`),
  'head4.q': unsourced(6),
  'head4.gain': unsourced(1.5),
  'head5.hz': sourced(5000, `${GUIDE} section IV, extra formant at the bridge`),
  'head5.q': unsourced(6),
  'head5.gain': unsourced(1.3),
  'body1.hz': sourced(650, `${WOODHOUSE}: formant between 500 and 800 Hz`),
  'body1.decay': unsourced(0.04),
  'body1.gain': unsourced(0.15),
  'body1.glide': unsourced(0.05),
  'body2.hz': sourced(175, `${POT}, 150 to 200 Hz, lowest pot resonance`),
  'body2.decay': unsourced(0.06),
  'body2.gain': unsourced(0.2),
  'body2.glide': unsourced(0.05),
  'tick.hz': sourced(3500, `${GUIDE} section IV, extra formant at the bridge`),
  'tick.decay': unsourced(0.005),
  'tick.gain': unsourced(0.3),
  'open.g4': pitch(67, TUNING_BANJO),
  'open.d3': pitch(50, TUNING_BANJO),
  'open.g3': pitch(55, TUNING_BANJO),
  'open.b3': pitch(59, TUNING_BANJO),
  'open.d4': pitch(62, TUNING_BANJO),
  'open.decay': sourced(
    1.5,
    `${RING} section II: free decays with the Q of any string, so the T60 of the plucked string`,
  ),
  'open.coupling': unsourced(0.12),
  letRing: unsourced(0.9),
  voices: unsourced(6),
  wander: unsourced(0.15),
}

export const MANDOLIN: Table = {
  decay: unsourced(1.8),
  decayKey: unsourced(0.4),
  brightness: unsourced(0.9),
  pick: unsourced(0.14),
  'course.a': unsourced(-5),
  'course.b': unsourced(5),
  'head1.hz': unsourced(280),
  'head1.q': unsourced(8),
  'head1.gain': unsourced(0.6),
  'head2.hz': unsourced(1250),
  'head2.q': unsourced(10),
  'head2.gain': unsourced(0.8),
  'body1.hz': unsourced(280),
  'body1.decay': unsourced(0.04),
  'body1.gain': unsourced(0.15),
  'body2.hz': unsourced(560),
  'body2.decay': unsourced(0.02),
  'body2.gain': unsourced(0.2),
  'tick.hz': unsourced(3000),
  'tick.decay': unsourced(0.004),
  'tick.gain': unsourced(0.15),
  'open.g3': pitch(55, TUNING_MANDOLIN),
  'open.d4': pitch(62, TUNING_MANDOLIN),
  'open.a4': pitch(69, TUNING_MANDOLIN),
  'open.e5': pitch(76, TUNING_MANDOLIN),
  'open.decay': unsourced(2.2),
  'open.coupling': unsourced(0.1),
  letRing: unsourced(0.7),
  voices: unsourced(8),
  wander: unsourced(0.15),
}

const v = (table: Table, key: string) => table[key].value

export function banjoString(table: Table = BANJO): PluckedString {
  return {
    decay: v(table, 'decay'),
    decayKey: v(table, 'decayKey'),
    brightness: v(table, 'brightness'),
    pick: v(table, 'pick'),
    head: [1, 2, 3, 4, 5].map((i) => ({
      hz: v(table, `head${i}.hz`),
      q: v(table, `head${i}.q`),
      gain: v(table, `head${i}.gain`),
    })),
    bodies: [1, 2].map((i) => ({
      hz: v(table, `body${i}.hz`),
      decay: v(table, `body${i}.decay`),
      gain: v(table, `body${i}.gain`),
      glide: v(table, `body${i}.glide`),
    })),
    tick: { hz: v(table, 'tick.hz'), decay: v(table, 'tick.decay'), gain: v(table, 'tick.gain') },
    sympathetic: {
      hz: ['g4', 'd3', 'g3', 'b3', 'd4'].map((s) => v(table, `open.${s}`)),
      decay: v(table, 'open.decay'),
      coupling: v(table, 'open.coupling'),
    },
    letRing: v(table, 'letRing'),
    voices: v(table, 'voices'),
    wander: v(table, 'wander'),
    variants: 2,
  }
}

export function mandolinString(table: Table = MANDOLIN): PluckedString {
  return {
    decay: v(table, 'decay'),
    decayKey: v(table, 'decayKey'),
    brightness: v(table, 'brightness'),
    pick: v(table, 'pick'),
    courses: [v(table, 'course.a'), v(table, 'course.b')],
    bodies: [1, 2].map((i) => ({
      hz: v(table, `body${i}.hz`),
      decay: v(table, `body${i}.decay`),
      gain: v(table, `body${i}.gain`),
    })),
    head: [1, 2].map((i) => ({
      hz: v(table, `head${i}.hz`),
      q: v(table, `head${i}.q`),
      gain: v(table, `head${i}.gain`),
    })),
    tick: { hz: v(table, 'tick.hz'), decay: v(table, 'tick.decay'), gain: v(table, 'tick.gain') },
    sympathetic: {
      hz: ['g3', 'd4', 'a4', 'e5'].map((s) => v(table, `open.${s}`)),
      decay: v(table, 'open.decay'),
      coupling: v(table, 'open.coupling'),
    },
    letRing: v(table, 'letRing'),
    voices: v(table, 'voices'),
    wander: v(table, 'wander'),
    variants: 2,
  }
}

// The rows of the table of sources, for a report.
export const sourceRows = (name: string, table: Table) =>
  Object.entries(table).map(([key, s]) => ({ parameter: `${name}.${key}`, value: s.value, source: s.source }))
