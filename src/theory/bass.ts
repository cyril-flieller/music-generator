import type { Chord, Role } from './chords'
import { mod, type SpelledNote } from './notes'
import { BASS_TUNING } from './neck'
import { RHYTHMS, STYLE_RHYTHMS, rhythmFor } from './bassRhythms'
import { endingFill } from './bassFills'
import { chordPitches, note, scalePitches, scaleStep } from './bassCore'
import type { BarContext, BassRange, Draft, Pitch } from './bassCore'
import type { BassNote, BassOptions, BassRole, BassStyle, Rhythm } from './bassTypes'
import { pick, seededRng, type Rng } from './random'
import { EPS, barBeats } from './time'

export { BASS_STYLES } from './bassTypes'
export type { BassNote, BassOptions, BassRole, BassStyle, Rhythm } from './bassTypes'
export { RHYTHMS, STYLE_RHYTHMS, defaultStyleRhythm, rhythmFor, styleRhythmsFor } from './bassRhythms'

const OWN_RHYTHM = Object.keys(STYLE_RHYTHMS) as BassStyle[]
export const hasOwnRhythm = (style: BassStyle) => OWN_RHYTHM.includes(style)

export const BASS_TUNINGS: Record<string, { name: string; notes: number[] }> = {
  standard: { name: 'Standard (EADG)', notes: BASS_TUNING },
  dropD: { name: 'Drop D (DADG)', notes: [26, 33, 38, 43] },
  halfDown: { name: 'Half step down (E♭)', notes: [27, 32, 37, 42] },
  dStandard: { name: 'D standard (DGCF)', notes: [26, 31, 36, 41] },
  fiveString: { name: '5-string (BEADG)', notes: [23, 28, 33, 38, 43] },
  tenor: { name: '5-string tenor (EADGC)', notes: [28, 33, 38, 43, 48] },
}

const MAX_FRET = 15
// The notes every tuning can play, so changing the tuning never changes the line: from the lowest open string any of
// them has to the highest fretted note of the one that tops out first.
const REGISTER_LOW = Math.max(...Object.values(BASS_TUNINGS).map((t) => t.notes[0]))
const REGISTER_HIGH = Math.min(...Object.values(BASS_TUNINGS).map((t) => t.notes[t.notes.length - 1] + MAX_FRET))
// Roots live in a band with an octave above the top of it and a 5th below the lower half of it, so a bar can climb or fall.
const ROOT_FLOOR = REGISTER_LOW + 3
const ROOT_CEILING = REGISTER_HIGH - 12
const FIRST_ROOT_NEAR = Math.round((ROOT_FLOOR + ROOT_CEILING) / 2)

function makeRange(tuning: number[]): BassRange {
  const playableLow = tuning[0]
  return {
    tuning,
    low: Math.max(REGISTER_LOW, playableLow),
    high: Math.min(REGISTER_HIGH, tuning[tuning.length - 1] + MAX_FRET),
    playableLow,
    rootFloor: ROOT_FLOOR,
    rootCeiling: ROOT_CEILING,
  }
}

function nearestWithPc(pc: number, target: number, lo: number, hi: number) {
  let best = -1
  for (let m = lo; m <= hi; m++) {
    if (mod(m, 12) === pc && (best < 0 || Math.abs(m - target) < Math.abs(best - target))) best = m
  }
  return best
}

function roots(chords: Chord[], range: BassRange): number[] {
  const out: number[] = []
  for (const c of chords) {
    const prev = out[out.length - 1]
    out.push(
      prev === undefined
        ? nearestWithPc(c.root.pc, FIRST_ROOT_NEAR, range.rootFloor, range.rootCeiling)
        : nearestWithPc(c.root.pc, prev, range.rootFloor, range.rootCeiling),
    )
  }
  return out
}

const fit = (m: number, range: BassRange) => (m > range.high ? m - 12 : m < range.low ? m + 12 : m)

function approachOptions(ctx: BarContext): Pitch[] {
  const { chord, target, scale, opts, range } = ctx
  const all = chordPitches(chord, range.low, range.high)
  const near = all.filter((p) => p.midi !== target && Math.abs(p.midi - target) <= 5)
  if (!opts.jazz) return near.length > 0 ? near : all.filter((p) => p.midi !== target)
  const extra = [
    target - 1,
    target + 1,
    scaleStep(target, -1, scale),
    scaleStep(target, 1, scale),
    target - 5,
    target + 7,
  ]
  return [
    ...near,
    ...extra
      .filter((m) => m >= range.playableLow && m <= range.high)
      .map((midi) => ({ midi, role: 'approach' as const })),
  ]
}

