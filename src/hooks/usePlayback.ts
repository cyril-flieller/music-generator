import { useEffect, useRef, useState } from 'react'
import { audioTime, playBass, playChord, playDrum, stopAll } from '../audio'
import type { BassNote } from '../theory/bass'
import type { Chord } from '../theory/chords'
import { CHORD_RHYTHMS, arpeggioOrder } from '../theory/comping'
import { DRUM_VOICES, velocity, type DrumVoice, type Hit } from '../theory/drums'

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

export function usePlayback(inputs: PlaybackInputs) {
  const [playing, setPlaying] = useState<number | null>(null)
  const [barStart, setBarStart] = useState(0)
  const scheduler = useRef<number | null>(null)
  const timers = useRef<number[]>([])

  const stop = () => {
    if (scheduler.current !== null) clearInterval(scheduler.current)
    scheduler.current = null
    timers.current.forEach(clearTimeout)
    timers.current = []
    stopAll()
    setPlaying(null)
  }

  useEffect(() => stop, [])

  const live = useRef(inputs)
  useEffect(() => {
    live.current = inputs
  })

  const play = () => {
    stop()
    let index = 0
    let barTime = audioTime() + 0.08
    const tick = () => {
      const now = audioTime()
      while (barTime < now + 0.15) {
        const {
          chordRhythm,
          chords,
          bass,
          bpm,
          withBass,
          chordSound,
          bassSound,
          voicingFor,
          drumRows,
          drumKit,
          withDrums,
        } = live.current
        const delay = Math.max(0, barTime - now)
        if (index >= chords.length && live.current.loop) index = 0
        if (index >= chords.length) {
          if (scheduler.current !== null) clearInterval(scheduler.current)
          scheduler.current = null
          timers.current.push(window.setTimeout(() => setPlaying(null), delay * 1000))
          return
        }
        const bar = (60 / bpm) * 4
        const beat = bar / 4
        const { midi, strum } = voicingFor(index)
        const comp = CHORD_RHYTHMS[chordRhythm] ?? CHORD_RHYTHMS.sustain
        const sorted = [...midi].sort((a, b) => a - b)
        const order = arpeggioOrder(sorted.length, comp.hits.length, comp.arpeggio)
        comp.hits.forEach((h, k) => {
          const notes = h.kind === 'arp' ? [sorted[order[k]]] : midi
          const strummed = strum || h.kind === 'down' || h.kind === 'up'
          playChord(notes, strummed, h.beats * beat, delay + h.beat * beat, chordSound, h.velocity, h.kind === 'up')
        })
        if (withBass)
          bass[index]?.forEach(
            (n) =>
              !n.tied &&
              playBass(n.midi, (n.hold ?? n.beats) * beat * 0.95, delay + n.beat * beat, bassSound, n.velocity),
          )
        if (withDrums) {
          const steps = drumRows.kick.length
          for (const voice of DRUM_VOICES) {
            drumRows[voice].forEach((hit, k) => {
              if (hit !== '.') playDrum(voice, drumKit, delay + (k * bar) / steps, velocity(hit))
            })
          }
        }
        const i = index
        const start = barTime + 0.02
        timers.current.push(
          window.setTimeout(() => {
            setPlaying(i)
            setBarStart(start)
          }, delay * 1000),
        )
        index++
        barTime += bar
      }
    }
    tick()
    scheduler.current = window.setInterval(tick, 25)
  }

  return { playing, barStart, play, stop }
}
