import { ALL_METERS, EPS, barBeats, isMeterFree, type Meter, type MeterTagged } from './time'

// A down or up stroke rolls the chord, from the lowest note up or from the highest down.
export type Stroke = 'down' | 'up'

export type CompKind = 'block' | Stroke | 'arp' | 'low'

export interface CompHit {
  beat: number
  beats: number
  velocity: number
  kind: CompKind
}

export interface ChordRhythm {
  name: string
  genre: string
  hits: CompHit[]
  arpeggio?: ArpMode
  // The length in beats after which the hits repeat. A meter-free rhythm repeats every bar, any other one every 4 beats.
  cycle?: number
  // The meters it is written for, 4/4 alone when absent.
  meters?: readonly Meter[]
}

export type ArpMode = 'up' | 'upDown' | 'down' | 'alberti' | 'broken' | 'travis'

const T = 1 / 3
const hit = (beat: number, beats: number, velocity = 1, kind: CompKind = 'block'): CompHit => ({
  beat,
  beats,
  velocity,
  kind,
})
const rhythm = (
  name: string,
  genre: string,
  hits: CompHit[],
  arpeggio?: ArpMode,
  cycle?: number,
  meters?: readonly Meter[],
): ChordRhythm => ({
  name,
  genre,
  hits,
  arpeggio,
  cycle,
  meters,
})
const eighths = (velocity: (k: number) => number, kind: CompKind = 'block', beats = 0.45) =>
  Array.from({ length: 8 }, (_, k) => hit(k / 2, beats, velocity(k), kind))

