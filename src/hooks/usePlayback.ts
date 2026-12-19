import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { LATENCY, audioTime, trackBus, playBass, playChord, playDrum, playMelody, stopAll } from '../audio'
import type { BassNote } from '../theory/bass'
import type { Chord } from '../theory/chords'
import { STEPS_PER_BEAT, type MelodyNote } from '../theory/melody'
import { rhythmLength, type Direction, type ImprovRhythm, type LineNote, type LineStep } from '../theory/improvLine'
import {
  CHANGE_PATTERNS,
  CHORD_RHYTHMS,
  arpeggioOrder,
  chordLengths,
  chordSpans,
  compHits,
  fitToLength,
} from '../theory/comping'
import { DRUM_VOICES, velocity, type DrumVoice, type Hit } from '../theory/drums'

const TICK_MS = 25
const SCHEDULE_AHEAD = 0.3
const START_DELAY = 0.08

export type ImprovNote = LineNote

export interface ImprovLayer {
  sound: string
  rhythm: ImprovRhythm
  next: (chordIndex: number, step: number, prev: ImprovNote | null, dir: Direction, strong: boolean) => LineStep | null
}

// Tracks added on top of the progression. Only piano rolls exist for now.
export interface MelodyTrack {
  kind: 'pianoRoll'
  id: number
  name: string
  notes: MelodyNote[]
  sound: string
  on: boolean
  transpose: number
}

export interface PlaybackInputs {
  chordRhythm: string
  chordRhythms?: string[]
  changes?: string
  chords: Chord[]
  bass: BassNote[][]
  bpm: number
  withBass: boolean
  chordSound: string
  bassSound: string
  voicingFor: (i: number) => { midi: number[]; strum: boolean }
  loop: boolean
  drumRows: Record<DrumVoice, Hit[]>
  drumKit: string
  withDrums: boolean
  mainOn?: boolean
  improvOn?: boolean
  onEnd?: () => void
  onMainEnd?: () => void
  melodies?: MelodyTrack[]
  improvLayer?: RefObject<ImprovLayer | null>
  onImprovNote?: (note: ImprovNote | null) => void
}

export function scheduleChord(
  inputs: PlaybackInputs,
  index: number,
  delay: number,
  beat: number,
  length = 4,
  offset = index * 4,
) {
  const { midi, strum } = inputs.voicingFor(index)
  const comp = CHORD_RHYTHMS[inputs.chordRhythms?.[index] ?? inputs.chordRhythm] ?? CHORD_RHYTHMS.sustain
  const sorted = [...midi].sort((a, b) => a - b)
  const hits = compHits(comp, offset, length)
  const order = arpeggioOrder(sorted.length, hits.length, comp.arpeggio)
  hits.forEach((h, k) => {
    const notes = h.kind === 'arp' ? [sorted[order[k]]] : h.kind === 'low' ? [sorted[0]] : midi
    const strummed = strum || h.kind === 'down' || h.kind === 'up'
    playChord(notes, strummed, h.beats * beat, delay + h.beat * beat, inputs.chordSound, h.velocity, h.kind === 'up')
  })
  if (inputs.withBass) {
    for (const n of fitToLength(inputs.bass[index] ?? [], length)) {
      if (n.tied) continue
      playBass(n.midi, (n.hold ?? n.beats) * beat * 0.95, delay + n.beat * beat, inputs.bassSound, n.velocity)
    }
  }
}

export function scheduleMelodies(inputs: PlaybackInputs, delay: number, beat: number, offset: number, length: number) {
  for (const track of inputs.melodies ?? []) {
    if (!track.on) continue
    for (const n of track.notes) {
      const at = n.step / STEPS_PER_BEAT - offset
      if (at < -1e-6 || at >= length - 1e-6) continue
      const beats = Math.min(n.length / STEPS_PER_BEAT, length - at)
      playMelody(n.midi + track.transpose, beats * beat * 0.95, delay + at * beat, track.sound, 1, trackBus(track.id))
    }
  }
}

export function scheduleDrums(inputs: PlaybackInputs, delay: number, bar: number, until = Infinity) {
  if (!inputs.withDrums) return
  const steps = inputs.drumRows.kick.length
  for (const voice of DRUM_VOICES) {
    inputs.drumRows[voice].forEach((hit, k) => {
      const at = (k * bar) / steps
      if (hit !== '.' && at < until - 1e-6) playDrum(voice, inputs.drumKit, delay + at, velocity(hit))
    })
  }
}

export function scheduleBar(inputs: PlaybackInputs, index: number, delay: number, bar: number) {
  scheduleChord(inputs, index, delay, bar / 4)
  scheduleDrums(inputs, delay, bar)
}

