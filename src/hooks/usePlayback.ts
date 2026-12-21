import { useEffect, useState } from 'react'
import {
  LATENCY,
  audioTime,
  playBass,
  playChord,
  playDrum,
  playMelody,
  sendDrone,
  setTempo,
  stopAll,
  stopDrone,
  trackBus,
} from '../audio'
import type { Bus } from '../audio'
import { createTransport, type AudioSink, type PlaybackInputs, type Segment, type Timers } from '../audio/transport'
import { useLatest } from './useLatest'

export type {
  HeardNote,
  ImprovLayer,
  ImprovNote,
  MelodyTrack,
  PlaybackInputs,
  Segment,
  SongPosition,
} from '../audio/transport'

const sink: AudioSink = {
  latency: LATENCY,
  playChord,
  playBass,
  playMelody,
  playDrum,
  drone: sendDrone,
  stopAll: (buses?: Bus[]) => {
    stopAll(buses)
    if (!buses || buses.includes('drone')) stopDrone()
  },
  trackBus,
}

const timers: Timers = {
  setTimeout: (action, ms) => window.setTimeout(action, ms),
  clearTimeout: (id) => window.clearTimeout(id),
  setInterval: (action, ms) => window.setInterval(action, ms),
  clearInterval: (id) => window.clearInterval(id),
}

export function usePlayback(inputs: PlaybackInputs) {
  const [playing, setPlaying] = useState<number | null>(null)
  const [barStart, setBarStart] = useState(0)
  const [segment, setSegment] = useState<{ partId: string; rep: number } | null>(null)
  const [paused, setPaused] = useState(false)
  const live = useLatest(inputs)
  const [transport] = useState(() =>
    createTransport({
      live,
      now: audioTime,
      timers,
      sink,
      onPlaying: setPlaying,
      onBarStart: setBarStart,
      onTempo: setTempo,
      onPaused: setPaused,
      onSegment: (partId, rep) => setSegment(partId === null ? null : { partId, rep }),
    }),
  )

  useEffect(() => transport.stop, [transport])

  const { play, stop, pause, resume, running, resumeMain, position, songPosition, droneBars } = transport
  const playSong = (segments: () => Segment[], loop: boolean) => play({ segments, loop })
  return {
    playing,
    paused,
    isPaused: transport.paused,
    barStart,
    segment,
    play,
    playSong,
    stop,
    pause,
    resume,
    running,
    resumeMain,
    position,
    songPosition,
    droneBars,
  }
}