export const CHORD_RHYTHMS: Record<string, ChordRhythm> = {
  sustain: rhythm('Sustained', 'Basics', [hit(0, 4)], undefined, undefined, ALL_METERS),
  halves: rhythm('Half notes', 'Basics', [hit(0, 2), hit(2, 2, 0.85)]),
  quarters: rhythm(
    'Quarter stabs',
    'Basics',
    [0, 1, 2, 3].map((b) => hit(b, 0.5, b % 2 ? 0.75 : 1)),
  ),
  eighths: rhythm(
    'Pop eighths',
    'Pop',
    eighths((k) => (k % 2 ? 0.6 : 0.9)),
  ),
  charleston: rhythm('Charleston', 'Pop', [hit(0, 1.5), hit(1.5, 2.5, 0.85)]),
  anticipation: rhythm('Pushed', 'Pop', [hit(0, 2), hit(2, 1.5, 0.8), hit(3.5, 0.5, 0.9)]),
  strum: rhythm('Strum D-DU-UDU', 'Guitar', [
    hit(0, 1, 1, 'down'),
    hit(1, 0.5, 0.85, 'down'),
    hit(1.5, 1, 0.7, 'up'),
    hit(2.5, 0.5, 0.7, 'up'),
    hit(3, 0.5, 0.9, 'down'),
    hit(3.5, 0.5, 0.7, 'up'),
  ]),
  folkStrum: rhythm('Folk strum', 'Guitar', [
    hit(0, 1, 1, 'down'),
    hit(1, 1, 0.8, 'down'),
    hit(2, 0.5, 0.9, 'down'),
    hit(2.5, 0.5, 0.7, 'up'),
    hit(3, 1, 0.85, 'down'),
  ]),
  arpUp: rhythm(
    'Arpeggio up',
    'Arpeggio',
    eighths(() => 0.8, 'arp', 0.5),
    'up',
  ),
  arpUpDown: rhythm(
    'Arpeggio up and down',
    'Arpeggio',
    eighths(() => 0.8, 'arp', 0.5),
    'upDown',
  ),
  arpBallad: rhythm(
    'Ballad arpeggio',
    'Arpeggio',
    [0, 1, 2, 3].flatMap((b) => [hit(b, T, 0.85, 'arp'), hit(b + T, T, 0.7, 'arp'), hit(b + 2 * T, T, 0.7, 'arp')]),
    'upDown',
  ),
  arpDown: rhythm(
    'Arpeggio down',
    'Arpeggio',
    eighths(() => 0.8, 'arp', 0.5),
    'down',
  ),
  arpQuarters: rhythm(
    'Slow arpeggio (quarters)',
    'Arpeggio',
    [0, 1, 2, 3].map((b) => hit(b, Math.min(1.5, 4 - b), b === 0 ? 0.9 : 0.75, 'arp')),
    'up',
  ),
  arpSixteenths: rhythm(
    'Sixteenth arpeggio',
    'Arpeggio',
    Array.from({ length: 16 }, (_, k) => hit(k / 4, 0.25, k % 4 === 0 ? 0.85 : 0.6, 'arp')),
    'upDown',
  ),
  arpTriplets: rhythm(
    'Triplet arpeggio up',
    'Arpeggio',
    Array.from({ length: 12 }, (_, k) => hit(k * T, T, k % 3 === 0 ? 0.85 : 0.65, 'arp')),
    'up',
  ),
  alberti: rhythm(
    'Alberti bass',
    'Arpeggio',
    eighths((k) => (k % 2 ? 0.6 : 0.8), 'arp', 0.5),
    'alberti',
  ),
  brokenThirds: rhythm(
    'Broken chord',
    'Arpeggio',
    eighths(() => 0.75, 'arp', 0.5),
    'broken',
  ),
  travis: rhythm(
    'Travis picking',
    'Arpeggio',
    eighths((k) => (k % 2 ? 0.6 : 0.9), 'arp', 0.5),
    'travis',
  ),
  harpRoll: rhythm(
    'Harp roll',
    'Arpeggio',
    [0, 0.25, 0.5, 0.75, 1, 1.25].map((b, k) => hit(b, 4 - b, 0.9 - k * 0.06, 'arp')),
    'up',
  ),
  clave32: rhythm(
    'Son clave 3-2',
    'Reggae / latin',
    [0, 1.5, 3, 5, 6].map((b) => hit(b, 0.4, 0.9)),
    undefined,
    8,
  ),
  clave23: rhythm(
    'Son clave 2-3',
    'Reggae / latin',
    [1, 2, 4, 5.5, 7].map((b) => hit(b, 0.4, 0.9)),
    undefined,
    8,
  ),
  montuno: rhythm(
    'Salsa montuno',
    'Reggae / latin',
    [0, 1, 1.5, 2.5, 3.5, 4, 4.5, 5.5, 6, 7].map((b, k) => hit(b, 0.4, k % 3 === 0 ? 0.95 : 0.75)),
    undefined,
    8,
  ),
  habanera: rhythm('Habanera', 'Reggae / latin', [
    hit(0, 0.7, 1),
    hit(1.5, 0.4, 0.75),
    hit(2, 0.9, 0.9),
    hit(3, 0.9, 0.85),
  ]),
  gallop: rhythm(
    'Gallop',
    'Rock',
    [0, 1, 2, 3].flatMap((b) => [
      hit(b, 0.45, 1, 'down'),
      hit(b + 0.5, 0.2, 0.7, 'down'),
      hit(b + 0.75, 0.2, 0.75, 'down'),
    ]),
  ),
  houseStabs: rhythm(
    'House stabs',
    'Electronic',
    [0.5, 1.5, 2.5, 3.5].map((b) => hit(b, 0.3, 0.9)),
  ),
  neoSoul: rhythm('Neo-soul lazy', 'Soul / funk', [hit(0, 1.4, 0.8), hit(1.75, 1, 0.65), hit(3.5, 0.5, 0.85)]),
  shuffle: rhythm(
    'Shuffle comp',
    'Jazz',
    [0, 1, 2, 3].flatMap((b) => [hit(b, 0.55, b % 2 ? 0.95 : 0.7), hit(b + 2 * T, T, 0.5)]),
  ),
  boomChick: rhythm('Country boom-chick', 'Country', [
    hit(0, 0.8, 1, 'low'),
    hit(1, 0.5, 0.75, 'down'),
    hit(2, 0.8, 0.95, 'low'),
    hit(3, 0.5, 0.75, 'down'),
  ]),
  lowChords: rhythm('Bass note and chords', 'Basics', [hit(0, 4, 0.9, 'low'), hit(1, 2, 0.6), hit(3, 1, 0.55)]),
  ballad68: rhythm(
    '6/8 ballad',
    'Pop',
    Array.from({ length: 12 }, (_, k) => hit(k * T, T, k % 6 === 0 ? 0.95 : k % 3 === 0 ? 0.75 : 0.5)),
  ),
  singleHit: rhythm('Single hit', 'Stops & hits', [hit(0, 0.5, 1)], undefined, undefined, ALL_METERS),
  sixteenths: rhythm(
    'Sixteenth stabs',
    'Stops & hits',
    Array.from({ length: 16 }, (_, k) => hit(k / 4, 0.2, k % 4 === 0 ? 1 : 0.6)),
  ),
  reggae: rhythm(
    'Reggae skank',
    'Reggae / latin',
    [0.5, 1.5, 2.5, 3.5].map((b) => hit(b, 0.25, 0.9)),
  ),
  bossa: rhythm('Bossa comp', 'Reggae / latin', [hit(0, 1, 0.9), hit(1.5, 1, 0.8), hit(3, 1, 0.8)]),
  funk: rhythm('Funk stabs', 'Soul / funk', [
    hit(0, 0.25),
    hit(0.75, 0.25, 0.7),
    hit(1.5, 0.25, 0.8),
    hit(2.25, 0.25, 0.7),
    hit(3, 0.25, 0.9),
    hit(3.5, 0.25, 0.7),
  ]),
  gospel: rhythm(
    'Gospel shuffle',
    'Soul / funk',
    [0, 1, 2, 3].flatMap((b) => [hit(b, 2 * T, 0.9), hit(b + 2 * T, T, 0.55)]),
  ),
  jazzFour: rhythm(
    'Jazz four-to-the-bar',
    'Jazz',
    [0, 1, 2, 3].map((b) => hit(b, 0.4, 0.6)),
  ),
  jazzComp: rhythm('Jazz Charleston comp', 'Jazz', [hit(0, 0.6, 0.8), hit(1.5, 0.5, 0.7)]),
  stopTime: rhythm('Stop-time hits', 'Stops & hits', [hit(0, 0.4, 1), hit(2.5, 0.3, 0.9)]),
  bandHits: rhythm('Band hits', 'Stops & hits', [hit(0, 0.3, 1), hit(1.5, 0.3, 0.9), hit(3, 0.3, 1)]),
  anticipatedStab: rhythm('Downbeat and push', 'Stops & hits', [hit(0, 1, 1), hit(3.5, 0.5, 0.9)]),
  backbeatAccents: rhythm(
    'Accents on 2 and 4',
    'Stops & hits',
    eighths((k) => (k === 2 || k === 6 ? 1 : 0.45)),
  ),
  syncopated: rhythm('Syncopated stabs', 'Stops & hits', [
    hit(0, 0.75, 1),
    hit(0.75, 0.5, 0.75),
    hit(1.5, 1, 0.9),
    hit(3, 0.5, 0.75),
    hit(3.5, 0.5, 0.9),
  ]),
  rockEighths: rhythm(
    'Driving down strokes',
    'Rock',
    eighths((k) => (k % 2 ? 0.7 : 0.95), 'down', 0.35),
  ),
  rockPush: rhythm('Rock push', 'Rock', [
    hit(0, 1.5, 1, 'down'),
    hit(1.5, 0.5, 0.8, 'up'),
    hit(2, 1, 0.9, 'down'),
    hit(3, 0.5, 0.8, 'down'),
    hit(3.5, 0.5, 0.85, 'up'),
  ]),
  funkChop: rhythm('Funk chops', 'Soul / funk', [
    hit(0, 0.2, 1, 'down'),
    hit(0.5, 0.2, 0.6, 'up'),
    hit(0.75, 0.2, 0.8, 'down'),
    hit(1.5, 0.2, 0.9, 'down'),
    hit(2.25, 0.2, 0.6, 'up'),
    hit(2.5, 0.2, 0.9, 'down'),
    hit(3.25, 0.2, 0.7, 'up'),
  ]),
  ska: rhythm(
    'Ska upstrokes',
    'Reggae / latin',
    [0.5, 1.5, 2.5, 3.5].map((b) => hit(b, 0.2, 0.9, 'up')),
  ),
  tresilloComp: rhythm('Tresillo comp', 'Reggae / latin', [hit(0, 1.5, 1), hit(1.5, 1.5, 0.85), hit(3, 1, 0.9)]),
  balladPulse: rhythm(
    'Ballad pulse',
    'Pop',
    [0, 1, 2, 3].map((b) => hit(b, 1, b === 0 ? 0.9 : 0.5)),
  ),
  waltz34: rhythm(
    'Waltz',
    'Waltz',
    [hit(0, 0.8, 1, 'low'), hit(1, 0.5, 0.75, 'down'), hit(2, 0.5, 0.75, 'down')],
    undefined,
    3,
    ['3/4'],
  ),
  arpWaltz: rhythm(
    'Waltz arpeggio',
    'Waltz',
    Array.from({ length: 6 }, (_, k) => hit(k / 2, 0.5, k === 0 ? 0.9 : k % 2 ? 0.65 : 0.8, 'arp')),
    'upDown',
    3,
    ['3/4'],
  ),
  arp68: rhythm(
    '6/8 arpeggio',
    'Compound',
    Array.from({ length: 6 }, (_, k) => hit(k / 2, 0.5, k === 0 ? 0.9 : k === 3 ? 0.8 : 0.65, 'arp')),
    'upDown',
    3,
    ['6/8'],
  ),
  pulse68: rhythm('6/8 pulse', 'Compound', [hit(0, 1.4, 0.95), hit(1.5, 1.4, 0.75)], undefined, 3, ['6/8']),
  strum68: rhythm(
    '6/8 strum',
    'Compound',
    [
      hit(0, 0.5, 1, 'down'),
      hit(0.5, 0.5, 0.6, 'down'),
      hit(1, 0.5, 0.55, 'up'),
      hit(1.5, 0.5, 0.9, 'down'),
      hit(2, 0.5, 0.6, 'down'),
      hit(2.5, 0.5, 0.55, 'up'),
    ],
    undefined,
    3,
    ['6/8'],
  ),
  heldTwo34: rhythm('Chord on 2, held', 'Waltz', [hit(1, 2, 0.6)], undefined, 3, ['3/4']),
  waltzPulse: rhythm(
    'Waltz pulse',
    'Waltz',
    [0, 1, 2].map((b) => hit(b, 1, b === 0 ? 0.95 : 0.6)),
    undefined,
    3,
    ['3/4'],
  ),
}

