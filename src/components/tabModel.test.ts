import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTransport, START_DELAY, type PlaybackInputs } from '../audio/transport'
import { advance, clock, inputs, played, resetPlayback, scale, sink, timers } from '../test/playback'
import { RHYTHMS as BASS_RHYTHMS, bassLine, type BassNote } from '../theory/bass'
import { buildChord } from '../theory/chords'
import { seededRng } from '../theory/random'
import { CHANGE_PATTERNS, CHORD_RHYTHMS } from '../theory/comping'
import { BASS_TUNING, GUITAR_TUNING } from '../theory/neck'
import { chordTimeline } from '../theory/timeline'
import { shapeMidi, voiceGuitar, type GuitarShape } from '../voicing/guitar'
import type { TabBar } from './Tab'
import { bassTabBars, chordTabBars, nominalSpans } from './tabModel'

const BPM = 120
const SECONDS_PER_BEAT = 60 / BPM
const chords = [0, 3, 4, 0].map((d) => buildChord(scale, d))
const tones = { scale, noteColors: 'chord' as const }

const roundBeat = (x: number) => Math.round(x * 100) / 100

function schedule(overrides: Partial<PlaybackInputs>, name: 'chord' | 'bass') {
  resetPlayback()
  const live = { current: inputs({ bpm: BPM, chords, bass: chords.map(() => []), ...overrides }) }
  const transport = createTransport({
    live,
    now: () => clock.ms / 1000,
    timers,
    sink,
    onPlaying: () => {},
    onBarStart: () => {},
  })
  transport.play()
  advance(10)
  transport.stop()
  return merge(
    played
      .filter((p) => p.name === name)
      .map((p) => ({
        beat: roundBeat((p.at - START_DELAY) / SECONDS_PER_BEAT),
        midis: name === 'chord' ? (p.args[0] as number[]) : [p.args[0] as number],
      })),
  )
}

// One entry per onset, notes sorted, so a hit scheduled once or split over several calls compares equal.
function merge(events: { beat: number; midis: number[] }[]) {
  const byBeat = new Map<number, number[]>()
  for (const e of events) byBeat.set(e.beat, [...(byBeat.get(e.beat) ?? []), ...e.midis])
  return [...byBeat].sort(([a], [b]) => a - b).map(([beat, midis]) => ({ beat, midis: midis.sort((a, b) => a - b) }))
}

const shown = (bars: TabBar[], starts: number[], midiOf: (n: TabBar['notes'][number]) => number) =>
  merge(bars.flatMap((bar, b) => bar.notes.map((n) => ({ beat: roundBeat(starts[b] + n.beat), midis: [midiOf(n)] }))))

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

const RHYTHMS = ['sustain', 'strum', 'arpUp', 'arpBallad', 'boomChick', 'charleston', 'anticipation', 'clave32']

