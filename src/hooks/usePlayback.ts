import { useEffect, useRef, useState } from 'react'
import { LATENCY, audioTime, playBass, playChord, playDrum, stopAll } from '../audio'
import type { BassNote } from '../theory/bass'
import type { Chord } from '../theory/chords'
import { CHORD_RHYTHMS, arpeggioOrder } from '../theory/comping'
import { DRUM_VOICES, velocity, type DrumVoice, type Hit } from '../theory/drums'

const TICK_MS = 25
const SCHEDULE_AHEAD = 0.15
const START_DELAY = 0.08

export interface PlaybackInputs {
  chordRhythm: string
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
}

export function scheduleBar(inputs: PlaybackInputs, index: number, delay: number, bar: number) {
  const beat = bar / 4
  const { midi, strum } = inputs.voicingFor(index)
  const comp = CHORD_RHYTHMS[inputs.chordRhythm] ?? CHORD_RHYTHMS.sustain
  const sorted = [...midi].sort((a, b) => a - b)
  const order = arpeggioOrder(sorted.length, comp.hits.length, comp.arpeggio)
  comp.hits.forEach((h, k) => {
    const notes = h.kind === 'arp' ? [sorted[order[k]]] : midi
    const strummed = strum || h.kind === 'down' || h.kind === 'up'
    playChord(notes, strummed, h.beats * beat, delay + h.beat * beat, inputs.chordSound, h.velocity, h.kind === 'up')
  })
  if (inputs.withBass) {
    for (const n of inputs.bass[index] ?? []) {
      if (n.tied) continue
      playBass(n.midi, (n.hold ?? n.beats) * beat * 0.95, delay + n.beat * beat, inputs.bassSound, n.velocity)
    }
  }
  if (inputs.withDrums) {
    const steps = inputs.drumRows.kick.length
    for (const voice of DRUM_VOICES) {
      inputs.drumRows[voice].forEach((hit, k) => {
        if (hit !== '.') playDrum(voice, inputs.drumKit, delay + (k * bar) / steps, velocity(hit))
      })
    }
  }
}

export function usePlayback(inputs: PlaybackInputs) {
  const [playing, setPlaying] = useState<number | null>(null)
  const [barStart, setBarStart] = useState(0)
  const scheduler = useRef<number | null>(null)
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
  }

  useEffect(() => stop, [])

  const play = () => {
    stop()
    let index = 0
    let barTime = audioTime() + START_DELAY
    const tick = () => {
      const now = audioTime()
      while (barTime < now + SCHEDULE_AHEAD) {
        const current = live.current
        const delay = Math.max(0, barTime - now)
        if (index >= current.chords.length && current.loop) index = 0
        if (index >= current.chords.length) {
          stopScheduler()
          later(delay, () => setPlaying(null))
          return
        }
        const bar = (60 / current.bpm) * 4
        scheduleBar(current, index, delay, bar)
        const i = index
        const start = barTime + LATENCY
        later(delay, () => {
          setPlaying(i)
          setBarStart(start)
        })
        index++
        barTime += bar
      }
    }
    tick()
    scheduler.current = window.setInterval(tick, TICK_MS)
  }

  return { playing, barStart, play, stop }
}