const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0)

function walkingLine(ctx: BarContext, passing: Pitch[], approaches: Pitch[]): Pitch[] {
  const { root, target, chord, rng, lean } = ctx
  const start: Pitch = { midi: root, role: 'R' }
  let best: Pitch[] = []
  let bestScore = Infinity
  for (let n = 0; n < 60; n++) {
    const a = pick(approaches, rng)
    if (!a) break
    const b2 = pick(
      passing.filter((p) => Math.abs(p.midi - root) <= 7),
      rng,
    )
    const b3 = pick(
      passing.filter((p) => Math.abs(p.midi - a.midi) <= 7),
      rng,
    )
    if (!b2 || !b3) continue
    if (b2.midi === root || b3.midi === b2.midi || a.midi === b3.midi || a.midi === root) continue
    const line = [start, b2, b3, a]
    const steps = [b2.midi - root, b3.midi - b2.midi, a.midi - b3.midi, target - a.midi]
    let score = steps.reduce((sum, d) => sum + Math.abs(d), 0) + Math.abs(steps[3])
    for (let k = 1; k < steps.length; k++) if (sign(steps[k]) !== sign(steps[k - 1])) score += 3
    if (steps.some((d) => Math.abs(d) > 7)) score += 8
    if (!chord.tones.some((t) => t.pc === mod(b3.midi, 12))) score += 2
    score += rng() * 2
    if (score < bestScore) {
      bestScore = score
      best = line
    }
  }
  if (best.length) return best
  const toward = passing
    .filter((p) => (p.midi - root) * lean > 0)
    .sort((a, b) => Math.abs(a.midi - root) - Math.abs(b.midi - root))
  return [start, toward[0] ?? start, toward[1] ?? start, approaches[0] ?? start]
}

function patternBar(ctx: BarContext, pattern: Pitch[]): Draft[] {
  return ctx.rhythm.onsets.map(([beat, beats], k) => note(pattern[k === 0 ? 0 : Math.floor(beat)], beat, beats))
}

type FunkKind = 'R' | '8' | '5' | '7' | 'G' | 'X'

const FUNK: Record<string, [number, number, FunkKind][]> = {
  classic: [
    [0, 0.5, 'R'],
    [0.75, 0.25, '8'],
    [1.5, 0.25, 'G'],
    [1.75, 0.25, 'R'],
    [2.5, 0.25, '7'],
    [2.75, 0.25, '8'],
    [3.25, 0.25, 'G'],
    [3.5, 0.5, 'X'],
  ],
  choppy: [
    [0, 0.25, 'R'],
    [0.25, 0.25, 'G'],
    [0.5, 0.25, '8'],
    [1, 0.5, 'R'],
    [1.75, 0.25, 'G'],
    [2, 0.25, 'X'],
    [2.5, 0.5, '7'],
    [3.5, 0.25, '8'],
    [3.75, 0.25, 'G'],
  ],
  syncopated: [
    [0, 0.75, 'R'],
    [0.75, 0.25, 'R'],
    [1.25, 0.25, 'G'],
    [1.5, 0.25, '8'],
    [2, 0.5, 'X'],
    [2.75, 0.25, 'G'],
    [3, 0.25, '7'],
    [3.25, 0.25, '8'],
    [3.5, 0.5, '5'],
  ],
  octaves: [
    [0, 0.25, 'R'],
    [0.5, 0.25, '8'],
    [0.75, 0.25, 'G'],
    [1, 0.25, 'R'],
    [1.5, 0.25, '8'],
    [2, 0.25, 'R'],
    [2.5, 0.25, '8'],
    [2.75, 0.25, 'G'],
    [3, 0.25, 'R'],
    [3.5, 0.25, '8'],
    [3.75, 0.25, 'X'],
  ],
  sparse: [
    [0, 1, 'R'],
    [1.75, 0.25, 'G'],
    [2, 0.5, 'X'],
    [3.5, 0.5, '8'],
  ],
}

type ToneKey = 'R' | '2nd' | '5' | '7' | '8' | '2low' | '5low' | '7low' | '8low'

// The same tone an octave down, for the bars that fall.
const LOWER: Partial<Record<ToneKey, ToneKey>> = { '2nd': '2low', '5': '5low', '7': '7low', '8': '8low' }