describe('guitar tab timing', () => {
  const shapes = voiceGuitar(chords)

  describe.each(['bar', 'push', 'longShort', 'tresillo'])('with the %s change pattern', (changes) => {
    const pattern = CHANGE_PATTERNS[changes]
    const { lengths, starts, spans } = chordTimeline(chords.length, pattern)

    it.each(RHYTHMS)('shows what the transport plays for %s', (id) => {
      const comps = chords.map(() => CHORD_RHYTHMS[id])
      const audio = schedule(
        {
          changes,
          chordRhythm: id,
          voicingFor: (i) => ({ midi: shapeMidi(shapes[i]!) }),
        },
        'chord',
      )
      const bars = chordTabBars(chords, shapes, comps, lengths, spans, tones)
      const tab = shown(
        bars,
        starts,
        (n) => shapes[bars.findIndex((b) => b.notes.includes(n))]!.tuning[n.string] + Number(n.text),
      )
      expect(tab.length).toBeGreaterThan(0)
      expect(tab).toEqual(audio)
    })
  })

  it('keeps every note inside its bar', () => {
    const { lengths, spans } = chordTimeline(chords.length, CHANGE_PATTERNS.push)
    const comps = chords.map(() => CHORD_RHYTHMS.sustain)
    for (const [b, bar] of chordTabBars(chords, shapes, comps, lengths, spans, tones).entries())
      for (const n of bar.notes) {
        expect(n.beat).toBeGreaterThanOrEqual(0)
        expect(n.beat + n.beats).toBeLessThanOrEqual(lengths[b] + 1e-6)
      }
  })

  it('files a pushed strike under the previous bar', () => {
    const { lengths, spans } = chordTimeline(chords.length, CHANGE_PATTERNS.push)
    const comps = chords.map(() => CHORD_RHYTHMS.sustain)
    const bars = chordTabBars(chords, shapes, comps, lengths, spans, tones)
    expect(bars[0].notes.map((n) => n.beat)).toContain(3.5)
  })

  describe('string order differs from pitch order', () => {
    const tuning = GUITAR_TUNING
    const skewed: GuitarShape = { frets: [8, 0, 2, 2, 1, 0], score: 0, tuning }
    const only = [skewed, skewed, skewed, skewed]
    const { lengths, starts, spans } = chordTimeline(chords.length, CHANGE_PATTERNS.bar)

    it.each(['arpUp', 'arpUpDown', 'travis', 'boomChick'])('picks the same notes as the transport for %s', (id) => {
      const comps = chords.map(() => CHORD_RHYTHMS[id])
      const audio = schedule({ chordRhythm: id, voicingFor: () => ({ midi: shapeMidi(skewed) }) }, 'chord')
      const tab = shown(
        chordTabBars(chords, only, comps, lengths, spans, tones),
        starts,
        (n) => tuning[n.string] + Number(n.text),
      )
      expect(tab).toEqual(audio)
    })
  })

  it('uses the nominal chord lengths when no spans are given', () => {
    expect(nominalSpans([4, 2, 2])).toEqual([
      { start: 0, length: 4 },
      { start: 4, length: 2 },
      { start: 6, length: 2 },
    ])
  })
})

describe('bass tab timing', () => {
  const note = (beat: number, beats: number, string: number, fret: number): BassNote => ({
    midi: BASS_TUNING[string] + fret,
    beat,
    beats,
    role: 'R',
    string,
    fret,
    velocity: 1,
  })
  const line: BassNote[][] = chords.map((_, i) => [
    note(0, 1.5, 0, i),
    note(1.5, 0.5, 1, i + 1),
    note(2, 1, 2, i),
    note(3.5, 0.5, 3, i + 2),
  ])

  describe.each(['bar', 'push', 'longShort', 'tresillo'])('with the %s change pattern', (changes) => {
    const { lengths, starts, spans } = chordTimeline(chords.length, CHANGE_PATTERNS[changes])

    it('shows what the transport plays', () => {
      const audio = schedule({ changes, bass: line, withBass: true }, 'bass')
      const tab = shown(
        bassTabBars(line, lengths, spans, [], chords, tones),
        starts,
        (n) => BASS_TUNING[n.string] + Number(n.text),
      )
      expect(tab.length).toBeGreaterThan(0)
      expect(tab).toEqual(audio)
    })
  })
})

const TIMED = [
  {
    meter: '3/4',
    chords: ['sustain', 'waltz34', 'arpWaltz', 'waltzPulse'],
    bass: ['waltzBass', 'waltzBass13', 'waltzQuarters'],
    changes: ['bar', 'double', 'push'],
  },
  {
    meter: '6/8',
    chords: ['sustain', 'arp68', 'pulse68', 'strum68'],
    bass: ['bass68', 'bass68Rock'],
    changes: ['bar', 'half', 'double', 'push'],
  },
] as const

