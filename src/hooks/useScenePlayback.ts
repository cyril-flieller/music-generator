import { useEffect, useMemo, useRef, useState } from 'react'
import { banksReady, setSongBanks, setTempo, stopAll } from '../audio'
import { MELODY_SOUNDS } from '../audio/instruments'
import { banksOfInputs, banksOfSong } from '../song/banks'
import { createSongCompiler, sameSegments } from '../song/compile'
import type { ResolvedScene } from '../song/resolve'
import type { PartId, Song } from '../song/types'
import { createSignal } from '../util/signal'
import { useAudioGate } from './useAudioGate'
import { useLatest } from './useLatest'
import { usePlayback, type HeardNote, type ImprovLayer, type ImprovNote, type Segment } from './usePlayback'

interface Options {
  resolved: ResolvedScene
  song: Song
  // The tempo of the scene on the scene page: the one of its part, else the one of the song.
  tempo: number
  page: 'scene' | 'song'
  // The beat of the progression the scene starts at when it plays: the start of the selected chord.
  startAt: number
}

// The three ways to play: the scene on a loop, the improv line alone, and the parts of the song one after the other.
export function useScenePlayback({ resolved, song, tempo, page, startAt }: Options) {
  const gate = useAudioGate()
  const [loop, setLoop] = useState(true)
  const [mainOn, setMainOn] = useState(false)
  const [improvOn, setImprovOn] = useState(false)
  const [songOn, setSongOn] = useState(false)
  const [improvNote] = useState(() => createSignal<ImprovNote | null>(null))
  const [bassNote] = useState(() => createSignal<HeardNote | null>(null))
  const improvLayer = useRef<ImprovLayer | null>(null)
  // The recordings the song plays are requested as soon as it is known, and a press on play waits a moment for them.
  const bankKey = useMemo(
    () => [...new Set([...banksOfSong(song), ...banksOfInputs(resolved)])].sort().join(','),
    [song, resolved],
  )
  const banks = useLatest(bankKey ? bankKey.split(',') : [])
  useEffect(() => {
    void setSongBanks(bankKey ? bankKey.split(',') : [])
  }, [bankKey])
  const audio = {
    blocked: gate.blocked,
    ensure: async () => {
      const ok = await gate.ensure()
      const improv = MELODY_SOUNDS[improvLayer.current?.sound ?? '']?.sample
      if (ok) await banksReady(improv ? [...banks.current, improv] : banks.current)
      return ok
    },
  }
  const [compile] = useState(createSongCompiler)
  const latestSong = useLatest(song)
  const latestStart = useLatest(startAt)
  const [liveSegments, setLiveSegments] = useState<Segment[]>([])
  // While a song plays, each part sets the tempo of the effects when it becomes audible.
  useEffect(() => {
    if (!songOn) setTempo(tempo)
  }, [tempo, songOn])

  const transport = usePlayback({
    ...resolved,
    loop,
    mainOn,
    improvOn,
    improvLayer,
    onImprovNote: improvNote.set,
    onBassNote: bassNote.set,
    onMainEnd: () => setMainOn(false),
    onEnd: () => {
      setMainOn(false)
      setImprovOn(false)
      setSongOn(false)
    },
  })

  // One stop for everything: the main layers, the improv layer and the piano roll tracks.
  const stop = () => {
    setSongOn(false)
    setMainOn(false)
    setImprovOn(false)
    transport.stop()
  }

  // The getter is read at every part boundary, so an edit saved while the song plays lands on the next part.
  const playSong = async (fromId?: PartId, only = false) => {
    if (!(await audio.ensure())) return
    setMainOn(false)
    setImprovOn(false)
    setSongOn(true)
    transport.playSong(() => {
      const all = compile(latestSong.current)
      const at = fromId ? all.findIndex((g) => g.partId === fromId) : 0
      const picked = at < 0 ? all : only ? all.slice(at, at + 1) : all.slice(at)
      setLiveSegments((shown) => (sameSegments(shown, picked) ? shown : picked))
      return picked
    }, loop)
  }

  // Play after a pause carries on from where it stopped, whichever page it is pressed on.
  const play = async () => {
    if (!(await audio.ensure())) return
    if (transport.isPaused()) return transport.resume()
    if (page === 'song') return playSong()
    setSongOn(false)
    setMainOn(true)
    transport.resumeMain()
    if (songOn || !transport.running()) transport.play({ mainOn: true, improvOn, startAt: latestStart.current })
  }

  const toggleImprov = async (on: boolean) => {
    if (on && !(await audio.ensure())) return
    setImprovOn(on)
    if (on && songOn) setSongOn(false)
    if (on && (songOn || (!transport.running() && !transport.isPaused())))
      transport.play({ mainOn: false, improvOn: true, startAt: latestStart.current })
    if (!on) {
      if (!mainOn) return stop()
      stopAll(['melody'])
      improvNote.set(null)
    }
  }

  // The melody module is gone: its line stops and its layer is dropped.
  const releaseImprov = () => {
    if (improvOn) void toggleImprov(false)
    improvLayer.current = null
  }

  return {
    audio,
    transport,
    loop,
    toggleLoop: () => setLoop((l) => !l),
    mainOn,
    improvOn,
    songOn,
    liveSegments,
    improvNote,
    bassNote,
    improvLayer,
    play,
    pause: transport.pause,
    stop,
    playSong,
    toggleImprov,
    releaseImprov,
  }
}

export type ScenePlayback = ReturnType<typeof useScenePlayback>