function arpCycle(count: number, mode: ArpMode): number[] {
  const up = Array.from({ length: count }, (_, k) => k)
  const top = count - 1
  switch (mode) {
    case 'up':
      return up
    case 'down':
      return [...up].reverse()
    case 'upDown':
      return [...up, ...Array.from({ length: count - 2 }, (_, k) => count - 2 - k)]
    case 'alberti':
      return count < 3 ? [0, 1] : [0, top, Math.floor(top / 2), top]
    case 'broken':
      return count < 3 ? up : Array.from({ length: count - 2 }, (_, k) => [k, k + 2]).flat()
    case 'travis':
      return count < 3 ? [0, 1] : [0, top, Math.min(1, top - 1), top - 1]
  }
}

export function arpeggioOrder(count: number, steps: number, mode: ArpMode = 'up'): number[] {
  if (count <= 1) return Array.from({ length: steps }, () => 0)
  const cycle = arpCycle(count, mode)
  return Array.from({ length: steps }, (_, k) => cycle[k % cycle.length])
}

// The notes each hit sounds: one sorted note per arpeggio hit, the lowest note for a low hit, the whole voicing otherwise.
export function compNotes(hits: CompHit[], notes: number[], mode?: ArpMode): number[][] {
  const sorted = [...notes].sort((a, b) => a - b)
  const order = arpeggioOrder(sorted.length, hits.length, mode)
  return hits.map((h, k) => (h.kind === 'arp' ? [sorted[order[k]]] : h.kind === 'low' ? [sorted[0]] : notes))
}

