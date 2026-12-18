export type CompKind = 'block' | 'down' | 'up' | 'arp'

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
  arpeggio?: 'up' | 'upDown'
}

const T = 1 / 3
const hit = (beat: number, beats: number, velocity = 1, kind: CompKind = 'block'): CompHit => ({
  beat,
  beats,
  velocity,
  kind,
})
const rhythm = (name: string, genre: string, hits: CompHit[], arpeggio?: 'up' | 'upDown'): ChordRhythm => ({
  name,
  genre,
  hits,
  arpeggio,
})
const eighths = (velocity: (k: number) => number, kind: CompKind = 'block', beats = 0.45) =>
  Array.from({ length: 8 }, (_, k) => hit(k / 2, beats, velocity(k), kind))

export const CHORD_RHYTHMS: Record<string, ChordRhythm> = {
  sustain: rhythm('Sustained', 'Basics', [hit(0, 4)]),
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
}

export function arpeggioOrder(count: number, steps: number, mode: 'up' | 'upDown' = 'up'): number[] {
  if (count <= 1) return Array.from({ length: steps }, () => 0)
  const cycle =
    mode === 'up'
      ? Array.from({ length: count }, (_, k) => k)
      : [...Array.from({ length: count }, (_, k) => k), ...Array.from({ length: count - 2 }, (_, k) => count - 2 - k)]
  return Array.from({ length: steps }, (_, k) => cycle[k % cycle.length])
}

export interface ChangePattern {
  name: string
  lengths: number[]
  push?: number
}

export const CHANGE_PATTERNS: Record<string, ChangePattern> = {
  bar: { name: '1 chord per bar', lengths: [4] },
  half: { name: '2 chords per bar', lengths: [2] },
  double: { name: '1 chord every 2 bars', lengths: [8] },
  push: { name: 'Pushed changes', lengths: [4], push: 0.5 },
  longShort: { name: 'Long-short (6+2)', lengths: [6, 2] },
  tresillo: { name: 'Tresillo (3+3+2)', lengths: [3, 3, 2] },
}

export interface ChordSpan {
  start: number
  length: number
}

export function chordSpans(count: number, pattern: ChangePattern): ChordSpan[] {
  const spans: ChordSpan[] = []
  let at = 0
  for (let i = 0; i < count; i++) {
    const length = pattern.lengths[i % pattern.lengths.length]
    const push = i > 0 && pattern.push ? pattern.push : 0
    spans.push({ start: at - push, length: length + push })
    at += length
  }
  return spans
}

export const totalBeats = (count: number, pattern: ChangePattern) =>
  Array.from({ length: count }, (_, i) => pattern.lengths[i % pattern.lengths.length]).reduce((a, b) => a + b, 0)

export function fitToLength<T extends { beat: number; beats: number }>(events: T[], length: number, cycle = 4): T[] {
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