export function usePlayback(inputs: PlaybackInputs) {
  const [playing, setPlaying] = useState<number | null>(null)
  const [barStart, setBarStart] = useState(0)
  const scheduler = useRef<number | null>(null)
  const mainDone = useRef(false)
  const heads = useRef<{ time: number; offset: number; beat: number; end: number }[]>([])
  const timers = useRef<number[]>([])

  const live = useRef(inputs)
  useEffect(() => {
    live.current = inputs
  })

  const stopScheduler = () => {
    if (scheduler.current !== null) clearInterval(scheduler.current)
    scheduler.current = null
  }

  const later = (delay: number, action: () => void) => {
    timers.current.push(window.setTimeout(action, delay * 1000))
  }

  const stop = () => {
    stopScheduler()
    timers.current.forEach(clearTimeout)
    timers.current = []
    stopAll()
    setPlaying(null)
    live.current.onImprovNote?.(null)
  }

  useEffect(() => stop, [])

  const play = (overrides: Partial<PlaybackInputs> = {}) => {
    stop()
    mainDone.current = false
    heads.current = []
    live.current = { ...live.current, ...overrides }
    const t0 = audioTime() + START_DELAY
    let chordIndex = 0
    let chordTime = t0
    let drumTime = t0
    let endTime = Infinity
    let improvBar = t0
    let improvIndex = 0
    let improvTime = t0
    let improvStep = 0
    let improvEntry = -1
    let improvPrev: ImprovNote | null = null
    let improvDir: Direction = 1
    let timeline: { time: number; index: number }[] = []
    const tick = () => {
      const now = audioTime()
      const current = live.current
      const beat = 60 / current.bpm
      const pattern = CHANGE_PATTERNS[current.changes ?? 'bar'] ?? CHANGE_PATTERNS.bar
      const spans = chordSpans(current.chords.length, pattern)
      const lengths = chordLengths(current.chords.length, pattern)
      while (endTime === Infinity) {
        if (chordIndex >= current.chords.length) {
          if (!current.loop && !current.improvOn) {
            endTime = chordTime
            later(Math.max(0, chordTime - now), () => setPlaying(null))
            break
          }
          if (!current.loop && !mainDone.current) {
            mainDone.current = true
            later(Math.max(0, chordTime - now), () => live.current.onMainEnd?.())
          }
          chordIndex = 0
        }
        const span = spans[chordIndex]
        const nominal = lengths[chordIndex]
        const push = span.length - nominal
        const start = chordTime - push * beat
        if (start >= now + SCHEDULE_AHEAD) break
        if (current.mainOn !== false && !mainDone.current)
          scheduleChord(current, chordIndex, Math.max(0, start - now), beat, span.length, span.start)
        const offset = lengths.slice(0, chordIndex).reduce((a, b) => a + b, 0)
        if (current.mainOn !== false && !mainDone.current)
          scheduleMelodies(current, Math.max(0, chordTime - now), beat, offset, nominal)
        heads.current.push({ time: chordTime, offset, beat, end: offset + nominal })
        if (heads.current.length > 32) heads.current = heads.current.slice(-16)
        const i = chordIndex
        timeline.push({ time: chordTime, index: i })
        later(Math.max(0, start - now), () => setPlaying(i))
        chordTime += nominal * beat
        chordIndex++
      }
      while (drumTime < now + SCHEDULE_AHEAD && drumTime < endTime) {
        const bar = beat * 4
        if (current.mainOn !== false && !mainDone.current)
          scheduleDrums(current, Math.max(0, drumTime - now), bar, endTime - drumTime)
        const begin = drumTime + LATENCY
        later(Math.max(0, drumTime - now), () => setBarStart(begin))
        drumTime += bar
      }
      for (;;) {
        const layer = current.improvOn ? current.improvLayer?.current : null
        const rhythm = layer?.rhythm ?? { name: '', onsets: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] }
        if (improvIndex >= rhythm.onsets.length) {
          improvIndex = 0
          improvBar += 4 * beat
        }
        const onset = rhythm.onsets[improvIndex]
        improvTime = improvBar + onset * beat
        if (improvTime >= now + SCHEDULE_AHEAD || improvTime >= endTime) break
        const entry = timeline.findLast((t) => t.time <= improvTime + 1e-6) ?? timeline[0]
        if (!layer || !entry) improvPrev = null
        else {
          if (entry.time !== improvEntry) {
            improvEntry = entry.time
            improvStep = 0
          }
          const strong = Math.abs(onset - Math.round(onset)) < 1e-6 && Math.round(onset) % 2 === 0
          const result = layer.next(entry.index, improvStep, improvPrev, improvDir, strong || improvStep === 0)
          if (result) {
            const n = result.note
            const length = rhythmLength(rhythm, improvIndex) * beat
            improvPrev = n
            improvDir = result.dir
            const accent = Math.abs(onset - Math.round(onset)) < 1e-6 ? 1 : 0.8
            playMelody(n.midi, length * 0.92, Math.max(0, improvTime - now), layer.sound, accent)
            later(Math.max(0, improvTime - now), () => live.current.onImprovNote?.(n))
          }
          improvStep++
        }
        improvIndex++
      }
      if (timeline.length > 16) timeline = timeline.slice(-8)
      if (endTime !== Infinity && drumTime >= endTime) {
        later(Math.max(0, endTime - now), () => {
          live.current.onImprovNote?.(null)
          live.current.onEnd?.()
        })
        stopScheduler()
      }
    }
    tick()
    scheduler.current = window.setInterval(tick, TICK_MS)
  }

  const running = () => scheduler.current !== null

  // Where playback is in the progression, in beats from the first chord, as heard right now.
  const position = useCallback((): number | null => {
    if (scheduler.current === null) return null
    const now = audioTime() - LATENCY
    const head = heads.current.findLast((h) => h.time <= now)
    if (!head) return null
    return Math.min(head.offset + (now - head.time) / head.beat, head.end - 1e-6)
  }, [])

  const resumeMain = () => {
    mainDone.current = false
  }

  return { playing, barStart, play, stop, running, resumeMain, position }
}