export interface ChangePattern extends MeterTagged {
  name: string
  // Chord lengths in bars, so a pattern keeps its shape in any meter.
  bars: number[]
  push?: number
}

export const CHANGE_PATTERNS: Record<string, ChangePattern> = {
  bar: { name: '1 chord per bar', bars: [1], meters: ALL_METERS },
  half: { name: '2 chords per bar', bars: [0.5], meters: ['4/4', '6/8'] },
  beat: { name: '1 chord per beat', bars: [1 / 4] },
  double: { name: '1 chord every 2 bars', bars: [2], meters: ALL_METERS },
  push: { name: 'Pushed changes', bars: [1], push: 0.5, meters: ALL_METERS },
  longShort: { name: 'Long-short (6+2)', bars: [1.5, 0.5] },
  tresillo: { name: 'Tresillo (3+3+2)', bars: [0.75, 0.75, 0.5] },
}

export interface ChordSpan {
  start: number
  length: number
}

// Chord lengths for a change pattern. The last chord is stretched to the next bar line so the
// progression always loops on whole bars and stays in step with the drums.
export function chordLengths(count: number, pattern: ChangePattern, bar = barBeats()): number[] {
  const lengths = Array.from({ length: count }, (_, i) => pattern.bars[i % pattern.bars.length] * bar)
  const total = lengths.reduce((a, b) => a + b, 0)
  if (count > 0) lengths[count - 1] += Math.ceil(total / bar - EPS) * bar - total
  return lengths
}