describe.each(TIMED)('tab timing in $meter', (timed) => {
  const shapes = voiceGuitar(chords)

  describe.each(timed.changes)('with the %s change pattern', (changes) => {
    const { lengths, starts, spans } = chordTimeline(chords.length, CHANGE_PATTERNS[changes], 3)

    it.each(timed.chords)('shows what the transport plays for %s', (id) => {
      const comps = chords.map(() => CHORD_RHYTHMS[id])
      const audio = schedule(
        { meter: timed.meter, changes, chordRhythm: id, voicingFor: (i) => ({ midi: shapeMidi(shapes[i]!) }) },
        'chord',
      )
      const bars = chordTabBars(chords, shapes, comps, lengths, spans, tones, 3)
      const tab = shown(
        bars,
        starts,
        (n) => shapes[bars.findIndex((b) => b.notes.includes(n))]!.tuning[n.string] + Number(n.text),
      )
      expect(tab.length).toBeGreaterThan(0)
      expect(tab).toEqual(audio)
    })

    it.each(timed.bass)('shows what the transport plays for the bass %s', (id) => {
      const line = bassLine(chords, 'root-fifth', scale, () => seededRng(5), BASS_RHYTHMS[id], {
        jazz: false,
        fill: false,
        meter: timed.meter,
      })
      const audio = schedule({ meter: timed.meter, changes, bass: line, withBass: true }, 'bass')
      const tab = shown(
        bassTabBars(line, lengths, spans, [], chords, tones, 3),
        starts,
        (n) => BASS_TUNING[n.string] + Number(n.text),
      )
      expect(tab.length).toBeGreaterThan(0)
      expect(tab).toEqual(audio)
    })
  })
})

describe('bass tab phrase rhythm', () => {
  it('shows the rhythm of the phrase step of each chord', () => {
    const phrase = BASS_RHYTHMS.phraseCallResponse
    const line = bassLine(chords, 'root-fifth', scale, () => seededRng(5), phrase)
    const { lengths, spans } = chordTimeline(chords.length, CHANGE_PATTERNS.bar)
    const bars = bassTabBars(line, lengths, spans, [], chords, tones)
    bars.forEach((bar, i) => {
      expect(bar.notes.map((n) => [n.beat, n.beats])).toEqual(phrase.steps![i % phrase.steps!.length].onsets)
    })
    expect(new Set(bars.map((b) => b.notes.length)).size).toBeGreaterThan(1)
  })
})

describe('tab tones', () => {
  it('carries the pitch of every note and its tone over the chord it belongs to', () => {
    const shapes = voiceGuitar(chords)
    const { lengths, spans } = chordTimeline(chords.length, CHANGE_PATTERNS.bar)
    const comps = chords.map(() => CHORD_RHYTHMS.sustain)
    const bars = chordTabBars(chords, shapes, comps, lengths, spans, tones)
    bars.forEach((bar, i) => {
      expect(bar.notes.length).toBeGreaterThan(0)
      for (const n of bar.notes) {
        expect(n.midi).toBe(shapes[i]!.tuning[n.string] + Number(n.text))
        const role = chords[i].roles[chords[i].tones.findIndex((t) => t.pc === n.midi % 12)]
        expect(n.tone).toBe(role === 'R' ? 's1' : `s${role}`)
      }
    })
  })

  it('tones a bass note by its pitch and keeps its articulation', () => {
    const lineOf = (midi: number, role: BassNote['role']): BassNote[][] => [
      [{ midi, beat: 0, beats: 1, role, string: 0, fret: midi - BASS_TUNING[0], velocity: 1 }],
      [],
      [],
      [],
    ]
    const { lengths, spans } = chordTimeline(chords.length, CHANGE_PATTERNS.bar)
    const first = (midi: number, role: BassNote['role']) =>
      bassTabBars(lineOf(midi, role), lengths, spans, [], chords, tones)[0].notes[0]
    expect(first(36, 'R')).toMatchObject({ tone: 's1', midi: 36 })
    expect(first(36, 'ghost')).toMatchObject({ tone: 's1', art: 'ghost' })
    expect(first(35, 'approach')).toMatchObject({ tone: 'scale', art: 'approach' })
    expect(first(37, 'approach')).toMatchObject({ tone: 'out', art: 'approach' })
  })
})