function bar(style: BassStyle, ctx: BarContext): Draft[] {
  const { chord, root, target, scale, rng, range, lean } = ctx
  const [, second, fifth] = chord.intervals
  const secondRole = chord.roles[1]
  const seventh = mod(scale[(chord.degree + 6) % 7].pc - chord.root.pc, 12)
  const tone: Record<ToneKey, number> = {
    R: root,
    '2nd': root + second,
    '5': root + fifth,
    '7': root + seventh,
    '8': root + 12,
    '2low': root + second - 12,
    '5low': root + fifth - 12,
    '7low': root + seventh - 12,
    '8low': root - 12,
  }
  const roleOf: Record<ToneKey, BassRole> = {
    R: 'R',
    '2nd': secondRole,
    '5': '5',
    '7': '7',
    '8': 'R',
    '2low': secondRole,
    '5low': '5',
    '7low': '7',
    '8low': 'R',
  }
  const at = (k: ToneKey): Pitch => ({ midi: fit(tone[k], range), role: roleOf[k] })
  const fits = (k: ToneKey) => tone[k] >= range.low && tone[k] <= range.high
  // The shapes that go the way the bar goes, when the register has room for them, else the ones that go the other way.
  const toward = <T extends ToneKey[]>(up: T[], down: T[]): T[] => {
    const [first, second2] = lean > 0 ? [up, down] : [down, up]
    for (const list of [first, second2]) {
      const playable = list.filter((p) => p.every(fits))
      if (playable.length > 0) return playable
    }
    return up
  }
  // A tone on the side the bar goes to, when it fits there.
  const side = (k: ToneKey): ToneKey => {
    const low = LOWER[k]
    return lean < 0 && low && fits(low) ? low : k
  }

  switch (style) {
    case 'pedal':
      return patternBar(
        ctx,
        pick(
          toward<ToneKey[]>(
            [
              ['R', 'R', 'R', 'R'],
              ['R', 'R', 'R', '8'],
              ['R', 'R', '8', 'R'],
            ],
            [
              ['R', 'R', 'R', 'R'],
              ['R', 'R', 'R', '8low'],
              ['R', 'R', '8low', 'R'],
            ],
          ),
          rng,
        ).map(at),
      )
    case 'octave':
      return patternBar(
        ctx,
        pick(
          toward<ToneKey[]>(
            [
              ['R', '8', 'R', '8'],
              ['R', 'R', '8', 'R'],
              ['R', '8', '8', 'R'],
              ['R', '8', '5', '8'],
            ],
            [
              ['R', '8low', 'R', '8low'],
              ['R', 'R', '8low', 'R'],
              ['R', '8low', '8low', 'R'],
              ['R', '8low', '5low', '8low'],
              ['8', 'R', '8', 'R'],
              ['8', '8', 'R', 'R'],
            ],
          ),
          rng,
        ).map(at),
      )
    case 'root-fifth': {
      const k = pick(
        toward<ToneKey[]>([['5'], ['5'], ['8']], [['5low'], ['5low'], ['8low']]).map((p) => p[0]),
        rng,
      )
      return patternBar(ctx, [at('R'), at('R'), at(k), at(k)])
    }
    case 'arpeggio':
      return patternBar(
        ctx,
        pick(
          toward<ToneKey[]>(
            [
              ['R', '2nd', '5', '8'],
              ['R', '5', '8', '5'],
              ['R', '2nd', '5', '2nd'],
              ['R', '5', '2nd', '5'],
              ['R', '8', '5', '2nd'],
            ],
            [
              ['R', '5low', '2low', '8low'],
              ['R', '5low', '2low', '5low'],
              ['R', '5low', '8low', '5low'],
              ['R', '2low', '5low', '2low'],
              ['R', '8low', '5low', '2low'],
              ['R', '5low', 'R', '5low'],
            ],
          ),
          rng,
        ).map(at),
      )
    case 'smooth': {
      const bass = chordPitches(chord, range.low, range.high).find((p) => p.midi === ctx.smoothBass) ?? at('R')
      const tones = chordPitches(chord, range.low, range.high).filter(
        (p) => Math.abs(p.midi - bass.midi) <= 7 && p.midi !== bass.midi,
      )
      const near = tones.sort((a, b) => Math.abs(a.midi - bass.midi) - Math.abs(b.midi - bass.midi))[0] ?? bass
      const root = at('R')
      return patternBar(
        ctx,
        pick(
          [
            [bass, bass, bass, bass],
            [bass, bass, near, near],
            [bass, bass, bass, near],
            [bass, near, bass, near],
            [bass, bass, root.midi === bass.midi ? near : root, bass],
          ],
          rng,
        ),
      )
    }
    case 'walking': {
      const passing = ctx.opts.jazz
        ? scalePitches(scale, chord, range.low, range.high)
        : chordPitches(chord, range.low, range.high)
      const line = walkingLine(ctx, passing, approachOptions(ctx))
      const variant = ctx.opts.styleRhythm ?? 'quarters'
      if (variant === 'halfTime') return [note(line[0], 0, 2), note(line[2], 2, 1, 0.85), note(line[3], 3, 1, 0.85)]
      const walk = ctx.bar < 4 ? [line[0], line[1], line[3]] : line
      const quarters = walk.map((p, k) => note(p, k, 1, k === 0 ? 1 : 0.85))
      if (variant !== 'skips') return quarters
      const at = pick(ctx.bar < 4 ? [1, 2] : [1, 3], rng)
      return quarters.flatMap((n, k) =>
        k === at ? [{ ...n, beats: 2 / 3 }, note({ midi: n.midi, role: 'ghost' }, k + 2 / 3, 1 / 3, 0.3)] : [n],
      )
    }
    case 'two-feel': {
      const lead = pick(approachOptions(ctx), rng)
      const middles = toward<ToneKey[]>([['5'], ['2nd']], [['5low'], ['2low']])
        .map((p) => at(p[0]))
        .filter((p) => Math.abs(p.midi - lead.midi) <= 7)
      const middle = pick(middles, rng) ?? at(side('5'))
      const variant = ctx.opts.styleRhythm ?? 'classic'
      if (ctx.meter === '6/8') return [note(at('R'), 0, 1.5), note(middle, 1.5, 1), note(lead, 2.5, 0.5, 0.8)]
      if (ctx.bar < 4) return [note(at('R'), 0, 2), note(lead, 2, 1, 0.8)]
      if (variant === 'dotted')
        return [note(at('R'), 0, 1.5), note(at('R'), 1.5, 0.5, 0.6), note(middle, 2, 1.5), note(lead, 3.5, 0.5, 0.8)]
      if (variant === 'skip')
        return [
          note(at('R'), 0, 1 + 2 / 3),
          note({ midi: root, role: 'ghost' }, 1 + 2 / 3, 1 / 3, 0.3),
          note(middle, 2, 1.5),
          note(lead, 3.5, 0.5, 0.8),
        ]
      return [note(at('R'), 0, 2), note(middle, 2, 1.5), note(lead, 3.5, 0.5, 0.8)]
    }
    case 'anticipation': {
      const pushed = (beat: number, hold: number) => ({
        ...note({ midi: target, role: 'R' }, beat, ctx.bar - beat),
        hold,
      })
      const variant = ctx.opts.styleRhythm ?? 'push4'
      if (ctx.bar < 4)
        return [note(at('R'), 0, 1.5), note(at(side(pick<ToneKey>(['5', '8'], rng))), 1.5, 1), pushed(2.5, 1.5)]
      if (variant === 'tumbao') return [note(at('R'), 0, 1.5), note(at(side('5')), 1.5, 1.5), pushed(3, 2.5)]
      if (variant === 'double')
        return [note(at('R'), 0, 1.5), note(at(side('8')), 1.5, 1), note(at(side('5')), 2.5, 1), pushed(3.5, 2)]
      return [
        note(at('R'), 0, 1.5),
        note(at(side(pick<ToneKey>(['5', '8'], rng))), 1.5, 1),
        note(at('R'), 2.5, 1),
        pushed(3.5, 2),
      ]
    }
    case 'boogie': {
      const third = second === 3 || second === 4 ? second : 4
      const R: [number, Role] = [0, 'R']
      const T3: [number, Role] = [third, '3']
      const F5: [number, Role] = [fifth, '5']
      const S6: [number, Role] = [9, '6']
      const B7: [number, Role] = [10, '7']
      const O8: [number, Role] = [12, 'R']
      const rises = [
        [R, T3, F5, S6, B7, S6, F5, T3],
        [R, F5, S6, F5, R, F5, S6, F5],
        [R, T3, F5, S6, O8, S6, F5, T3],
        [R, R, T3, T3, F5, F5, S6, B7],
        [R, F5, S6, B7, O8, B7, S6, F5],
      ]
      // The same riff an octave down after the root, for the bars that fall.
      const falls = rises.map((riff) =>
        riff.map(([iv, role], k): [number, Role] => (k === 0 ? [iv, role] : [iv % 12 === 0 ? 0 : iv - 12, role])),
      )
      const fitsRiff = (riff: [number, Role][]) =>
        riff.every(([iv]) => root + iv >= range.low && root + iv <= range.high)
      const steps = pick(
        [...(lean > 0 ? [rises, falls] : [falls, rises])].map((l) => l.filter(fitsRiff)).find((l) => l.length > 0) ??
          rises,
        rng,
      )
      const variant = ctx.opts.styleRhythm ?? 'straight'
      if (variant === 'quarters')
        return steps.slice(0, ctx.bar).map(([iv, role], k) => note({ midi: fit(root + iv, range), role }, k, 1))
      const eighths = steps.slice(0, ctx.bar * 2)
      if (variant === 'shuffle')
        return eighths.map(([iv, role], k) =>
          note({ midi: fit(root + iv, range), role }, Math.floor(k / 2) + (k % 2 ? 2 / 3 : 0), k % 2 ? 1 / 3 : 2 / 3),
        )
      return eighths.map(([iv, role], k) => note({ midi: fit(root + iv, range), role }, k * 0.5, 0.5))
    }
    case 'funk': {
      const pitch = (kind: FunkKind): Pitch => {
        switch (kind) {
          case 'R':
            return at('R')
          case '8':
          case '5':
          case '7':
            return at(side(kind))
          case 'G':
            return { midi: root, role: 'ghost' }
          case 'X':
            return pitch(pick(['8', '5', '7'], rng))
        }
      }
      const id =
        ctx.opts.styleRhythm && ctx.opts.styleRhythm !== 'mixed' ? ctx.opts.styleRhythm : pick(Object.keys(FUNK), rng)
      return FUNK[id].map(([beat, beats, kind]) => note(pitch(kind), beat, beats, kind === 'G' ? 0.3 : 1))
    }
  }
}

