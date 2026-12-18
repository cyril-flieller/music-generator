import type { Chord, Role } from './chords'
import { mod, type SpelledNote } from './notes'
import { BASS_TUNING } from './neck'
import { RHYTHMS } from './bassRhythms'
import type { Rhythm } from './bassRhythms'
import { endingFill } from './bassFills'
import { chordPitches, choose, note, scalePitches, scaleStep } from './bassCore'
import type { BarContext, BassRange, Draft, Pitch, Rng } from './bassCore'

export const BASS_STYLES = [
  'pedal',
  'root-fifth',
  'octave',
  'arpeggio',
  'smooth',
  'walking',
  'two-feel',
  'anticipation',
  'boogie',
  'funk',
] as const
export type BassStyle = (typeof BASS_STYLES)[number]

const OWN_RHYTHM: BassStyle[] = ['walking', 'two-feel', 'anticipation', 'boogie', 'funk']
export const hasOwnRhythm = (style: BassStyle) => OWN_RHYTHM.includes(style)

export type BassRole = Role | 'approach' | 'ghost'

export interface BassNote {
  midi: number
  beat: number
  beats: number
  role: BassRole
  string: number
  fret: number
  velocity: number
  hold?: number
  tied?: boolean
}

export interface BassOptions {
  jazz: boolean
  fill: boolean
  styleRhythm?: string
  tuning?: number[]
}

export const BASS_TUNINGS: Record<string, { name: string; notes: number[] }> = {
  standard: { name: 'Standard (EADG)', notes: BASS_TUNING },
  dropD: { name: 'Drop D (DADG)', notes: [26, 33, 38, 43] },
  halfDown: { name: 'Half step down (E♭)', notes: [27, 32, 37, 42] },
  dStandard: { name: 'D standard (DGCF)', notes: [26, 31, 36, 41] },
  fiveString: { name: '5-string (BEADG)', notes: [23, 28, 33, 38, 43] },
  tenor: { name: '5-string tenor (EADGC)', notes: [28, 33, 38, 43, 48] },
}

export { RHYTHMS, STYLE_RHYTHMS, defaultStyleRhythm } from './bassRhythms'
export type { Rhythm } from './bassRhythms'

const REGISTER_LOW = BASS_TUNING[0]
const REGISTER_HIGH = BASS_TUNING[BASS_TUNING.length - 1] + 15
const MAX_FRET = 15