export function chordSpans(count: number, pattern: ChangePattern, bar = barBeats()): ChordSpan[] {
  const spans: ChordSpan[] = []
  const lengths = chordLengths(count, pattern, bar)
  let at = 0
  for (let i = 0; i < count; i++) {
    const length = lengths[i]
    const push = i > 0 && pattern.push ? pattern.push : 0
    spans.push({ start: at - push, length: length + push })
    at += length
  }
  return spans
}

// Hits of a comping rhythm for a chord placed at `offset` beats in the progression. The rhythm runs
// through the bar instead of restarting on each chord. A chord that lands while the previous hit
// is still ringing gets struck on its first beat.
export const cycleOf = (comp: ChordRhythm, bar = barBeats()): number =>
  comp.cycle ?? (isMeterFree(comp) ? bar : barBeats())

export function compHits(comp: ChordRhythm, offset: number, length: number, bar = barBeats()): CompHit[] {
  const cycle = cycleOf(comp, bar)
  const out: CompHit[] = []
  for (let c = Math.floor((offset + EPS) / cycle) * cycle; c < offset + length - EPS; c += cycle) {
    for (const h of comp.hits) {
      const beat = c + h.beat - offset
      if (beat < -EPS || beat >= length - EPS) continue
      const held = h.beats > cycle - h.beat + EPS ? cycle - h.beat : h.beats
      out.push({ ...h, beat: Math.max(0, beat), beats: Math.min(held, length - beat) })
    }
  }
  out.sort((a, b) => a.beat - b.beat)
  if (out.length === 0 || out[0].beat > EPS) {
    const inCycle = ((offset % cycle) + cycle) % cycle
    const before = [...comp.hits].reverse().find((h) => h.beat <= inCycle + EPS)
    const ringing = before && before.beat + before.beats > inCycle + EPS
    if (before && ringing) out.unshift({ ...before, beat: 0, beats: Math.min(before.beats, out[0]?.beat ?? length) })
  }
  return out
}

export function fitToLength<T extends { beat: number; beats: number }>(
  events: T[],
  length: number,
  cycle = barBeats(),
): T[] {
  const out: T[] = []
  for (let offset = 0; offset < length; offset += cycle) {
    for (const e of events) {
      const beat = offset + e.beat
      if (beat >= length) continue
      const left = length - beat
      const next = { ...e, beat, beats: Math.min(e.beats, left) }
      if ('hold' in e && typeof e.hold === 'number') Object.assign(next, { hold: Math.min(e.hold, left) })
      out.push(next)
    }
  }
  return out
}

export interface RhythmPhrase {
  name: string
  rhythm: (i: number, count: number, base: string) => string
}

export const RHYTHM_PHRASES: Record<string, RhythmPhrase> = {
  same: { name: 'Same rhythm on every chord', rhythm: (_, __, base) => base },
  buildUp: {
    name: 'Build-up',
    rhythm: (i, count) => ['sustain', 'halves', 'quarters', 'eighths'][Math.min(3, Math.floor((i * 4) / count))],
  },
  breakLast: { name: 'Break on the last', rhythm: (i, count, base) => (i === count - 1 ? 'singleHit' : base) },
  callResponse: { name: 'Call and response', rhythm: (i, _, base) => (i % 2 === 0 ? base : 'stopTime') },
  fill: { name: 'Turnaround fill', rhythm: (i, count, base) => (i === count - 1 ? 'sixteenths' : base) },
  breakdown: { name: 'Breakdown', rhythm: (i, count) => (i < count / 2 ? 'sustain' : 'rockEighths') },
}