function smoothChain(chords: Chord[], firstRoot: number, range: BassRange): number[] {
  const out: number[] = []
  const allowed: Role[] = ['R', '3', '5', '7']
  for (const c of chords) {
    const prev = out[out.length - 1]
    if (prev === undefined) {
      out.push(firstRoot)
      continue
    }
    const options = chordPitches(c, range.low, range.rootCeiling + 5).filter((p) => allowed.includes(p.role as Role))
    let best = options[0]
    let bestCost = Infinity
    for (const p of options) {
      const cost = Math.abs(p.midi - prev) - (p.role === 'R' ? 1.5 : 0) + (p.role === '7' ? 1 : 0)
      if (cost < bestCost) {
        bestCost = cost
        best = p
      }
    }
    out.push(best.midi)
  }
  return out
}

function finger(drafts: Draft[][], { tuning }: BassRange): BassNote[][] {
  return drafts.map((notes) => {
    let prevFret: number | null = null
    return notes.map((n) => {
      let best = { string: 0, fret: n.midi - tuning[0], cost: Infinity }
      tuning.forEach((open, string) => {
        const fret = n.midi - open
        if (fret < 0 || fret > MAX_FRET) return
        const cost = prevFret === null ? fret * 0.3 : Math.abs(fret - prevFret) + fret * 0.05 - (fret === 0 ? 0.3 : 0)
        if (cost < best.cost) best = { string, fret, cost }
      })
      prevFret = best.fret
      return { ...n, string: best.string, fret: best.fret }
    })
  })
}

