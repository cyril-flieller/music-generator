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
}

export function arpeggioOrder(count: number, steps: number, mode: 'up' | 'upDown' = 'up'): number[] {
  if (count <= 1) return Array.from({ length: steps }, () => 0)
  const cycle =
    mode === 'up'
      ? Array.from({ length: count }, (_, k) => k)
      : [...Array.from({ length: count }, (_, k) => k), ...Array.from({ length: count - 2 }, (_, k) => count - 2 - k)]
  return Array.from({ length: steps }, (_, k) => cycle[k % cycle.length])
}