function makeRange(tuning: number[]): BassRange {
  const playableLow = tuning[0]
  return {
    tuning,
    low: Math.max(REGISTER_LOW, playableLow),
    high: Math.min(REGISTER_HIGH, tuning[tuning.length - 1] + MAX_FRET),
    playableLow,
    rootCeiling: REGISTER_LOW + 17,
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
        ? nearestWithPc(c.root.pc, range.low, range.low, range.low + 11)
        : nearestWithPc(c.root.pc, prev, range.low, range.rootCeiling),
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
  const { root, target, chord, rng } = ctx
  const start: Pitch = { midi: root, role: 'R' }
  let best: Pitch[] = []
  let bestScore = Infinity
  for (let n = 0; n < 60; n++) {
    const a = choose(approaches, rng)
    if (!a) break
    const b2 = choose(
      passing.filter((p) => Math.abs(p.midi - root) <= 7),
      rng,
    )
    const b3 = choose(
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
  const above = passing.filter((p) => p.midi > root)
  return [start, above[0] ?? start, above[1] ?? start, approaches[0] ?? start]
}

function patternBar(ctx: BarContext, pattern: Pitch[]): Draft[] {
  return ctx.rhythm.onsets.map(([beat, beats], k) => note(pattern[k === 0 ? 0 : Math.floor(beat)], beat, beats))
}

const FUNK: Record<string, [number, number, string][]> = {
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

function bar(style: BassStyle, ctx: BarContext): Draft[] {
  const { chord, root, target, scale, rng, range } = ctx
  const [, second, fifth] = chord.intervals
  const secondRole = chord.roles[1]
  const tone = { R: root, '2nd': root + second, '5': root + fifth, '8': root + 12, '5low': root + fifth - 12 }
  const roleOf = { R: 'R', '2nd': secondRole, '5': '5', '8': 'R', '5low': '5' } as const
  const at = (k: keyof typeof tone): Pitch => ({ midi: fit(tone[k], range), role: roleOf[k] })

  switch (style) {
    case 'pedal':
      return patternBar(
        ctx,
        choose(
          [
            [at('R'), at('R'), at('R'), at('R')],
            [at('R'), at('R'), at('R'), at('8')],
            [at('R'), at('R'), at('8'), at('R')],
          ],
          rng,
        ),
      )
    case 'octave':
      return patternBar(
        ctx,
        choose(
          [
            [at('R'), at('8'), at('R'), at('8')],
            [at('R'), at('R'), at('8'), at('R')],
            [at('R'), at('8'), at('8'), at('R')],
            [at('R'), at('8'), at('5'), at('8')],
          ],
          rng,
        ),
      )
    case 'root-fifth': {
      const options = (['5', '5', '5low', '8'] as const).filter((k) => tone[k] >= range.low && tone[k] <= range.high)
      const k = choose([...options], rng)
      return patternBar(ctx, [at('R'), at('R'), at(k), at(k)])
    }
    case 'arpeggio': {
      const patterns = [
        ['R', '2nd', '5', '8'],
        ['R', '5', '8', '5'],
        ['R', '2nd', '5', '2nd'],
        ['R', '5', '2nd', '5'],
        ['R', '8', '5', '2nd'],
      ] as const
      return patternBar(
        ctx,
        choose([...patterns], rng).map((k) => at(k)),
      )
    }
    case 'smooth': {
      const bass = chordPitches(chord, range.low, range.high).find((p) => p.midi === ctx.smoothBass) ?? at('R')
      const tones = chordPitches(chord, range.low, range.high).filter(
        (p) => Math.abs(p.midi - bass.midi) <= 7 && p.midi !== bass.midi,
      )
      const near = tones.sort((a, b) => Math.abs(a.midi - bass.midi) - Math.abs(b.midi - bass.midi))[0] ?? bass
      const root = at('R')
      return patternBar(
        ctx,
        choose(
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
      const quarters = line.map((p, k) => note(p, k, 1, k === 0 ? 1 : 0.85))
      if (variant !== 'skips') return quarters
      const at = choose([1, 3], rng)
      return quarters.flatMap((n, k) =>
        k === at ? [{ ...n, beats: 2 / 3 }, note({ midi: n.midi, role: 'ghost' }, k + 2 / 3, 1 / 3, 0.3)] : [n],
      )
    }
    case 'two-feel': {
      const lead = choose(approachOptions(ctx), rng)
      const middle =
        choose(
          [at('5'), at('5low'), at('2nd')].filter((p) => p.midi >= range.low && Math.abs(p.midi - lead.midi) <= 7),
          rng,
        ) ?? at('5')
      const variant = ctx.opts.styleRhythm ?? 'classic'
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
      const pushed = (beat: number, hold: number) => ({ ...note({ midi: target, role: 'R' }, beat, 4 - beat), hold })
      const variant = ctx.opts.styleRhythm ?? 'push4'
      if (variant === 'tumbao') return [note(at('R'), 0, 1.5), note(at('5'), 1.5, 1.5), pushed(3, 2.5)]
      if (variant === 'double')
        return [note(at('R'), 0, 1.5), note(at('8'), 1.5, 1), note(at('5'), 2.5, 1), pushed(3.5, 2)]
      return [
        note(at('R'), 0, 1.5),
        note(choose([at('5'), at('8')], rng), 1.5, 1),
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
      const steps = choose<[number, Role][]>(
        [
          [R, T3, F5, S6, B7, S6, F5, T3],
          [R, F5, S6, F5, R, F5, S6, F5],
          [R, T3, F5, S6, O8, S6, F5, T3],
          [R, R, T3, T3, F5, F5, S6, B7],
          [R, F5, S6, B7, O8, B7, S6, F5],
        ],
        rng,
      )
      const variant = ctx.opts.styleRhythm ?? 'straight'
      if (variant === 'quarters')
        return steps.slice(0, 4).map(([iv, role], k) => note({ midi: fit(root + iv, range), role }, k, 1))
      if (variant === 'shuffle')
        return steps.map(([iv, role], k) =>
          note({ midi: fit(root + iv, range), role }, Math.floor(k / 2) + (k % 2 ? 2 / 3 : 0), k % 2 ? 1 / 3 : 2 / 3),
        )
      return steps.map(([iv, role], k) => note({ midi: fit(root + iv, range), role }, k * 0.5, 0.5))
    }
    case 'funk': {
      const seventh = mod(scale[(chord.degree + 6) % 7].pc - chord.root.pc, 12)
      const pitch = (kind: string): Pitch =>
        kind === 'R'
          ? at('R')
          : kind === '8'
            ? at('8')
            : kind === '5'
              ? at('5')
              : kind === '7'
                ? { midi: fit(root + seventh, range), role: '7' }
                : kind === 'G'
                  ? { midi: root, role: 'ghost' }
                  : pitch(choose(['8', '5', '7'], rng))
      const id =
        ctx.opts.styleRhythm && ctx.opts.styleRhythm !== 'mixed' ? ctx.opts.styleRhythm : choose(Object.keys(FUNK), rng)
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

export function seededRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function bassLine(
  chords: Chord[],
  style: BassStyle,
  scale: SpelledNote[],
  rngFor: (bar: number) => Rng = (bar) => seededRng(bar + 1),
  rhythm: Rhythm = RHYTHMS.quarters,
  opts: BassOptions = { jazz: false, fill: false },
): BassNote[][] {
  const range = makeRange(opts.tuning ?? BASS_TUNING)
  const r = roots(chords, range)
  const chain = smoothChain(chords, r[0], range)
  const drafts = chords.map((chord, i) => {
    const ctx: BarContext = {
      chord,
      root: r[i],
      target: r[(i + 1) % r.length],
      scale,
      rng: rngFor(i),
      opts,
      rhythm,
      smoothBass: chain[i],
      range,
    }
    let notes = bar(style, ctx)
    if (style === 'anticipation' && i > 0) notes = notes.map((n, k) => (k === 0 ? { ...n, tied: true } : n))
    if (opts.fill && i === chords.length - 1 && chords.length > 1) notes = endingFill(notes, ctx, r[0], style)
    return notes
  })
  return finger(drafts, range)
}