// A note that starts after the bar is dropped and one that runs past it is cut, as a rhythm written for a longer bar does.
const inBar = (notes: Draft[], bar: number): Draft[] =>
  notes.filter((n) => n.beat < bar - EPS).map((n) => (n.beat + n.beats > bar + EPS ? { ...n, beats: bar - n.beat } : n))

export function bassLine(
  chords: Chord[],
  style: BassStyle,
  scale: SpelledNote[],
  rngFor: (bar: number) => Rng = (bar) => seededRng(bar + 1),
  rhythm: Rhythm = RHYTHMS.quarters,
  opts: BassOptions = { jazz: false, fill: false },
): BassNote[][] {
  const range = makeRange(opts.tuning ?? BASS_TUNING)
  const length = barBeats(opts.meter)
  const r = roots(chords, range)
  const chain = smoothChain(chords, r[0], range)
  const drafts = chords.map((chord, i) => {
    const target = r[(i + 1) % r.length]
    const barRng = rngFor(i)
    const ctx: BarContext = {
      chord,
      root: r[i],
      target,
      lean: target > r[i] ? 1 : target < r[i] ? -1 : barRng() < 0.5 ? 1 : -1,
      scale: chord.quality ? chord.scale : scale,
      rng: barRng,
      opts,
      rhythm: rhythmFor(rhythm, i),
      smoothBass: chain[i],
      range,
      bar: length,
      meter: opts.meter ?? '4/4',
    }
    let notes = bar(style, ctx)
    if (style === 'anticipation' && i > 0) notes = notes.map((n, k) => (k === 0 ? { ...n, tied: true } : n))
    if (opts.fill && i === chords.length - 1 && chords.length > 1) notes = endingFill(notes, ctx, r[0], style)
    return inBar(notes, length)
  })
  return finger(drafts, range)
}
